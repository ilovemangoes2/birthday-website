/* ==========================================================================
   video.js  —  THE VIDEO, THE TURN-SIDEWAYS MOMENT, AND THE ENDING
   --------------------------------------------------------------------------
   Timeline once she answers:

     answer ──► video starts (sound only; the in-call screen is showing)
            ──► at video.montageStartsAt: phone screen fades black,
                phone turns sideways, video grows to fill the display
            ──► video ends (or she presses End)
            ──► video shrinks back into the phone, phone turns upright,
                "Call ended", back to the home screen, Call Replay appears

   This file only provides the pieces. call.js decides WHEN to use them.
   ========================================================================== */

"use strict";

const Video = {
  el: null,
  ok: true,              // false if the video file couldn't load
  phoneAnim: null,       // the "turn sideways" animation (so we can undo it)
  stageAnim: null,       // the "grow to full screen" animation
  controlsTimer: null,
  promptTimer: null,
};

// Pause for a moment inside an async function. Uses later(), so resetCall()
// cancels it — a half-finished transition simply stops where it is.
function wait(ms) {
  return new Promise((resolve) => later(resolve, ms));
}

// Same rule as the CSS: a real phone held upright gets the frameless layout
function isPhoneLayout() {
  return window.matchMedia("(max-width: 600px) and (orientation: portrait)").matches;
}

function isPortrait() {
  return window.matchMedia("(orientation: portrait)").matches;
}


/* ---------- Set-up (once) ---------- */

function initVideo() {
  const v = document.getElementById("callVideo");
  Video.el = v;

  v.addEventListener("error", () => {
    Video.ok = false;
    console.warn(`[video] "${CONFIG.files.video}" couldn't be loaded. The call will still work, just without the video.`);
  });

  // When the video finishes on its own, hang up
  v.addEventListener("ended", () => hangUp());

  v.preload = "auto";            // start downloading while the phone rings
  v.src = CONFIG.files.video;

  // Show the End button when she moves the mouse or taps, hide it again after a bit
  const stage = document.getElementById("stage");
  const showControls = () => {
    if (call.state !== "video") return;
    stage.classList.add("show-controls");
    clearTimeout(Video.controlsTimer);
    Video.controlsTimer = setTimeout(hideStageControls, 2500);
  };
  stage.addEventListener("pointermove", showControls);
  stage.addEventListener("pointerdown", showControls);

  document.getElementById("stageEnd").addEventListener("click", () => hangUp());

  // Rotate prompt: tap to dismiss, and it disappears by itself once she turns the phone
  document.getElementById("rotatePrompt").addEventListener("click", hideRotatePrompt);
  window.matchMedia("(orientation: portrait)").addEventListener("change", (e) => {
    if (!e.matches) hideRotatePrompt();
  });
}


/* ---------- Playback ---------- */

// MUST be called inside the Answer click, because browsers only allow
// video with sound to start right after the visitor clicks something.
function startVideo() {
  const v = Video.el;
  if (!v || !Video.ok) return;

  v.muted = false;
  v.volume = 1;
  try { v.currentTime = 0; } catch (e) { /* not loaded yet, fine */ }

  const attempt = v.play();
  if (attempt) {
    attempt.catch((err) => console.warn("[video] Couldn't start playing:", err.message));
  }
}

// How long the call has lasted. Follows the video's own clock when it's
// playing, so the timer can never drift out of sync with it.
function getCallSeconds() {
  const v = Video.el;
  if (Video.ok && v && !v.paused) return v.currentTime;
  return (performance.now() - call.answeredAt) / 1000;
}

function isVideoPlaying() {
  return Video.ok && Video.el && !Video.el.paused;
}

// Stops the video when the call ends.
// If it finished on its own: just make sure it's stopped (your video's own ending plays untouched).
// If she pressed End early: a very quick 0.3 s volume dip so it doesn't cut off with a click, then stop.
function stopVideo() {
  const v = Video.el;
  if (!v) return;
  if (v.ended || v.paused) {
    v.pause();
    return;
  }
  const startVolume = v.volume;
  const steps = 6;
  let step = 0;
  const id = every(() => {
    step++;
    try { v.volume = Math.max(0, startVolume * (1 - step / steps)); } catch (e) { /* iPhones don't allow volume changes */ }
    if (step >= steps) {
      clearInterval(id);
      v.pause();
    }
  }, 300 / steps);
}


/* ---------- Called every 200 ms during the call (from call.js) ---------- */

function videoTick(seconds) {
  if (call.state === "active" && isVideoPlaying() && seconds >= (CONFIG.video.montageStartsAt ?? 0)) {
    enterMontage();
  }
}


/* ---------- The turn-sideways moment ---------- */

async function enterMontage() {
  if (call.state !== "active") return;
  setState("video");

  const stage = document.getElementById("stage");
  const phone = document.getElementById("phone");
  const blackout = document.getElementById("blackout");
  stage.setAttribute("aria-hidden", "false");

  // Fade the phone screen briefly, then begin the physical turn.
  // Keep this short: the old 480 ms pause made the whole transition feel sluggish.
  blackout.classList.add("is-on");
  await wait(220);
  if (call.state !== "video") return; // the caller may have ended during the fade

  if (isPhoneLayout()) {
    // On a real phone there's no desktop handset frame to turn.
    stage.classList.add("is-open", "show-video");
    tryLandscape();
    return;
  }

  // Rotate the phone using the compositor-friendly individual rotate property.
  Video.phoneAnim = phone.animate(
    [{ rotate: "0deg" }, { rotate: "-90deg" }],
    { duration: 680, easing: "cubic-bezier(0.45, 0.05, 0.55, 0.95)", fill: "forwards" }
  );
  await Video.phoneAnim.finished.catch(() => {});
  if (call.state !== "video") return; // do not reopen the stage after an early hang-up

  // Expand the fullscreen video with translate + scale rather than animating
  // clip-path across a full-screen video, which can trigger expensive repaints.
  const pose = stagePoseFromPhoneScreen();
  stage.classList.add("is-open");
  stage.style.transformOrigin = "top left";
  stage.style.overflow = "hidden";
  Video.stageAnim = stage.animate(
    [
      { transform: pose.transform, borderRadius: pose.radius },
      { transform: "translate3d(0, 0, 0) scale(1, 1)", borderRadius: "0px" },
    ],
    { duration: 720, easing: "cubic-bezier(0.22, 0.9, 0.24, 1)", fill: "forwards" }
  );
  stage.classList.add("show-video");
  await Video.stageAnim.finished.catch(() => {});
  if (call.state !== "video") return;
}

// The stage is full-viewport. This transform scales it down to the actual
// phone screen rectangle, then it can expand using GPU-friendly transforms.
function stagePoseFromPhoneScreen() {
  const screenEl = document.getElementById("screen");
  const r = screenEl.getBoundingClientRect();
  const sx = Math.max(0.01, r.width / window.innerWidth);
  const sy = Math.max(0.01, r.height / window.innerHeight);
  const radius = parseFloat(getComputedStyle(screenEl).borderTopLeftRadius) || 0;
  const localRadius = radius / Math.max(0.01, Math.min(sx, sy));
  return {
    transform: `translate3d(${r.left}px, ${r.top}px, 0) scale(${sx}, ${sy})`,
    radius: `${localRadius}px`,
  };
}

// Reverse of the expansion, used when hanging up (laptop only).
async function shrinkStageIntoPhone() {
  const stage = document.getElementById("stage");
  stage.classList.remove("show-video");
  if (Video.stageAnim) Video.stageAnim.cancel();
  const pose = stagePoseFromPhoneScreen();
  Video.stageAnim = stage.animate(
    [
      { transform: "translate3d(0, 0, 0) scale(1, 1)", borderRadius: "0px" },
      { transform: pose.transform, borderRadius: pose.radius },
    ],
    { duration: 520, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" }
  );
  await Video.stageAnim.finished.catch(() => {});
}

async function turnPhoneUpright() {
  const phone = document.getElementById("phone");
  if (!Video.phoneAnim) return;
  const back = phone.animate(
    [{ rotate: "-90deg" }, { rotate: "0deg" }],
    { duration: 650, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" }
  );
  Video.phoneAnim.cancel();
  Video.phoneAnim = back;
  await back.finished.catch(() => {});
  Video.phoneAnim.cancel();       // the phone's normal (upright) style takes over again
  Video.phoneAnim = null;
}

function closeStage() {
  const stage = document.getElementById("stage");
  stage.classList.remove("is-open", "show-video", "show-controls");
  stage.setAttribute("aria-hidden", "true");
  if (Video.stageAnim) {
    Video.stageAnim.cancel();
    Video.stageAnim = null;
  }
}

function hideStageControls() {
  clearTimeout(Video.controlsTimer);
  document.getElementById("stage").classList.remove("show-controls");
}


/* ---------- Fullscreen + landscape (both may be refused; that's OK) ---------- */

function enterFullscreen() {
  if (!CONFIG.video || !CONFIG.video.fullscreen) return;
  const el = document.documentElement;
  const request = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!request) return;                                   // iPhone: not supported
  try {
    const p = request.call(el, { navigationUI: "hide" });
    if (p && p.catch) p.catch(() => console.info("[fullscreen] The browser said no. Carrying on in the window."));
  } catch (e) { /* ignore */ }
}

function exitFullscreen() {
  const active = document.fullscreenElement || document.webkitFullscreenElement;
  if (!active) return;
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  try {
    const p = exit.call(document);
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* ignore */ }
}

async function tryLandscape() {
  if (!isPortrait()) return;
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock("landscape");          // works on Android in fullscreen
    }
  } catch (e) {
    /* iPhones and most desktop browsers can't do this */
  }
  await wait(700);
  if (isPortrait() && call.state === "video") showRotatePrompt();
}

function unlockOrientation() {
  try {
    if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
  } catch (e) { /* ignore */ }
}

function showRotatePrompt() {
  document.getElementById("rotatePrompt").classList.add("is-visible");
  clearTimeout(Video.promptTimer);
  Video.promptTimer = setTimeout(hideRotatePrompt, 7000);
}

function hideRotatePrompt() {
  clearTimeout(Video.promptTimer);
  document.getElementById("rotatePrompt").classList.remove("is-visible");
}


/* ---------- Put everything video-related back to the start ---------- */

function resetVideo() {
  const v = Video.el;
  if (v) {
    v.pause();
    try { v.currentTime = 0; } catch (e) { /* ignore */ }
    try { v.volume = 1; } catch (e) { /* ignore */ }
  }

  closeStage();
  hideStageControls();
  hideRotatePrompt();

  if (Video.phoneAnim) {
    Video.phoneAnim.cancel();
    Video.phoneAnim = null;
  }
  document.getElementById("blackout").classList.remove("is-on");

  exitFullscreen();
  unlockOrientation();
}
