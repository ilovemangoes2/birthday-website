/* ==========================================================================
   script.js  —  WHAT MAKES THE PHONE COME ALIVE
   --------------------------------------------------------------------------
   Stage 1 jobs:
     • load the wallpaper photo (or keep the gradient if it's missing)
     • build the app icons from config.js
     • keep the clocks, date, calendar icon and clock icon showing real time
     • show battery and weather
     • give icons a "press" animation
     • play the intro animation

   Later stages will add the call, the video and replay to this file
   (or to new files next to it).
   ========================================================================== */

"use strict";


/* ---------- Small helpers ---------- */

// Shortcut for finding one element on the page, e.g.  $("#home")
function $(selector, root = document) {
  return root.querySelector(selector);
}

// Shortcut for finding ALL matching elements, as a normal list
function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

const DAY_NAMES   = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
                     "July", "August", "September", "October", "November", "December"];


/* ---------- Wallpaper ----------
   We try to load the photo first. Only if it loads do we show it,
   so a missing file never leaves a broken/black background.            */
function applyWallpaper() {
  const path = CONFIG.wallpaper;
  if (!path) return;

  // full address based on index.html, so the css/ folder doesn't confuse it
  const fullPath = new URL(path, document.baseURI).href;

  const img = new Image();
  img.onload = () => {
    document.documentElement.style.setProperty("--wallpaper-image", `url("${fullPath}")`);
  };
  img.onerror = () => {
    console.info(`[wallpaper] "${path}" not found, using the built-in gradient instead.`);
  };
  img.src = fullPath;
}

/* ---------- App icons ---------- */

// Builds ONE app button from an entry like { id: "gallery", label: "Gallery" }
function createAppElement(app) {
  const design = ICONS[app.id] || ICONS.fallback;
  if (!ICONS[app.id]) {
    console.warn(`[icons] No icon called "${app.id}" in icons.js, using a plain one.`);
  }

  const button = document.createElement("button");
  button.className = "app";
  button.type = "button";
  button.dataset.app = app.id;
  button.setAttribute("aria-label", app.label);

  button.innerHTML = `
    <span class="app-icon" style="background:${design.bg}; color:${design.cut}">${design.svg}</span>
    <span class="app-label">${app.label}</span>
  `;
  return button;
}

function renderApps() {
  const grid = $("#appGrid");
  const dock = $("#dock");

  grid.replaceChildren(...CONFIG.homeApps.map(createAppElement));
  dock.replaceChildren(...CONFIG.dockApps.map(createAppElement));
}


/* ---------- Time & date ---------- */

// Returns { time: "6:51", ampm: "PM" } (or "18:51" and "" in 24-hour mode)
function formatTime(date) {
  const minutes = String(date.getMinutes()).padStart(2, "0");
  let hours = date.getHours();

  if (CONFIG.use24HourClock) {
    return { time: `${String(hours).padStart(2, "0")}:${minutes}`, ampm: "" };
  }

  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;              // 0 → 12, 13 → 1, etc.
  return { time: `${hours}:${minutes}`, ampm };
}

// e.g. "Fri, 4 December"
function formatDate(date) {
  return `${DAY_NAMES[date.getDay()]}, ${date.getDate()} ${MONTH_NAMES[date.getMonth()]}`;
}

// Points the hands of the little Clock app icon at the real time
function updateClockIcon(date) {
  const s = date.getSeconds();
  const m = date.getMinutes() + s / 60;
  const h = (date.getHours() % 12) + m / 60;

  $$(".hand-hour").forEach((el) => el.setAttribute("transform", `rotate(${h * 30} 12 12)`));
  $$(".hand-minute").forEach((el) => el.setAttribute("transform", `rotate(${m * 6} 12 12)`));
  $$(".hand-second").forEach((el) => el.setAttribute("transform", `rotate(${s * 6} 12 12)`));
}

// Shows today's day and date on the Calendar app icon
function updateCalendarIcon(date) {
  $$(".cal-day").forEach((el) => (el.textContent = DAY_NAMES[date.getDay()].toUpperCase()));
  $$(".cal-date").forEach((el) => (el.textContent = date.getDate()));
}

function updateClock() {
  const now = new Date();
  const { time, ampm } = formatTime(now);

  $$("[data-time]").forEach((el) => (el.textContent = time));
  $$("[data-ampm]").forEach((el) => (el.textContent = ampm));
  $$("[data-date]").forEach((el) => (el.textContent = formatDate(now)));

  updateClockIcon(now);
  updateCalendarIcon(now);
}

// Updates exactly on each new second, so the clock never looks "late"
function startClock() {
  updateClock();
  const msUntilNextSecond = 1000 - new Date().getMilliseconds();
  setTimeout(() => {
    updateClock();
    setInterval(updateClock, 1000);
  }, msUntilNextSecond);
}


/* ---------- Battery ---------- */

function showBattery(percent) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  $("#batteryText").textContent = `${clamped}%`;
  // The inner bar is 19.8 units wide when full (see index.html)
  $("#batteryFill").setAttribute("width", Math.max(1.5, (19.8 * clamped) / 100));
}

async function setupBattery() {
  showBattery(CONFIG.batteryFallback ?? 82);

  // navigator.getBattery only exists in Chrome/Edge. Elsewhere we keep the fallback.
  if (CONFIG.battery === "real" && "getBattery" in navigator) {
    try {
      const battery = await navigator.getBattery();
      const refresh = () => showBattery(battery.level * 100);
      refresh();
      battery.addEventListener("levelchange", refresh);
    } catch (err) {
      console.info("[battery] Couldn't read the real battery, using the fallback number.");
    }
  } else if (typeof CONFIG.battery === "number") {
    showBattery(CONFIG.battery);
  }
}


/* ---------- Weather ---------- */

function renderWeather() {
  const w = CONFIG.weather;
  if (!w) {
    $("#weatherWidget").hidden = true;
    return;
  }

  $("#weatherCity").textContent = w.city;
  $("#weatherTemp").textContent = `${w.temperature}°`;
  $("#weatherCondition").textContent = w.condition;
  $("#weatherHiLo").textContent = `↑${w.high}° ↓${w.low}°`;
  $("#weatherIcon").innerHTML = WEATHER_ICONS[w.icon] || WEATHER_ICONS["partly-cloudy"];
}


/* ---------- Icon press feedback ----------
   One listener on the whole screen handles every icon ("event delegation"),
   so new icons added later automatically get the effect too.            */
function setupPressFeedback() {
  const screen = $("#screen");

  screen.addEventListener("pointerdown", (event) => {
    const app = event.target.closest(".app");
    if (app) app.classList.add("is-pressed");
  });

  const release = () => $$(".app.is-pressed").forEach((el) => el.classList.remove("is-pressed"));
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  screen.addEventListener("pointerleave", release);
}


/* ---------- Start everything ---------- */

function init() {
  // If config.js or icons.js failed to load, say so clearly instead of a blank page.
  if (typeof CONFIG === "undefined" || typeof ICONS === "undefined") {
    console.error("config.js or icons.js didn't load. Check the file names and the <script> lines in index.html.");
    document.body.classList.add("is-ready");
    return;
  }

  document.title = CONFIG.pageTitle || "Home";

  applyWallpaper();
  renderApps();
  renderWeather();
  startClock();
  setupBattery();
  setupPressFeedback();

  // Stage 2: set up the incoming call (lives in call.js)
  if (typeof initCall === "function") {
    initCall();
  } else {
    console.error("call.js didn't load. Check the <script> lines in index.html.");
  }

  // Wait one frame so the browser has drawn the "before" state, then animate in.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => document.body.classList.add("is-ready"));
  });
}

document.addEventListener("DOMContentLoaded", init);
