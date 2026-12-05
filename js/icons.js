/* ==========================================================================
   icons.js  —  THE APP ICON DRAWINGS
   --------------------------------------------------------------------------
   Each app icon is a small drawing written in SVG (a text format for
   pictures). You don't need to understand the drawing code. What you can
   safely change:
     • bg   → the background colour of the icon (a CSS gradient or colour)
     • cut  → the colour used for "holes" in the drawing (usually the bg's
              darker colour, so cut-outs look see-through)
   All drawings use a 24 × 24 grid ("viewBox").
   ========================================================================== */

const ICONS = {

  phone: {
    bg: "linear-gradient(160deg, #4fd68a 0%, #1fae5b 100%)",
    cut: "#1fae5b",
    svg: `<svg viewBox="0 0 24 24"><path fill="#fff" d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>`,
  },

  messages: {
    bg: "linear-gradient(160deg, #5aa2ff 0%, #2f74f5 100%)",
    cut: "#2f74f5",
    svg: `<svg viewBox="0 0 24 24">
      <rect x="3" y="4" width="18" height="13" rx="4.2" fill="#fff"/>
      <path d="M6.4 15.6 5.5 20.6 11.6 16.6Z" fill="#fff"/>
      <circle cx="8" cy="10.5" r="1.25" fill="currentColor"/>
      <circle cx="12" cy="10.5" r="1.25" fill="currentColor"/>
      <circle cx="16" cy="10.5" r="1.25" fill="currentColor"/>
    </svg>`,
  },

  internet: {
    bg: "linear-gradient(160deg, #8a7dff 0%, #4f46e5 100%)",
    cut: "#5b50ee",
    svg: `<svg viewBox="0 0 24 24">
      <ellipse cx="12" cy="12" rx="10.2" ry="3.4" transform="rotate(-20 12 12)" fill="none" stroke="#fff" stroke-width="1.5" opacity=".85"/>
      <circle cx="12" cy="12" r="5.7" fill="#fff"/>
      <path d="M2.42 15.49A10.2 3.4 -20 0 0 21.58 8.51" fill="none" stroke="currentColor" stroke-width="3.4"/>
      <path d="M2.42 15.49A10.2 3.4 -20 0 0 21.58 8.51" fill="none" stroke="#fff" stroke-width="1.5"/>
    </svg>`,
  },

  camera: {
    bg: "linear-gradient(160deg, #ff8a6b 0%, #f0433a 100%)",
    cut: "#f04d3e",
    svg: `<svg viewBox="0 0 24 24">
      <rect x="8" y="4.3" width="8" height="4" rx="1.4" fill="#fff"/>
      <rect x="2.8" y="6.8" width="18.4" height="13" rx="3.4" fill="#fff"/>
      <circle cx="12" cy="13.3" r="4.2" fill="currentColor"/>
      <circle cx="12" cy="13.3" r="2.5" fill="#fff" opacity=".92"/>
      <circle cx="17.7" cy="9.8" r=".9" fill="currentColor"/>
    </svg>`,
  },

  gallery: {
    bg: "linear-gradient(160deg, #ff6fae 0%, #e0337a 100%)",
    cut: "#e23d80",
    svg: `<svg viewBox="0 0 24 24">
      <g fill="#fff">
        <ellipse cx="12" cy="7.1" rx="2.9" ry="4.4"/>
        <ellipse cx="12" cy="7.1" rx="2.9" ry="4.4" transform="rotate(72 12 12)" opacity=".92"/>
        <ellipse cx="12" cy="7.1" rx="2.9" ry="4.4" transform="rotate(144 12 12)" opacity=".86"/>
        <ellipse cx="12" cy="7.1" rx="2.9" ry="4.4" transform="rotate(216 12 12)" opacity=".92"/>
        <ellipse cx="12" cy="7.1" rx="2.9" ry="4.4" transform="rotate(288 12 12)" opacity=".86"/>
      </g>
      <circle cx="12" cy="12" r="2.3" fill="currentColor"/>
    </svg>`,
  },

  // The calendar's day and date are filled in live by script.js
  calendar: {
    bg: "#ffffff",
    cut: "#ffffff",
    svg: `<svg viewBox="0 0 24 24">
      <text class="cal-day" x="12" y="8.2" text-anchor="middle" font-size="4.4" font-weight="700" fill="#1fae5b" letter-spacing=".3">FRI</text>
      <text class="cal-date" x="12" y="19.4" text-anchor="middle" font-size="11" font-weight="500" fill="#1d1f24">4</text>
    </svg>`,
  },

  // The clock's hands are turned live by script.js
  clock: {
    bg: "linear-gradient(160deg, #343844 0%, #15171d 100%)",
    cut: "#15171d",
    svg: `<svg viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="8.8" fill="#fff"/>
      <g fill="#9aa0ab">
        <rect x="11.55" y="4.2" width=".9" height="1.6" rx=".45"/>
        <rect x="11.55" y="18.2" width=".9" height="1.6" rx=".45"/>
        <rect x="4.2" y="11.55" width="1.6" height=".9" rx=".45"/>
        <rect x="18.2" y="11.55" width="1.6" height=".9" rx=".45"/>
      </g>
      <line class="hand-hour"   x1="12" y1="12" x2="12" y2="7.8" stroke="#1d1f24" stroke-width="1.6" stroke-linecap="round"/>
      <line class="hand-minute" x1="12" y1="12" x2="12" y2="5.6" stroke="#1d1f24" stroke-width="1.1" stroke-linecap="round"/>
      <line class="hand-second" x1="12" y1="13.6" x2="12" y2="5" stroke="#ff4d4d" stroke-width=".55" stroke-linecap="round"/>
      <circle cx="12" cy="12" r=".9" fill="#ff4d4d"/>
    </svg>`,
  },

  notes: {
    bg: "linear-gradient(160deg, #ffcf5c 0%, #ffa21f 100%)",
    cut: "#ffab2b",
    svg: `<svg viewBox="0 0 24 24">
      <rect x="5" y="3.5" width="14" height="17" rx="2.8" fill="#fff"/>
      <rect x="8" y="8" width="8" height="1.5" rx=".75" fill="currentColor"/>
      <rect x="8" y="11.3" width="8" height="1.5" rx=".75" fill="currentColor"/>
      <rect x="8" y="14.6" width="5" height="1.5" rx=".75" fill="currentColor"/>
    </svg>`,
  },

  music: {
    bg: "linear-gradient(160deg, #d08bff 0%, #8f4dff 100%)",
    cut: "#9a55ff",
    svg: `<svg viewBox="0 0 24 24" fill="#fff">
      <circle cx="7.2" cy="17.4" r="2.7"/>
      <circle cx="17.2" cy="15.4" r="2.7"/>
      <rect x="8.5" y="6.6" width="1.6" height="11"/>
      <rect x="18.5" y="4.6" width="1.6" height="11"/>
      <path d="M8.5 6.6 20.1 4.3V7.4L8.5 9.7Z"/>
    </svg>`,
  },

  calculator: {
    bg: "linear-gradient(160deg, #36d6c3 0%, #0d9e8e 100%)",
    cut: "#0d9e8e",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round">
      <path d="M5.5 8h5M8 5.5v5"/>
      <path d="M13.5 8h5"/>
      <path d="M6 14l4 4M10 14l-4 4"/>
      <path d="M13.5 14.8h5M13.5 17.2h5"/>
    </svg>`,
  },

  contacts: {
    bg: "linear-gradient(160deg, #ffa66b 0%, #ff6b35 100%)",
    cut: "#ff6b35",
    svg: `<svg viewBox="0 0 24 24" fill="#fff">
      <circle cx="12" cy="8.6" r="3.8"/>
      <path d="M4.8 19.6c.7-3.9 3.6-6.1 7.2-6.1s6.5 2.2 7.2 6.1c.1.5-.3.9-.8.9H5.6c-.5 0-.9-.4-.8-.9z"/>
    </svg>`,
  },

  settings: {
    bg: "linear-gradient(160deg, #a3abb9 0%, #687182 100%)",
    cut: "#687182",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff">
      <circle cx="12" cy="12" r="7.6" stroke-width="2.8" stroke-dasharray="2.97 3"/>
      <circle cx="12" cy="12" r="4.9" stroke-width="3.2"/>
    </svg>`,
  },

  // Appears after the call ends (Stage 3)
  callReplay: {
    bg: "linear-gradient(160deg, #ff9ab8 0%, #ff4f7b 100%)",
    cut: "#ff5a84",
    svg: `<svg viewBox="0 0 24 24">
      <path d="M19 12A7 7 0 1 1 16.95 7.05" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>
      <path d="M17.5 5.4 18.3 8.4 15.3 7.6Z" fill="#fff" stroke="#fff" stroke-width="1" stroke-linejoin="round"/>
      <path fill="#fff" transform="translate(7.6 7.6) scale(.37)" d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/>
    </svg>`,
  },

  // Used if an app id in config.js doesn't match anything above
  fallback: {
    bg: "linear-gradient(160deg, #9aa3b2 0%, #5c6575 100%)",
    cut: "#5c6575",
    svg: `<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="3.5" fill="#fff" opacity=".9"/></svg>`,
  },
};


/* --------------------------------------------------------------------------
   Weather widget pictures (64 × 64 grid)
   -------------------------------------------------------------------------- */
const WEATHER_ICONS = {
  "sunny": `<svg viewBox="0 0 64 64">
    <g stroke="#FFD34D" stroke-width="3.5" stroke-linecap="round">
      <path d="M32 6v7M32 51v7M6 32h7M51 32h7M13.6 13.6l5 5M45.4 45.4l5 5M13.6 50.4l5-5M45.4 18.6l5-5"/>
    </g>
    <circle cx="32" cy="32" r="12" fill="#FFD34D"/>
  </svg>`,

  "partly-cloudy": `<svg viewBox="0 0 64 64">
    <circle cx="25" cy="24" r="12" fill="#FFD34D"/>
    <g fill="#fff">
      <circle cx="31" cy="39" r="10"/>
      <circle cx="43" cy="35" r="12.5"/>
      <circle cx="52" cy="43" r="7.5"/>
      <rect x="21" y="39" width="38" height="12" rx="6"/>
    </g>
  </svg>`,

  "cloudy": `<svg viewBox="0 0 64 64">
    <g fill="#cfd6e3">
      <circle cx="24" cy="26" r="8"/><circle cx="34" cy="22" r="10"/>
      <rect x="16" y="24" width="30" height="10" rx="5"/>
    </g>
    <g fill="#fff">
      <circle cx="28" cy="40" r="10"/><circle cx="41" cy="35" r="12.5"/><circle cx="51" cy="43" r="7.5"/>
      <rect x="18" y="40" width="40" height="11" rx="5.5"/>
    </g>
  </svg>`,

  "rain": `<svg viewBox="0 0 64 64">
    <g fill="#fff">
      <circle cx="24" cy="28" r="10"/><circle cx="37" cy="23" r="12.5"/><circle cx="47" cy="31" r="7.5"/>
      <rect x="14" y="28" width="40" height="11" rx="5.5"/>
    </g>
    <g stroke="#7cc4ff" stroke-width="3.2" stroke-linecap="round">
      <path d="M22 45l-3 7M33 45l-3 7M44 45l-3 7"/>
    </g>
  </svg>`,

  "clear-night": `<svg viewBox="0 0 64 64">
    <path d="M40 10a22 22 0 1 0 15 36A18 18 0 0 1 40 10z" fill="#FFE08A"/>
  </svg>`,
};
