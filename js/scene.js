/* ==========================================================================
   scene.js  —  THE ROMANTIC TABLE SCENE + THE 3D PHONE
   --------------------------------------------------------------------------
   The phone starts lying FACE-DOWN on a table. The full cycle:

     facedown ─(click phone)─► flipping ─► faceup ─(click phone)─► lifting ─► held
         ▲                                  │  ▲                               │
         └── unflipping ◄─(click background)┘  └── lowering ◄─(click background)┘

   • While the call is ringing, the face-down phone buzzes and light leaks
     from under it (pure CSS in scene.css; it watches the call).
   • Clicking the phone: face-down → flips it over; face-up → picks it up.
   • Clicking the BACKGROUND: held → puts it back on the table (screen up);
     face-up → turns it back over (face-down).
   • Background clicks are ignored once a call has been answered, during the
     video and while the call is ending, so nothing can interrupt it.
   • Only one move at a time: clicks during an animation are ignored.
   • The call starts ringing 2 s after the table appears (scene.ringDelayMs),
     or right away if she taps the phone before that.

   This file does NOT touch the call, ringtone, video or timers.
   It also builds the phone's 3D sides + camera, and draws the decorations.
   ========================================================================== */

"use strict";

const Scene = {
  state: "facedown",
  busy: false,          // true while a move is animating
  lastMove: 0,          // when the last move finished (stops double-clicks doing two moves)
  anims: [],            // the running lift / put-down animations
  ringTimer: null,      // the "start ringing 2 s after the scene appears" timer
  firstRingStarted: false,
};

const THICKNESS_RATIO = 0.055;   // must match --thick in scene.css (0.055 × phone height)
const SHADOW_BLUR_RATIO = 0.026; // must match the .shadow-ambient blur in scene.css

// The case images: the table + phone only appear once these are ready,
// so she never sees the phone without its case.
const CASE_IMAGES = ["assets/images/case-fabric.jpg", "assets/images/case-embroidery.webp"];

// Animation speeds, from config.js (with safe defaults)
function durations() {
  const c = (CONFIG && CONFIG.scene) || {};
  const ms = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return { flip: ms(c.flipMs, 1100), pickUp: ms(c.pickUpMs, 950), putDown: ms(c.putDownMs, 800) };
}

// Hands the durations to the CSS, so CSS animations and the script always agree
function applyDurations() {
  const d = durations();
  const root = document.documentElement.style;
  root.setProperty("--flip-ms", `${d.flip}ms`);
  root.setProperty("--pick-up-ms", `${d.pickUp}ms`);
  root.setProperty("--put-down-ms", `${d.putDown}ms`);
}

// What screen readers hear, and what the click area is called, in each state
const SCENE_TEXT = {
  facedown:   { hit: "Turn the phone over", status: "The phone is lying face down on the table." },
  faceup:     { hit: "Pick up the phone",   status: "The phone is face up on the table. Click it to pick it up, or click the background to turn it over." },
  held:       { hit: "",                    status: "Phone picked up. Click outside the phone to put it back on the table." },
};

// Scene state → where the phone is, for the ringtone's sound
const PHONE_PLACEMENT = {
  facedown: "facedown",
  flipping: "turning-up",
  faceup: "faceup",
  unflipping: "turning-down",
  lifting: "air",
  held: "air",
  lowering: "air",
};

function setSceneState(state) {
  Scene.state = state;
  document.body.dataset.scene = state;

  if (state === "facedown" || state === "faceup") positionHint();

  // Tell the ringtone where the phone is (muffled face-down, buzzing while on the table)
  if (typeof Ringtone !== "undefined") Ringtone.setPlacement(PHONE_PLACEMENT[state] || "air");

  const text = SCENE_TEXT[state];
  if (!text) return;                       // in-between states keep the last label
  const hit = document.getElementById("handsetHit");
  if (hit && text.hit) hit.setAttribute("aria-label", text.hit);
  const status = document.getElementById("sceneStatus");
  if (status) status.textContent = text.status;
}

// A small pause that ISN'T tied to the call's timers (so resetting the call can't cancel it)
function sceneWait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Resolves when the named CSS animation on el finishes (or after a safety timeout)
function waitForCssAnimation(el, name, ms) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      el.removeEventListener("animationend", onEnd);
      clearTimeout(safety);
      resolve();
    };
    const onEnd = (event) => { if (event.target === el && event.animationName === name) finish(); };
    const safety = setTimeout(finish, ms + 250);
    el.addEventListener("animationend", onEnd);
  });
}

// Runs one move; refuses to start if another is still going
async function runMove(move) {
  if (Scene.busy) return;
  Scene.busy = true;
  try {
    await move();
  } catch (err) {
    console.error("[scene] A move went wrong:", err);
  } finally {
    Scene.busy = false;
    Scene.lastMove = performance.now();
  }
}

// The call is answered / the video is on / the call is ending → hands off
function callIsInProgress() {
  const callState = (typeof call !== "undefined" && call.state) || "idle";
  const stage = document.getElementById("stage");
  return ["active", "video", "ended"].includes(callState) || (stage && stage.classList.contains("is-open"));
}

function phoneMetrics() {
  const phone = document.getElementById("phone");
  const height = phone.offsetHeight;
  const fillsScreen = window.matchMedia("(max-width: 600px) and (orientation: portrait)").matches;
  return {
    half: (height * THICKNESS_RATIO) / 2,
    // On a real phone the picked-up phone fills the screen, so it grows to that size
    endScale: fillsScreen ? Math.max(1, window.innerHeight / height) : 1,
  };
}


/* ---------- The first ring (2 s after the scene appears) ---------- */

function scheduleSceneRing() {
  const c = (CONFIG && CONFIG.scene) || {};
  const delay = Number.isFinite(Number(c.ringDelayMs)) ? Math.max(0, Number(c.ringDelayMs)) : 2000;
  const start = () => {
    clearTimeout(Scene.ringTimer);
    Scene.ringTimer = setTimeout(beginFirstRing, delay);
  };
  // Don't count down in a background tab she hasn't looked at yet
  if (!document.hidden) {
    start();
    return;
  }
  const onVisible = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", onVisible);
    start();
  };
  document.addEventListener("visibilitychange", onVisible);
}

// Starts the call once, ever. Also used if she taps the phone before the 2 s are up:
// the pending timer is cleared and the call starts right then (inside her tap,
// so the browser lets the ringtone play straight away).
function beginFirstRing() {
  clearTimeout(Scene.ringTimer);
  Scene.ringTimer = null;
  if (Scene.firstRingStarted) return;
  Scene.firstRingStarted = true;
  const callState = (typeof call !== "undefined" && call.state) || "idle";
  if (callState === "idle" && typeof startRinging === "function") startRinging();
}


/* ---------- Clicks on the phone ---------- */

function onHandsetClick() {
  if (Scene.busy) return;
  if (Scene.state === "facedown") runMove(flipOver);
  else if (Scene.state === "faceup") runMove(pickUp);
}

// Face-down → face-up (stays on the table)
async function flipOver() {
  if (!Scene.firstRingStarted) beginFirstRing();    // tapped before the 2 s were up
  const flip = document.getElementById("handsetFlip");
  setSceneState("flipping");
  await waitForCssAnimation(flip, "flipTurnUp", durations().flip);
  setSceneState("faceup");
}

// Face-up → face-down
async function turnFaceDown() {
  const flip = document.getElementById("handsetFlip");
  setSceneState("unflipping");
  await waitForCssAnimation(flip, "flipTurnDown", durations().flip);
  setSceneState("facedown");
}

// Face-up on the table → picked up (ends exactly in the old upright position)
async function pickUp() {
  const handset = document.getElementById("handset");
  const { half, endScale } = phoneMetrics();
  setSceneState("lifting");
  if (CONFIG.scene && CONFIG.scene.fullscreenOnPickUp) requestSceneFullscreen();

  const lying = getComputedStyle(handset).transform;   // where it lies now (from the CSS)
  // The front of the phone sits half the thickness forward. Ending the lift that
  // much further back means the screen lands exactly where the flat upright phone is.
  const upright = `translate3d(0, 0, ${-half}px) rotateX(0deg) rotateZ(0deg) scale(${endScale})`;

  // One smooth movement from the table to upright (fast start, soft finish),
  // plus a separate small rise towards her that peaks early and settles.
  await animateHandset(
    [{ transform: lying }, { transform: upright }],
    "cubic-bezier(0.2, 0.75, 0.25, 1)",
    [
      { translate: "0 0 0px", easing: "cubic-bezier(0.25, 0.7, 0.4, 1)" },
      { translate: "0 -0.6vh 110px", offset: 0.42, easing: "cubic-bezier(0.45, 0, 0.6, 1)" },
      { translate: "0 0 0px" },
    ],
    durations().pickUp
  );

  setSceneState("held");
  clearHandsetAnimation();                 // the "held" CSS takes over (transform: none)
}

// Held → back on the table, screen up, at exactly its original spot
async function putDown() {
  const handset = document.getElementById("handset");
  setSceneState("lowering");               // the CSS for this state = the lying position
  const { half } = phoneMetrics();
  const lying = getComputedStyle(handset).transform;

  // Decisive move down to the table, easing off just before it lands (no float, no snap)
  await animateHandset(
    [{ transform: `translate3d(0, 0, ${-half}px) rotateX(0deg) rotateZ(0deg) scale(1)` }, { transform: lying }],
    "cubic-bezier(0.4, 0, 0.2, 1)",
    [
      { translate: "0 0 0px", easing: "cubic-bezier(0.3, 0.6, 0.5, 1)" },
      { translate: "0 0 40px", offset: 0.3, easing: "cubic-bezier(0.5, 0, 0.7, 1)" },
      { translate: "0 0 0px" },
    ],
    durations().putDown
  );

  setSceneState("faceup");
  clearHandsetAnimation();                 // lands on the CSS lying position (identical)
}

// Runs the pose animation and the rise animation together, for the same time
async function animateHandset(poseKeyframes, poseEasing, riseKeyframes, ms) {
  const handset = document.getElementById("handset");
  clearHandsetAnimation();
  try {
    Scene.anims = [
      handset.animate(poseKeyframes, { duration: ms, easing: poseEasing, fill: "forwards" }),
      handset.animate(riseKeyframes, { duration: ms, fill: "forwards" }),
    ];
  } catch (err) {
    console.info("[scene] 3D animation not supported here, skipping it.");
    return;
  }
  await Promise.race([
    Promise.all(Scene.anims.map((a) => a.finished)).catch(() => {}),
    sceneWait(ms + 250),
  ]);
}

function clearHandsetAnimation() {
  Scene.anims.forEach((a) => a.cancel());
  Scene.anims = [];
}


/* ---------- Placing the hint text just below the phone ----------
   The text's position itself is pure CSS (see .scene-hint in scene.css):
     centre of the scene + phone height × --phone-reach + a small gap.
   All this does is measure --phone-reach: how far below the centre the phone
   and its shadow reach, IN PHONE HEIGHTS. Because that's a ratio, it stays the
   same whether the window is small, big or fullscreen, even if it happens to be
   measured while the phone is still resizing. */
function positionHint() {
  const hint = document.getElementById("sceneHint");
  const phone = document.getElementById("phone");
  const flip = document.getElementById("handsetFlip");
  const ambient = document.querySelector(".shadow-ambient");
  if (!hint || !phone || !flip || !ambient) return;
  // Only measure while the phone lies still on the table (that's when hints show)
  if (Scene.state !== "facedown" && Scene.state !== "faceup") return;
  const phoneHeight = phone.offsetHeight;
  if (!phoneHeight) return;

  // lowest visible edge of the phone: its screen, its case and the side walls
  let lowest = 0;
  flip.querySelectorAll("#phone, .phone-back, .wall").forEach((el) => {
    lowest = Math.max(lowest, el.getBoundingClientRect().bottom);
  });
  // ...and where the soft shadow underneath fades out
  const blur = phoneHeight * SHADOW_BLUR_RATIO;
  lowest = Math.max(lowest, ambient.getBoundingClientRect().bottom + blur);

  const reach = (lowest - window.innerHeight / 2) / phoneHeight;
  if (Number.isFinite(reach)) hint.style.setProperty("--phone-reach", reach.toFixed(4));

  // a long hint can wrap onto two lines on a narrow phone; CSS keeps the whole thing above the lace
  const lineHeight = parseFloat(getComputedStyle(hint).lineHeight) || hint.offsetHeight || 1;
  const lines = Math.max(1, ...[...hint.children].map((el) => Math.round(el.offsetHeight / lineHeight)));
  hint.style.setProperty("--hint-lines", lines);
}

let hintFrame = 0;
function queueHintPosition() {
  cancelAnimationFrame(hintFrame);
  hintFrame = requestAnimationFrame(positionHint);
}

// Re-measure whenever the window or the phone changes size (fullscreen, rotating a phone,
// dragging the window...). Watching the phone itself also catches the end of its resize animation.
function watchHintPosition() {
  window.addEventListener("resize", queueHintPosition);
  document.addEventListener("fullscreenchange", queueHintPosition);
  document.addEventListener("webkitfullscreenchange", queueHintPosition);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueHintPosition);
  if ("ResizeObserver" in window) {
    const watcher = new ResizeObserver(queueHintPosition);
    watcher.observe(document.documentElement);
    const phone = document.getElementById("phone");
    if (phone) watcher.observe(phone);
  }
}


/* ---------- Showing the scene ---------- */

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(resolve);
    img.onerror = () => {
      console.warn(`[scene] Couldn't load "${src}". The case will show its plain colour instead.`);
      resolve();
    };
    img.src = src;
  });
}

function waitUntil(test, maxMs) {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    const check = () => (test() || performance.now() - startedAt > maxMs ? resolve() : requestAnimationFrame(check));
    check();
  });
}

// 0 s = the table and phone appear (once the case images are ready, max 2.5 s wait)
// then the 2-second countdown to the first ring begins.
async function revealScene() {
  await Promise.race([Promise.all(CASE_IMAGES.map(loadImage)), sceneWait(2500)]);
  document.body.classList.add("scene-ready");
  await waitUntil(() => document.body.classList.contains("is-ready"), 3000);
  positionHint();
  scheduleSceneRing();
}


/* ---------- Clicks on the background ---------- */

function onBackgroundClick(event) {
  if (Scene.busy) return;
  if (performance.now() - Scene.lastMove < 100) return;   // ignore a stray second click right as a move ends
  if (callIsInProgress()) return;                         // never interrupt the call or video

  // Only the empty background counts: not the phone, its buttons, or the video
  const target = event.target;
  if (target.closest && target.closest("#handset, #stage, button, a, input, [role='button']")) return;

  if (Scene.state === "held") runMove(putDown);
  else if (Scene.state === "faceup") runMove(turnFaceDown);
}

// Keyboard: Escape does the same as clicking the background
function onSceneKey(event) {
  if (event.key !== "Escape") return;
  if (Scene.busy || callIsInProgress()) return;
  if (Scene.state === "held") runMove(putDown);
  else if (Scene.state === "faceup") runMove(turnFaceDown);
}

function requestSceneFullscreen() {
  const el = document.documentElement;
  const request = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!request || document.fullscreenElement || document.webkitFullscreenElement) return;
  try {
    const p = request.call(el, { navigationUI: "hide" });
    if (p && p.catch) p.catch(() => console.info("[scene] Fullscreen wasn't allowed. Carrying on in the window."));
  } catch (e) { /* not supported */ }
}


/* ==========================================================================
   THE PHONE'S 3D BODY
   ========================================================================== */

/* ---------- Sides ----------
   The case outline is a rounded rectangle. Each straight side gets one panel;
   each rounded corner gets CORNER_PANELS narrow panels following the curve.
   Positions are written as CSS calc() using the sizes in scene.css, so the
   phone stays correct at any screen size without recalculating.           */
const CORNER_PANELS = 6;

function wallShade(angleDeg) {
  // light comes from the top-left: walls facing it are bright, the others darker
  const facing = Math.cos(((angleDeg + 135) * Math.PI) / 180);   // 1 = faces the light
  return (0.32 * (1 - (0.55 + 0.45 * facing))).toFixed(3);
}

function makeWall({ x, y, z = "0px", angle, length, extraClass = "" }) {
  const el = document.createElement("span");
  el.className = "wall" + (extraClass ? " " + extraClass : "");
  el.style.setProperty("--x", x);
  el.style.setProperty("--y", y);
  el.style.setProperty("--z", z);
  el.style.setProperty("--a", `${angle}deg`);
  el.style.setProperty("--len", length);
  el.style.setProperty("--shade", wallShade(angle));
  return el;
}

function buildChassis() {
  const box = document.getElementById("chassis");
  if (!box) return;
  const walls = [];

  // the four straight sides
  const sideLen = "calc(var(--case-h) - 2 * var(--case-r) + 1px)";
  const endLen = "calc(var(--case-w) - 2 * var(--case-r) + 1px)";
  walls.push(makeWall({ x: "calc(var(--case-w) / 2)",  y: "0px", angle: 0,   length: sideLen }));
  walls.push(makeWall({ x: "calc(var(--case-w) / -2)", y: "0px", angle: 180, length: sideLen }));
  walls.push(makeWall({ x: "0px", y: "calc(var(--case-h) / -2)", angle: -90, length: endLen }));
  walls.push(makeWall({ x: "0px", y: "calc(var(--case-h) / 2)",  angle: 90,  length: endLen }));

  // the four rounded corners: [x side, y side, start angle]
  const step = 90 / CORNER_PANELS;
  const inward = Math.cos((step / 2) * Math.PI / 180);            // distance of a panel from the corner centre
  const panelLen = `calc(var(--case-r) * ${(2 * Math.sin((step / 2) * Math.PI / 180)).toFixed(5)} + 1px)`;
  [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]].forEach(([sx, sy, start]) => {
    for (let i = 0; i < CORNER_PANELS; i++) {
      const a = start + step * (i + 0.5);
      const rad = (a * Math.PI) / 180;
      walls.push(makeWall({
        x: `calc(${sx} * (var(--case-w) / 2 - var(--case-r)) + var(--case-r) * ${(inward * Math.cos(rad)).toFixed(5)})`,
        y: `calc(${sy} * (var(--case-h) / 2 - var(--case-r)) + var(--case-r) * ${(inward * Math.sin(rad)).toFixed(5)})`,
        angle: a,
        length: panelLen,
      }));
    }
  });

  // volume rocker + power key on the right-hand side, raised slightly off the frame
  const key = (centre, length) => makeWall({
    x: "calc(var(--case-w) / 2 + 1.6px)",
    y: `calc(var(--case-h) * ${(centre - 0.5).toFixed(3)})`,
    z: "calc(var(--thick) * 0.2)",
    angle: 0,
    length: `calc(var(--case-h) * ${length})`,
    extraClass: "wall--button",
  });
  walls.push(key(0.275, 0.11), key(0.40, 0.06));

  box.replaceChildren(...walls);
}

/* ---------- Camera ----------
   Same spots as the cut-outs in the case texture (measured in % of the case width).
   Each lens is a little stack of discs, so it really sticks out of the case. */
const LENS_SLICES = 6;
const CAMERA_PARTS = [
  { left: 8.5,  top: 7,    size: 15, flash: false },
  { left: 8.5,  top: 25.2, size: 15, flash: false },
  { left: 8.5,  top: 43.4, size: 15, flash: false },
  { left: 26.5, top: 12.5, size: 4,  flash: true  },
];

function buildCamera() {
  const box = document.getElementById("caseCamera");
  if (!box) return;
  const parts = CAMERA_PARTS.map(({ left, top, size, flash }) => {
    const lens = document.createElement("div");
    lens.className = "lens" + (flash ? " flash" : "");
    lens.style.setProperty("--l", left);
    lens.style.setProperty("--t", top);
    lens.style.setProperty("--s", size);
    const slices = flash ? 3 : LENS_SLICES;
    for (let k = 0; k <= slices; k++) {
      const disc = document.createElement("span");
      disc.className = k === 0 ? (flash ? "lens-wall" : "lens-bezel") : k === slices ? "lens-glass" : "lens-wall";
      disc.style.setProperty("--k", ((k / slices) * (flash ? 0.4 : 1)).toFixed(3));
      lens.appendChild(disc);
    }
    return lens;
  });
  box.replaceChildren(...parts);
}

/* ==========================================================================
   DECORATIONS
   ========================================================================== */

/* ---------- Pixel art ----------
   Each drawing is a little grid: every letter is one coloured square,
   a dot is empty. Change the letters to redraw them.                   */
const PIXEL_ART = {
  rose: {
    colors: { d: "#7a1a26", R: "#e8807e", r: "#ae4442", g: "#6f7f4b" },
    rows: [
      "..ddd....",
      ".dRRRd...",
      "dRrRrRd..",
      "dRRrRRd..",
      "dRrRRrd..",
      ".dRRRd...",
      "..ddd....",
      "...g.....",
      ".gg.g....",
      "..ggg.gg.",
      "....gg...",
      "....g....",
      "....g....",
    ],
  },
  heart: {
    colors: { h: "#e8807e", s: "#f6c1c0", o: "#ae4442" },
    rows: [
      ".hh.hh.",
      "hshhhhh",
      "hhhhhhh",
      ".hhhho.",
      "..hho..",
      "...o...",
    ],
  },
  sparkle: {
    colors: { c: "#f2b8b5", W: "#ffffff" },
    rows: [
      "..c..",
      "..c..",
      "ccWcc",
      "..c..",
      "..c..",
    ],
  },
  flower: {
    colors: { p: "#e8807e", y: "#f6d38a", d: "#ae4442" },
    rows: [
      ".p.p.",
      "ppypp",
      ".pdp.",
      ".p.p.",
    ],
  },
};

function pixelSvg(name) {
  const art = PIXEL_ART[name];
  const h = art.rows.length;
  const w = art.rows[0].length;
  let rects = "";
  art.rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (art.colors[ch]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${art.colors[ch]}"/>`;
    });
  });
  return { svg: `<svg viewBox="0 0 ${w} ${h}">${rects}</svg>`, cols: w };
}

// Where the little drawings go: [drawing, left %, top %, size, effect, show on phones?]
// They're kept to the sides so the middle stays clear for the phone.
const DECOR_LAYOUT = [
  ["rose",    9, 36, 1.4, "float",   false],
  ["rose",   87, 62, 1.3, "float",   false],
  ["rose",   20, 76, 1.0, "",        false],
  ["rose",   79, 22, 1.0, "",        false],
  ["heart",  26, 27, 1.0, "",        false],
  ["heart",  92, 34, 1.0, "float",   true],
  ["heart",   7, 62, 1.1, "",        true],
  ["heart",  70, 86, 0.9, "",        false],
  ["sparkle",15, 50, 1.0, "twinkle", false],
  ["sparkle",84,  9, 1.0, "twinkle", true],
  ["sparkle",74, 46, 0.9, "twinkle", false],
  ["sparkle",31, 88, 1.0, "twinkle", false],
  ["sparkle", 6, 20, 0.9, "twinkle", true],
  ["flower",  4, 86, 1.2, "",        true],
  ["flower", 95, 80, 1.2, "",        true],
  ["flower", 64,  8, 1.0, "",        false],
  ["flower", 37, 10, 1.0, "",        false],
];

function renderPixelDecor() {
  const box = document.getElementById("sceneDecor");
  if (!box) return;
  const items = DECOR_LAYOUT.map(([name, left, top, size, effect, onPhones], i) => {
    const { svg, cols } = pixelSvg(name);
    const el = document.createElement("div");
    el.className = `px px--${name}` + (effect ? ` px--${effect}` : "") + (onPhones ? "" : " px--wide");
    el.style.left = `${left}%`;
    el.style.top = `${top}%`;
    el.style.setProperty("--cols", cols);
    el.style.setProperty("--big", size);
    el.style.setProperty("--delay", `${(i * 0.37) % 3}s`);
    el.innerHTML = svg;
    return el;
  });
  box.replaceChildren(...items);
}


/* ---------- Lace doily (drawn with code: rings of circles and petals) ---------- */
function renderDoily() {
  const box = document.getElementById("doily");
  if (!box) return;

  const lace = "rgba(242, 196, 198, 0.30)";
  const laceSoft = "rgba(242, 196, 198, 0.16)";
  const fill = "rgba(232, 128, 126, 0.05)";
  let s = "";

  const ring = (count, radius, make) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      s += make(Math.cos(a) * radius, Math.sin(a) * radius, (a * 180) / Math.PI);
    }
  };

  // scalloped outer edge + picots
  ring(56, 468, (x, y) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="27" fill="${fill}" stroke="${lace}" stroke-width="2.2"/>`);
  ring(56, 497, (x, y) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${lace}"/>`);
  // eyelets
  ring(56, 425, (x, y) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="none" stroke="${lace}" stroke-width="1.8"/>`);
  s += `<circle r="452" fill="none" stroke="${laceSoft}" stroke-width="2"/>`;
  s += `<circle r="400" fill="none" stroke="${lace}" stroke-width="1.6" stroke-dasharray="3 7"/>`;
  // petal ring
  ring(28, 320, (x, y, deg) => `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="24" ry="62" transform="rotate(${(deg + 90).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" stroke="${lace}" stroke-width="2"/>`);
  s += `<circle r="380" fill="none" stroke="${laceSoft}" stroke-width="1.6"/>`;
  // net of fine spokes
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    s += `<line x1="${(Math.cos(a) * 205).toFixed(1)}" y1="${(Math.sin(a) * 205).toFixed(1)}" x2="${(Math.cos(a) * 252).toFixed(1)}" y2="${(Math.sin(a) * 252).toFixed(1)}" stroke="${laceSoft}" stroke-width="1.6"/>`;
  }
  s += `<circle r="258" fill="none" stroke="${lace}" stroke-width="1.8"/>`;
  s += `<circle r="200" fill="none" stroke="${lace}" stroke-width="1.6" stroke-dasharray="2 6"/>`;
  // inner flower
  ring(12, 120, (x, y, deg) => `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="20" ry="54" transform="rotate(${(deg + 90).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" stroke="${lace}" stroke-width="2"/>`);
  ring(8, 46, (x, y, deg) => `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="13" ry="30" transform="rotate(${(deg + 90).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="none" stroke="${lace}" stroke-width="1.8"/>`);
  s += `<circle r="12" fill="${laceSoft}" stroke="${lace}" stroke-width="1.6"/>`;

  box.innerHTML = `<svg viewBox="-510 -510 1020 1020">${s}</svg>`;
}


/* ---------- Rose petals on the table ---------- */
// [x, y] are measured in "phone heights" from the middle of the table
const PETALS = [
  [-0.44, -0.30, 20, 1.0],
  [ 0.42,  0.36, -40, 0.9],
  [-0.38,  0.44, 75, 0.8],
  [ 0.47, -0.20, 130, 0.85],
  [ 0.12,  0.58, -10, 0.7],
  [-0.52,  0.06, 200, 0.75],
];

function renderPetals() {
  const box = document.getElementById("petals");
  if (!box) return;
  const petalSvg = (id) => `
    <svg viewBox="-20 -24 40 48">
      <defs><radialGradient id="pg${id}" cx="40%" cy="30%" r="80%">
        <stop offset="0" stop-color="#c2414f"/><stop offset=".6" stop-color="#8a1f2c"/><stop offset="1" stop-color="#4f0d15"/>
      </radialGradient></defs>
      <path d="M0 -22C14 -20 18 -4 0 22C-18 -4 -14 -20 0 -22Z" fill="url(#pg${id})"/>
      <path d="M-6 -14C-2 -16 3 -15 5 -11" fill="none" stroke="#f0a0a8" stroke-width="1.4" opacity=".45" stroke-linecap="round"/>
    </svg>`;
  box.replaceChildren(...PETALS.map(([x, y, rot, size], i) => {
    const el = document.createElement("div");
    el.className = "petal";
    el.style.left = `calc(var(--phone-height) * ${x})`;
    el.style.top = `calc(var(--phone-height) * ${y})`;
    el.style.rotate = `${rot}deg`;
    el.style.setProperty("--s", size);
    el.innerHTML = petalSvg(i);
    return el;
  }));
}


/* ---------- Text from config.js ---------- */
function renderSceneText() {
  const texts = CONFIG.scene || {};
  document.querySelectorAll("[data-scene-text]").forEach((el) => {
    el.textContent = texts[el.dataset.sceneText] || "";
  });
}


/* ==========================================================================
   SET-UP
   ========================================================================== */
function initScene() {
  try {
    const cfg = CONFIG.scene || {};
    renderSceneText();
    renderPixelDecor();
    renderDoily();
    renderPetals();
    buildChassis();
    buildCamera();

    applyDurations();

    // Turned off in config.js → start with the phone already picked up
    // (call.js then schedules the call itself, as before)
    if (cfg.enabled === false) {
      document.body.classList.add("scene-ready");
      setSceneState("held");
      return;
    }

    setSceneState("facedown");
    revealScene();
    watchHintPosition();
    document.getElementById("handsetHit").addEventListener("click", onHandsetClick);
    // "click" fires for both mouse clicks and finger taps
    document.addEventListener("click", onBackgroundClick);
    document.addEventListener("keydown", onSceneKey);
  } catch (err) {
    // If anything goes wrong here, never leave her stuck with a face-down phone
    console.error("[scene] Something went wrong, showing the phone directly.", err);
    document.body.classList.add("scene-ready");
    setSceneState("held");
    if (!Scene.firstRingStarted && typeof scheduleFirstCall === "function") {
      Scene.firstRingStarted = true;
      scheduleFirstCall();               // make sure the call still comes
    }
  }
}

document.addEventListener("DOMContentLoaded", initScene);
