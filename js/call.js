/* ==========================================================================
   call.js  —  THE INCOMING CALL
   --------------------------------------------------------------------------
   The call moves through these steps ("states"):

     idle ──(delay)──► ringing ──(tap pill)──► expanded ──(answer)──► active ──► video ──► ended ──► idle
                          │                        │                            ▲
                          └──────(quick answer)────┘──────► active ─────────────┘
                          └──(decline)──► declined ──(rings again)──► ringing

     "active" = in-call screen showing, video playing in the background (sound only)
     "video"  = the montage is on screen
     End button or the video finishing → ended → back home + Call Replay

   Keeping one "state" means a button can never do the wrong thing twice
   (e.g. answering a call that's already answered).

   Every timer we start is remembered, so resetCall() can cancel ALL of them.
   That's what will make Call Replay safe in Stage 5.
   ========================================================================== */

"use strict";

const call = {
  state: "idle",
  timers: [],        // every setTimeout / setInterval started by the call
  answeredAt: 0,     // when the call was answered (for the timer)
};

const PERSON_ICON_PATH = "M12 12.5c2.6 0 4.7-2.1 4.7-4.7S14.6 3 12 3 7.3 5.1 7.3 7.8s2.1 4.7 4.7 4.7zm0 2.3c-3.1 0-9.3 1.6-9.3 4.7V21h18.6v-1.5c0-3.1-6.2-4.7-9.3-4.7z";


/* ---------- Timer bookkeeping ---------- */

function later(fn, ms) {
  const id = setTimeout(fn, ms);
  call.timers.push(id);
  return id;
}

function every(fn, ms) {
  const id = setInterval(fn, ms);
  call.timers.push(id);
  return id;
}

function clearCallTimers() {
  // clearTimeout and clearInterval are interchangeable in browsers, so one loop does both
  call.timers.forEach((id) => clearTimeout(id));
  call.timers = [];
}

function setState(newState) {
  call.state = newState;
  document.getElementById("screen").dataset.call = newState;   // handy for CSS + debugging
}


/* ==========================================================================
   RINGTONE + TABLE BUZZ  (all of the ringing sound)
   --------------------------------------------------------------------------
   One shared Web Audio "sound desk" does everything:

     ringtone ─► muffler (low-pass filter) ─► volume ─► on/off ─► speakers
     buzz     ──────────────────────────────► buzz volume ─► on/off ─► speakers

   • Face-down on the table: the ringtone is quieter and muffled, and you hear
     the phone buzzing/rattling on the table, in time with the visual buzz.
   • Turned over / picked up: the muffling fades away smoothly.
   • Answer / Decline: everything stops at once.

   Where the ringtone comes from, in order:
     1. assets/audio/ringtone.mp3 (config.js → files.ringtone), decoded into
        Web Audio. This needs the site to be served (GitHub Pages, Live Server).
     2. The same file through a plain <audio> element, when index.html is opened
        straight from a folder. Browsers don't let Web Audio read local files,
        so there face-down is only quieter, not muffled.
     3. A built-in ringtone, if the file doesn't exist.

   Browsers block sound until the visitor has clicked/tapped once. The ring is
   tried as soon as the call starts; if it's blocked it waits ("pending") and
   starts on her first click/tap. It is only marked as playing once it really is.
   All the settings are in config.js → ringAudio.
   ========================================================================== */

const BUZZ_PART_OF_CYCLE = 0.24;   // the buzz is the first 24% of each tableBuzz cycle (scene.css)
const BUZZ_CYCLE_FALLBACK_MS = 2600;

function clamp01(v, fallback) {
  const n = Number(v);
  return v !== null && v !== "" && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

function ringSettings() {
  const a = CONFIG.ringAudio || {};
  const hz = Number(a.faceDownLowpassHz);
  const ms = Number(a.transitionMs);
  return {
    normalVolume: clamp01(a.normalVolume ?? CONFIG.call.ringtoneVolume, 0.8),
    faceDownVolume: clamp01(a.faceDownVolume, 0.35),
    lowpassHz: Number.isFinite(hz) && hz > 0 ? Math.min(8000, Math.max(120, hz)) : 650,
    vibrationVolume: clamp01(a.vibrationVolume, 0.45),
    vibrationIntensity: clamp01(a.vibrationIntensity, 0.6),
    transitionMs: Number.isFinite(ms) && ms >= 0 ? ms : 900,
  };
}

// Smoothly move a Web Audio setting to a new value between `now` and `end`
function glide(param, target, now, end, exponential) {
  const current = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(current, now);
  if (end <= now + 0.001) {
    param.setValueAtTime(target, now);
  } else if (exponential) {
    param.exponentialRampToValueAtTime(Math.max(target, 0.0001), end);
  } else {
    param.linearRampToValueAtTime(target, end);
  }
}

const Ringtone = {
  wanted: false,        // true only while the incoming call is ringing
  playing: false,       // true only once sound has REALLY started
  starting: false,
  unlocked: false,      // she has clicked / tapped / pressed a key at least once

  // Where the phone is: "facedown" | "turning-up" | "faceup" | "turning-down" | "air"
  placement: "air",
  rampFrom: null,       // "muffled" | "clear": the sound before the latest change
  rampEndsAt: 0,        // when that change finishes (performance.now() time)

  fileState: "unknown", // "loading" | "bytes" | "ready" | "element" | "missing"
  fileBytes: null,
  buffer: null,
  loadPromise: null,
  audio: null,          // <audio> element (only used when opened from a folder)
  source: null,         // the looping ringtone inside Web Audio
  builtInTimer: null,
  oscillators: new Set(),   // built-in ringtone notes + decline beeps, so they can be cut off
  elementFade: 0,

  ctx: null,
  nodes: null,
  noise: null,

  buzzTimer: null,
  buzzAnim: null,
  buzzDone: -1,         // the last buzz cycle that was scheduled
  buzzVoices: new Set(),

  /* ----- Loading ----- */
  init() {
    const path = CONFIG.files && CONFIG.files.ringtone;
    if (!path) {
      this.fileState = "missing";
      return;
    }
    const served = location.protocol === "http:" || location.protocol === "https:";
    if (served && window.fetch && (window.AudioContext || window.webkitAudioContext)) {
      this.fileState = "loading";
      this.loadPromise = fetch(path)
        .then((res) => {
          if (res.status === 404) {
            this.fileState = "missing";
            this.logMissing();
            return;
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer().then((bytes) => {
            this.fileBytes = bytes;
            this.fileState = "bytes";
          });
        })
        .catch(() => this.useElement());     // anything odd: let a plain <audio> element try
    } else {
      this.useElement();
    }
  },

  useElement() {
    this.fileState = "element";
    const a = new Audio();
    a.loop = true;
    a.preload = "auto";
    a.volume = this.toneFor(this.isMuffled()).level;
    a.addEventListener("error", () => {
      if (this.fileState !== "element") return;
      this.fileState = "missing";
      this.logMissing();
      if (this.wanted && !this.playing && !this.starting) this.tryStart();
    });
    a.src = CONFIG.files.ringtone;
    a.load();
    this.audio = a;
  },

  logMissing() {
    console.info(`[ringtone] "${CONFIG.files.ringtone}" not found; using the built-in ringtone.`);
  },

  async decode() {
    const bytes = this.fileBytes;
    this.fileBytes = null;
    try {
      this.buffer = await new Promise((resolve, reject) => this.ctx.decodeAudioData(bytes, resolve, reject));
      this.fileState = "ready";
    } catch (err) {
      console.info("[ringtone] Couldn't decode the ringtone file, playing it the simple way instead.");
      this.useElement();
    }
  },

  /* ----- The sound desk (made once, reused for every ring) ----- */
  ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) return null;
    let ctx;
    try { ctx = new AudioEngine(); } catch (err) { return null; }
    this.ctx = ctx;

    const ringIn = ctx.createGain();
    const muffler = ctx.createBiquadFilter();
    muffler.type = "lowpass";
    muffler.Q.value = 0;                       // soft, no resonant "honk"
    const ringLevel = ctx.createGain();
    const ringGate = ctx.createGain();
    ringGate.gain.value = 0;
    ringIn.connect(muffler).connect(ringLevel).connect(ringGate).connect(ctx.destination);
    // A silent "keep-alive" input: without it, Chrome pauses the muffler during the gaps
    // in a ringtone, and a fade that's half done at that moment can get stuck halfway.
    if (ctx.createConstantSource) {
      const keepAlive = ctx.createConstantSource();
      keepAlive.offset.value = 0;
      keepAlive.connect(ringIn);
      keepAlive.start();
    }

    const buzzLevel = ctx.createGain();
    buzzLevel.gain.value = ringSettings().vibrationVolume;
    const buzzGate = ctx.createGain();
    buzzGate.gain.value = 0;
    buzzLevel.connect(buzzGate).connect(ctx.destination);

    this.nodes = { ringIn, muffler, ringLevel, ringGate, buzzLevel, buzzGate };

    // Start from the right sound for where the phone is (even halfway through turning it over)
    const left = this.rampEndsAt - performance.now();
    if (this.rampFrom && left > 30) {
      this.setTone(0, this.rampFrom === "muffled");
      this.setTone(left);
    } else {
      this.setTone(0);
    }

    ctx.onstatechange = () => this.onContextState();
    return ctx;
  },

  onContextState() {
    if (!this.ctx || this.ctx.state !== "running") return;
    if (this.wanted && !this.playing && !this.starting) this.tryStart();
    this.updateBuzz();
  },

  /* ----- Muffled ↔ clear ----- */
  isMuffled(placement = this.placement) {
    return placement === "facedown" || placement === "turning-down";
  },

  toneFor(muffled) {
    const s = ringSettings();
    const clearHz = this.ctx ? Math.min(20000, this.ctx.sampleRate * 0.45) : 20000;
    return muffled
      ? { level: s.faceDownVolume, hz: s.lowpassHz }
      : { level: s.normalVolume, hz: clearHz };
  },

  // Glide to the sound for the current placement over `ms` milliseconds
  setTone(ms, muffled = this.isMuffled()) {
    const { level, hz } = this.toneFor(muffled);
    if (this.ctx && this.nodes) {
      const now = this.ctx.currentTime;
      const end = now + ms / 1000;
      glide(this.nodes.muffler.frequency, hz, now, end, true);
      glide(this.nodes.ringLevel.gain, level, now, end, false);
    }
    if (this.audio) this.fadeElement(level, ms);
  },

  fadeElement(target, ms) {
    cancelAnimationFrame(this.elementFade);
    const a = this.audio;
    if (!a) return;
    if (ms <= 0) {
      a.volume = target;
      return;
    }
    const from = a.volume;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      a.volume = from + (target - from) * k;
      if (k < 1) this.elementFade = requestAnimationFrame(step);
    };
    this.elementFade = requestAnimationFrame(step);
  },

  // Called by scene.js whenever the phone moves
  setPlacement(placement) {
    if (placement === this.placement) return;
    const wasMuffled = this.isMuffled();
    this.placement = placement;
    if (wasMuffled !== this.isMuffled()) {
      // Nothing audible yet (e.g. the page just opened): no need to fade
      const ms = this.wanted || this.playing ? ringSettings().transitionMs : 0;
      this.rampFrom = wasMuffled ? "muffled" : "clear";
      this.rampEndsAt = performance.now() + ms;
      this.setTone(ms);
    }
    this.updateBuzz();
  },

  /* ----- Starting ----- */
  play() {
    this.wanted = true;
    return this.tryStart();
  },

  async tryStart() {
    if (!this.wanted || this.playing || this.starting) return this.playing;
    this.starting = true;
    try {
      if (this.fileState === "loading") await this.loadPromise;
      if (!this.wanted) return false;

      if (this.fileState === "element") {
        const ok = await this.startElement();
        if (ok || this.fileState === "element") return ok;
        // ...the file turned out to be missing: carry on with the built-in ringtone
      }

      const ctx = this.ensureContext();
      if (!ctx) return false;
      if (this.fileState === "bytes") await this.decode();
      if (this.fileState === "element") return await this.startElement();
      if (!this.wanted) return false;

      if (ctx.state !== "running") {
        // Ask to start. If the browser is still blocking sound this simply waits;
        // onContextState() starts the ring as soon as it's allowed (her first click/tap).
        ctx.resume().catch(() => {});
        return false;
      }
      this.startInContext();
      return true;
    } catch (err) {
      return false;
    } finally {
      this.starting = false;
    }
  },

  startInContext() {
    const ctx = this.ctx;
    const n = this.nodes;
    this.stopSources(ctx.currentTime);           // never two ringtones at once

    if (this.fileState === "ready" && this.buffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.buffer;
      src.loop = true;
      src.connect(n.ringIn);
      src.onended = () => { try { src.disconnect(); } catch (e) { /* already disconnected */ } };
      src.start();
      this.source = src;
    } else {
      this.startBuiltIn();
    }

    const now = ctx.currentTime;
    glide(n.ringGate.gain, 1, now, now + 0.12, false);      // fade in, no click
    this.playing = true;
    this.updateBuzz();
  },

  // Plain <audio> element (site opened straight from a folder)
  async startElement() {
    const a = this.audio;
    if (!a) return false;
    cancelAnimationFrame(this.elementFade);
    a.volume = this.toneFor(this.isMuffled()).level;
    // the buzz still uses Web Audio, so wake that up in the same click
    const ctx = this.ensureContext();
    if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});

    const attempt = a.play();
    const result = await Promise.race([
      attempt.then(() => "ok", (err) => err),
      new Promise((resolve) => setTimeout(() => resolve("slow"), 1500)),
    ]);
    if (result === "slow") {
      // Some browsers keep a blocked play() waiting. Don't count it as started,
      // but if it does go through later, keep it only if the call is still ringing.
      attempt.then(() => {
        if (!this.wanted) { a.pause(); return; }
        if (!this.playing) { this.playing = true; this.updateBuzz(); }
      }, () => {});
      return false;
    }
    if (result !== "ok") {
      if (a.error || result.name === "NotSupportedError" || result.name === "NotFoundError") {
        this.fileState = "missing";          // the file isn't there → built-in ringtone
      }
      return false;                          // blocked → waits for her first click/tap
    }
    if (!this.wanted) {
      a.pause();
      try { a.currentTime = 0; } catch (e) { /* not loaded yet */ }
      return false;
    }
    this.playing = true;
    this.updateBuzz();
    return true;
  },

  // Her click / tap / key press: the browser allows sound from here on
  unlock() {
    this.unlocked = true;
    if (!this.wanted) return;
    if (this.fileState === "element") {
      if (!this.playing) this.startElement();   // play() must be called inside the click itself
      return;
    }
    const ctx = this.ensureContext();
    if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
    if (!this.playing && !this.starting) this.tryStart();
  },

  /* ----- Stopping ----- */
  stop() {
    // Set these first so nothing that's still starting can bring the sound back.
    this.wanted = false;
    this.playing = false;
    this.starting = false;

    clearInterval(this.builtInTimer);
    this.builtInTimer = null;
    cancelAnimationFrame(this.elementFade);
    this.stopBuzzLoop();

    if (this.audio) {
      this.audio.pause();
      try { this.audio.currentTime = 0; } catch (e) { /* metadata may not be ready */ }
    }

    if (this.ctx && this.nodes) {
      const now = this.ctx.currentTime;
      // close both gates in 15 ms: instant to the ear, but without a click
      glide(this.nodes.ringGate.gain, 0, now, now + 0.015, false);
      glide(this.nodes.buzzGate.gain, 0, now, now + 0.015, false);
      this.stopSources(now + 0.03);
      this.buzzVoices.forEach((voice) => voice.stop(now + 0.03));
    } else {
      this.oscillators.clear();
    }
  },

  stopSources(at) {
    if (this.source) {
      try { this.source.stop(at); } catch (e) { /* already stopped */ }
      this.source = null;
    }
    this.oscillators.forEach((osc) => {
      try { osc.stop(at); } catch (e) { /* already stopped */ }
    });
  },

  /* ----- Built-in ringtone: used only if the ringtone file is missing ----- */
  startBuiltIn() {
    clearInterval(this.builtInTimer);
    this.playBuiltInPhrase();
    this.builtInTimer = setInterval(() => {
      if (this.wanted && this.playing) this.playBuiltInPhrase();
    }, 2600);
  },

  // A short marimba-style phrase. Goes through the muffler like a real ringtone file would.
  playBuiltInPhrase() {
    const ctx = this.ctx;
    if (!this.wanted || !ctx || ctx.state !== "running" || !this.nodes) return;

    const notes = [
      [0.00, 1318.5], [0.16, 987.8], [0.32, 1318.5], [0.48, 1661.2],
      [0.80, 1480.0], [0.96, 1318.5],
    ];
    const t0 = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.value = 0.35;                 // the volume itself is set by the sound desk
    master.connect(this.nodes.ringIn);
    let left = 0;

    notes.forEach(([offset, freq]) => {
      const start = t0 + offset;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(1, start + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      env.connect(master);

      [[freq, 1], [freq * 4, 0.12]].forEach(([f, level]) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = f;
        g.gain.value = level;
        osc.connect(g).connect(env);
        this.oscillators.add(osc);
        left++;
        osc.addEventListener("ended", () => {
          this.oscillators.delete(osc);
          try { osc.disconnect(); g.disconnect(); } catch (e) { /* already disconnected */ }
          if (--left === 0) {
            try { env.disconnect(); master.disconnect(); } catch (e) { /* already disconnected */ }
          }
        }, { once: true });
        osc.start(start);
        osc.stop(start + 0.45);
      });
    });
  },

  /* ----- The buzz of the phone vibrating on the table -----
     Only while it's ringing AND lying on the table. Each buzz is timed from the
     visual buzz animation itself (tableBuzz on .handset-buzz), so they stay together. */
  buzzShouldRun() {
    return this.wanted && !!this.ctx && this.ctx.state === "running" &&
      (this.placement === "facedown" || this.placement === "faceup") &&
      ringSettings().vibrationVolume > 0;
  },

  updateBuzz() {
    if (!this.buzzShouldRun()) {
      this.stopBuzzLoop({ soft: true });
      return;
    }
    const now = this.ctx.currentTime;
    this.nodes.buzzLevel.gain.setValueAtTime(ringSettings().vibrationVolume, now);
    glide(this.nodes.buzzGate.gain, 1, now, now + 0.03, false);
    if (this.buzzTimer) return;
    this.buzzAnim = null;
    this.buzzDone = -1;
    this.scheduleBuzz();
    this.buzzTimer = setInterval(() => this.scheduleBuzz(), 120);
  },

  stopBuzzLoop({ soft = false } = {}) {
    clearInterval(this.buzzTimer);
    this.buzzTimer = null;
    this.buzzAnim = null;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // soft = the phone is lifting / turning: let the current buzz die away over ~80 ms
    this.buzzVoices.forEach((voice) => voice.stop(now + (soft ? 0.08 : 0.03), soft));
  },

  scheduleBuzz() {
    if (!this.buzzShouldRun()) {
      this.stopBuzzLoop({ soft: true });
      return;
    }
    const el = document.querySelector(".handset-buzz");
    const anim = el && el.getAnimations
      ? el.getAnimations().find((a) => a.animationName === "tableBuzz")
      : null;
    if (!anim || anim.playState !== "running" || anim.currentTime == null) return;
    if (anim !== this.buzzAnim) {            // the animation restarted (e.g. after turning it over)
      this.buzzAnim = anim;
      this.buzzDone = -1;
    }

    const cycle = Number(anim.effect.getComputedTiming().duration) || BUZZ_CYCLE_FALLBACK_MS;
    const t = Number(anim.currentTime);      // ms into the visual animation
    const length = (cycle * BUZZ_PART_OF_CYCLE) / 1000;
    const lag = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    const now = this.ctx.currentTime;
    const first = Math.floor(t / cycle);

    for (let k = first; k <= first + 1; k++) {
      if (k <= this.buzzDone) continue;
      const startIn = (k * cycle - t) / 1000 - lag;     // seconds from now (negative = already going)
      if (startIn > 0.3) break;                         // not yet; a later check will get it
      this.buzzDone = k;
      const remaining = length + Math.min(0, startIn);
      if (remaining < 0.12) continue;                    // mostly over already: wait for the next one
      this.playBuzz(now + Math.max(0, startIn), remaining);
    }
  },

  // A 2-second texture of the motor shaking the phone against the table:
  // uneven little knocks (~170 a second, never evenly spaced, so it can't sound like a note)
  // plus a bit of noise. Made once and reused.
  rattleBuffer() {
    if (this.noise) return this.noise;
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * 2);
    const buffer = ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.12;
    const knockLength = Math.max(8, Math.floor(rate * 0.0016));
    let i = 0;
    while (i < length) {
      const strength = 0.45 + Math.random() * 0.55;
      for (let j = 0; j < knockLength && i + j < length; j++) {
        data[i + j] += strength * (Math.random() * 2 - 1) * Math.exp(-j / (knockLength / 3));
      }
      i += Math.floor((rate / 170) * (0.75 + Math.random() * 0.5));   // ±25% uneven
    }
    this.noise = buffer;
    return buffer;
  },

  // One buzz: the rattle texture, shaped like a phone buzzing on wood
  playBuzz(when, duration) {
    const ctx = this.ctx;
    const intensity = ringSettings().vibrationIntensity;
    const end = when + duration;

    const src = ctx.createBufferSource();
    src.buffer = this.rattleBuffer();
    src.loop = true;

    // the body of the buzz (no deep rumble laptop speakers can't play, no hiss)
    const low = ctx.createBiquadFilter();
    low.type = "highpass";
    low.frequency.value = 120;
    low.Q.value = 0;
    const high = ctx.createBiquadFilter();
    high.type = "lowpass";
    high.frequency.value = 1700;
    high.Q.value = 0;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 1.1;

    // the case chattering against the wood (more with intensity)
    const chatterBand = ctx.createBiquadFilter();
    chatterBand.type = "bandpass";
    chatterBand.frequency.value = 650 + Math.random() * 300;
    chatterBand.Q.value = 1.2;
    const chatterGain = ctx.createGain();
    chatterGain.gain.value = 1.8 * intensity;

    // the shake: loudness wobbles ~30 times a second (deeper with more intensity)
    const shake = ctx.createGain();
    shake.gain.value = 1 - 0.4 * intensity;
    const motor = ctx.createOscillator();
    motor.type = "triangle";
    motor.frequency.value = 26 + Math.random() * 8;
    const motorDepth = ctx.createGain();
    motorDepth.gain.value = 0.4 * intensity;
    motor.connect(motorDepth).connect(shake.gain);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(1, when + Math.min(0.035, duration / 4));
    env.gain.setValueAtTime(1, Math.max(when + 0.04, end - 0.07));
    env.gain.linearRampToValueAtTime(0, end);

    src.connect(low).connect(high).connect(bodyGain).connect(shake);
    src.connect(chatterBand).connect(chatterGain).connect(shake);
    shake.connect(env).connect(this.nodes.buzzLevel);

    const parts = [src, low, high, bodyGain, chatterBand, chatterGain, shake, motor, motorDepth, env];
    const voice = {
      stopped: false,
      stop: (at, soft = false) => {
        if (voice.stopped) return;
        voice.stopped = true;
        const now = ctx.currentTime;
        const t = Math.max(at, now);
        if (soft && t > now) glide(env.gain, 0, now, t, false);
        try { src.stop(t); } catch (e) { /* already stopped */ }
        try { motor.stop(t); } catch (e) { /* already stopped */ }
      },
    };
    src.onended = () => {
      parts.forEach((node) => { try { node.disconnect(); } catch (e) { /* already disconnected */ } });
      this.buzzVoices.delete(voice);
    };
    this.buzzVoices.add(voice);
    src.start(when, Math.random() * 1.5);
    motor.start(when);
    src.stop(end + 0.02);
    motor.stop(end + 0.02);
  },

  // For testing in the browser console: Ringtone.debug()
  debug() {
    return {
      wanted: this.wanted, playing: this.playing, unlocked: this.unlocked,
      placement: this.placement, file: this.fileState,
      context: this.ctx ? this.ctx.state : "none",
      ringtonesPlaying: (this.source ? 1 : 0) + (this.audio && !this.audio.paused ? 1 : 0),
      builtInNotes: this.oscillators.size,
      buzzesScheduled: this.buzzVoices.size,
      muffler: this.nodes ? Math.round(this.nodes.muffler.frequency.value) : null,
      volume: this.fileState === "element" && this.audio ? +this.audio.volume.toFixed(3)
        : this.nodes ? +this.nodes.ringLevel.gain.value.toFixed(3) : null,
    };
  },
};

function clampVolume(v) {
  return clamp01(v, 0.8);
}

// Browsers block sound until the visitor clicks/taps/presses a key.
// On that first gesture, start any ring that's waiting. (Phones count the END of a
// tap as the gesture, so pointerup/touchend/click are listened to as well.)
function setupAudioUnlock() {
  const onGesture = (event) => {
    Ringtone.unlocked = true;
    // Answer/Decline are themselves the intended action; don't start a ringtone
    // underneath either button, but do remember that audio is now unlocked.
    if (event.target.closest && event.target.closest("[data-no-ring-unlock]")) return;
    Ringtone.unlock();
  };
  ["pointerdown", "pointerup", "touchend", "click", "keydown"].forEach((type) =>
    window.addEventListener(type, onGesture, true)
  );
}


/* ---------- Vibration (Android phones only; ignored elsewhere) ---------- */
let vibrateLoop = null;

function startVibration() {
  if (!("vibrate" in navigator)) return;
  const buzz = () => {
    // Browsers only allow vibration after she has tapped the page once
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try { navigator.vibrate([700, 300, 700]); } catch (e) { /* ignore */ }
  };
  buzz();
  vibrateLoop = every(buzz, 2600);
}

function stopVibration() {
  clearInterval(vibrateLoop);
  vibrateLoop = null;
  if ("vibrate" in navigator && navigator.userActivation?.hasBeenActive) {
    try { navigator.vibrate(0); } catch (e) { /* ignore */ }
  }
}


/* ==========================================================================
   SCREENS
   ========================================================================== */

function showPill() {
  const pill = document.getElementById("callPill");
  pill.classList.add("is-visible", "is-ringing");
  pill.tabIndex = 0;
}

function hidePill({ instant = false } = {}) {
  const pill = document.getElementById("callPill");
  if (instant) pill.classList.add("no-anim");
  pill.classList.remove("is-visible", "is-ringing");
  pill.tabIndex = -1;
  if (instant) requestAnimationFrame(() => requestAnimationFrame(() => pill.classList.remove("no-anim")));
}

// Opens a call screen. With fromPill, it grows out of the pill's shape.
function openScreen(el, { fromPill = false } = {}) {
  if (fromPill) {
    el.classList.add("no-anim", "at-pill", "is-open");
    void el.offsetWidth;                         // make the browser draw the pill shape first
    el.classList.remove("no-anim", "at-pill");   // ...then animate to full screen
  } else {
    el.classList.add("is-open");
  }
  el.setAttribute("aria-hidden", "false");
}

function closeScreen(el, { instant = false } = {}) {
  if (instant) el.classList.add("no-anim");
  el.classList.remove("is-open", "is-ringing");
  el.setAttribute("aria-hidden", "true");
  if (instant) {
    void el.offsetWidth;
    el.classList.remove("no-anim");
  }
}


/* ---------- Call timer ---------- */

function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

// Updates both timers (in-call screen + green chip) and lets video.js
// check whether it's time for the montage.
function startCallTimer() {
  const timerEl = document.getElementById("callTimer");
  const chipEl = document.getElementById("stageTimer");
  call.answeredAt = performance.now();
  const tick = () => {
    const seconds = getCallSeconds();          // follows the video's clock (video.js)
    const text = formatDuration(seconds);
    timerEl.textContent = text;
    chipEl.textContent = text;
    videoTick(seconds);
  };
  tick();
  every(tick, 200);
}


/* ==========================================================================
   CALL ACTIONS
   ========================================================================== */

function startRinging() {
  if (call.state !== "idle" && call.state !== "declined") return;
  setState("ringing");
  showPill();
  Ringtone.play();          // may be blocked until her first click; that's fine
  startVibration();
}

// Tap on the pill body → expand into the full incoming-call screen
function expandCall() {
  if (call.state !== "ringing") return;
  setState("expanded");
  const incoming = document.getElementById("callIncoming");
  incoming.classList.add("is-ringing");
  hidePill({ instant: true });
  openScreen(incoming, { fromPill: true });
}

function answerCall() {
  if (call.state !== "ringing" && call.state !== "expanded") return;
  const cameFromPill = call.state === "ringing";
  setState("active");

  // Stop and reset the ringtone before the video starts, including any scheduled fallback notes.
  Ringtone.stop();
  stopVibration();

  const incoming = document.getElementById("callIncoming");
  const active = document.getElementById("callActive");
  active.classList.remove("is-ended");

  if (cameFromPill) {
    hidePill({ instant: true });
    openScreen(active, { fromPill: true });
  } else {
    openScreen(active);
    closeScreen(incoming);
  }

  // These two MUST happen right here, inside the click, or the browser blocks them
  startVideo();
  enterFullscreen();

  startCallTimer();
}

// Three short disconnect beeps are intentional on DECLINE only.
// Ending an answered call or finishing the video remains silent.
function playDeclineTone() {
  if (CONFIG.call.declineToneEnabled === false) return;
  try {
    const ctx = Ringtone.ensureContext();     // the one shared sound desk
    if (!ctx) return;
    const schedule = () => {
      if (ctx.state !== "running") return;
      const base = ctx.currentTime + 0.025;
      [0, 0.22, 0.44].forEach((offset) => {
        const start = base + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(480, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.18, start + 0.008);
        gain.gain.setValueAtTime(0.18, start + 0.085);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
        osc.connect(gain).connect(ctx.destination);
        Ringtone.oscillators.add(osc);
        osc.addEventListener("ended", () => {
          Ringtone.oscillators.delete(osc);
          try { osc.disconnect(); gain.disconnect(); } catch (e) { /* already disconnected */ }
        }, { once: true });
        osc.start(start);
        osc.stop(start + 0.115);
      });
    };

    if (ctx.state === "running") schedule();
    else ctx.resume().then(schedule).catch((err) => console.info("[decline tone] Audio was unavailable:", err.message));
  } catch (err) {
    console.info("[decline tone] Couldn't play the disconnect tone:", err.message);
  }
}

function declineCall() {
  if (call.state !== "ringing" && call.state !== "expanded") return;
  setState("declined");
  Ringtone.stop();
  stopVibration();
  playDeclineTone();
  hidePill();
  closeScreen(document.getElementById("callIncoming"));

  if (CONFIG.call.ringAgainAfterDecline) {
    later(startRinging, (CONFIG.call.ringAgainDelaySeconds ?? 3) * 1000);
    return;
  }

  // Default: back to the home screen and stay quiet until she taps Call Replay
  setState("idle");
  later(showCallReplay, 450);      // after the incoming screen has finished closing
}

// Used by: the red button on the in-call screen, the red button over the video,
// and the video finishing by itself.
async function hangUp() {
  if (call.state !== "active" && call.state !== "video") return;
  setState("ended");
  clearCallTimers();            // stops the timer + cancels any half-finished transition

  const active = document.getElementById("callActive");
  const stage = document.getElementById("stage");
  const blackout = document.getElementById("blackout");

  stopVideo();
  hideStageControls();
  hideRotatePrompt();
  exitFullscreen();
  unlockOrientation();

  active.classList.add("is-ended");
  document.getElementById("callTimer").textContent = "Call ended";

  // If the video is on screen, put everything back into the phone first
  if (stage.classList.contains("is-open")) {
    if (Video.phoneAnim) {
      await shrinkStageIntoPhone();      // laptop: video shrinks into the sideways phone
    } else {
      stage.classList.remove("show-video");
      await wait(500);
    }
    closeStage();
    blackout.classList.add("is-on");
    await turnPhoneUpright();
  } else if (Video.phoneAnim) {
    // Ended in the middle of the turn: straighten up
    blackout.classList.add("is-on");
    closeStage();
    await turnPhoneUpright();
  }

  // Reveal "Call ended" on the in-call screen, then go home
  blackout.classList.remove("is-on");
  await wait(1500);
  closeScreen(active);
  setState("idle");
  await wait(350);
  showCallReplay();
}


/* ---------- Call Replay app ---------- */

const REPLAY_MEMORY_KEY = "callReplayUnlocked";

function showCallReplay({ animate = true } = {}) {
  if (document.querySelector('[data-app="callReplay"]')) return;   // already there
  const app = createAppElement({
    id: "callReplay",
    label: (CONFIG.callReplay && CONFIG.callReplay.label) || "Call Replay",
  });
  if (animate) app.classList.add("is-new");
  document.getElementById("appGrid").appendChild(app);

  if (CONFIG.callReplay && CONFIG.callReplay.rememberAfterFirstCall) {
    try { localStorage.setItem(REPLAY_MEMORY_KEY, "yes"); } catch (e) { /* private mode etc. */ }
  }
}

function restoreCallReplay() {
  if (!CONFIG.callReplay || !CONFIG.callReplay.rememberAfterFirstCall) return;
  try {
    if (localStorage.getItem(REPLAY_MEMORY_KEY) === "yes") showCallReplay({ animate: false });
  } catch (e) { /* ignore */ }
}


/* ---------- Reset + restart (used by the R key now, Call Replay later) ---------- */

function resetCall() {
  clearCallTimers();
  Ringtone.stop();
  stopVibration();
  resetVideo();
  hidePill({ instant: true });
  closeScreen(document.getElementById("callIncoming"), { instant: true });
  closeScreen(document.getElementById("callActive"), { instant: true });
  document.getElementById("callActive").classList.remove("is-ended");
  document.getElementById("callTimer").textContent = "00:00";
  setState("idle");
}

function restartCall(delaySeconds = 1) {
  resetCall();
  later(startRinging, delaySeconds * 1000);
}

// Waits until the tab is actually being looked at before starting the countdown,
// so it doesn't ring in a background tab she hasn't opened yet.
function scheduleFirstCall() {
  const delay = (CONFIG.call.ringDelaySeconds ?? 4) * 1000;
  const begin = () => later(startRinging, delay);

  if (!document.hidden) {
    begin();
    return;
  }
  const onVisible = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", onVisible);
    begin();
  };
  document.addEventListener("visibilitychange", onVisible);
}


/* ---------- Filling in the caller's name / photo ---------- */

function renderCaller() {
  const c = CONFIG.call;

  document.querySelectorAll("[data-caller-name]").forEach((el) => (el.textContent = c.callerName || "Unknown"));
  document.querySelectorAll("[data-caller-detail]").forEach((el) => (el.textContent = c.callerDetail || ""));

  document.querySelectorAll("[data-caller-avatar]").forEach((el) => {
    el.innerHTML = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="${PERSON_ICON_PATH}"/></svg>`;
  });

  // Only use the photo if it actually loads
  if (c.callerPhoto) {
    const img = new Image();
    img.onload = () => {
      document.querySelectorAll("[data-caller-avatar]").forEach((el) => {
        el.style.backgroundImage = `url("${c.callerPhoto}")`;
        el.classList.add("has-photo");
      });
    };
    img.onerror = () => console.info(`[caller] "${c.callerPhoto}" not found, using the person icon.`);
    img.src = c.callerPhoto;
  }
}


/* ==========================================================================
   SET-UP (called once by script.js)
   Listeners are attached ONCE here and never again, so replaying can't
   create duplicates. Each handler checks call.state before doing anything.
   ========================================================================== */
function initCall() {
  if (!CONFIG.call || !CONFIG.files) {
    console.error("[call] config.js is missing the 'call' or 'files' section.");
    return;
  }

  renderCaller();
  Ringtone.init();
  initVideo();
  setupAudioUnlock();
  restoreCallReplay();
  setState("idle");

  const pill = document.getElementById("callPill");

  // Pill body → expand. (The green button inside answers instead.)
  pill.addEventListener("click", (event) => {
    if (event.target.closest("#pillAnswer")) return;
    expandCall();
  });
  pill.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      expandCall();
    }
  });

  document.getElementById("pillAnswer").addEventListener("click", answerCall);
  document.getElementById("incomingAnswer").addEventListener("click", answerCall);
  document.getElementById("incomingDecline").addEventListener("click", declineCall);
  document.getElementById("endCall").addEventListener("click", () => hangUp());

  // Call Replay (one listener on the grid works even for icons added later)
  document.getElementById("appGrid").addEventListener("click", (event) => {
    if (!event.target.closest('[data-app="callReplay"]')) return;
    if (call.state !== "idle") return;
    restartCall(1.2);
  });

  if (CONFIG.devShortcuts) {
    window.addEventListener("keydown", (event) => {
      if (event.key === "r" || event.key === "R") {
        console.info("[dev] Restarting the call");
        restartCall(1);
      }
    });
  }

  // With the table scene on, scene.js starts the first ring (2 s after the
  // table appears). Without it, the old timer (ringDelaySeconds) is used.
  if (!(CONFIG.scene && CONFIG.scene.enabled !== false)) scheduleFirstCall();
}
