/* ==========================================================================
   config.js  —  THE SETTINGS FILE
   --------------------------------------------------------------------------
   Everything personal or adjustable lives here, so you never have to hunt
   through the other files to change a name, a time or a file path.

   Rules for editing:
   • Text goes inside "double quotes".
   • Every line inside { } ends with a comma.
   • If the page goes blank after an edit, you probably deleted a comma or
     a quote. Press F12 in the browser → "Console" tab to see the error.
   ========================================================================== */

const CONFIG = {

  /* ---------- Page ---------- */
  // What shows in the browser tab. Keep it boring so it doesn't spoil anything.
  pageTitle: "Home",


  /* ---------- The table scene (the phone lying face-down) ---------- */
  scene: {
    enabled: true,                 // false = skip the table, start with the phone already picked up

    // Little texts around the phone. "" hides one.
    title: "Happy Birthday Nanu ♡",
    subtitle: "a little something i made",
    hintWhileRinging: "your phone is ringing . turn it over",
    hintFaceUp: "pick it up ♡",
    footer: "made by yours truly" ,

    // Ask for browser fullscreen when she picks the phone up (ignored where not supported)
    fullscreenOnPickUp: true,

    // When the face-down phone starts ringing (buzzing), counted from the moment
    // the table and phone appear. 2000 = 2 seconds. If she taps the phone sooner,
    // the call simply starts right then (it never rings twice).
    ringDelayMs: 2000,

    // Animation speeds in milliseconds (1000 = 1 second)
    flipMs: 1100,        // turning the phone over (both directions)
    pickUpMs: 950,       // lifting it up towards her
    putDownMs: 800,      // putting it back down on the table
  },


  /* ---------- Home screen ---------- */

  // Put a photo at this path to use it as the wallpaper.
  // If the file isn't there, a built-in Samsung-style gradient is used instead.
  // Tip: a portrait (tall) photo works best, about 1080 × 2340 pixels.
  wallpaper: "assets/images/wallpaper.jpg",

  // false → "6:51"   true → "18:51"
  use24HourClock: false,

  // "real" → shows her actual laptop battery (Chrome/Edge only; others use the number below)
  // or a number from 0 to 100 to always show that.
  battery: "real",
  batteryFallback: 82,

  // The weather widget is just for looks, so it's set by hand here.
  // icon can be: "sunny", "partly-cloudy", "cloudy", "rain", "clear-night"
  weather: {
    city: "Bengaluru",
    temperature: 26,
    condition: "Partly cloudy",
    high: 29,
    low: 19,
    icon: "partly-cloudy",
  },

  // Apps on the home screen, in order (4 per row).
  // "id" must match a drawing in icons.js. "label" is the text under it.
  homeApps: [
    { id: "gallery",    label: "Gallery" },
    { id: "calendar",   label: "Calendar" },
    { id: "clock",      label: "Clock" },
    { id: "notes",      label: "Notes" },
    { id: "music",      label: "Music" },
    { id: "calculator", label: "Calculator" },
    { id: "contacts",   label: "Contacts" },
    { id: "settings",   label: "Settings" },
  ],

  // The four apps in the bottom dock.
  dockApps: [
    { id: "phone",    label: "Phone" },
    { id: "messages", label: "Messages" },
    { id: "internet", label: "Internet" },
    { id: "camera",   label: "Camera" },
  ],


  /* ---------- The incoming call (Stage 2) ---------- */
  call: {
    callerName: "Private number",   // the name shown on the call (e.g. your name as saved in her phone)
    callerDetail: "",               // small line under the name, e.g. "Mobile +91 98xxx xxxxx". "" = hide it
    callerPhoto: "",                // e.g. "assets/images/caller.jpg". "" = grey person icon

    ringDelaySeconds: 4,            // only used if scene.enabled is false (otherwise see scene.ringDelayMs)
    declineToneEnabled: true,       // three short beeps when an incoming call is declined (not after an answered call)

    // false → declining returns to the home screen, shows Call Replay, and stays quiet.
    // true  → it rings again by itself after ringAgainDelaySeconds.
    ringAgainAfterDecline: false,
    ringAgainDelaySeconds: 3,
  },

  /* ---------- How the ringing sounds while the phone is on the table ----------
     Volumes go from 0 (silent) to 1 (full). The muffled sound needs the site to be
     served (GitHub Pages / Live Server); opened straight from a folder, face-down
     is just quieter. */
  ringAudio: {
    normalVolume: 0.5,          // the ringtone once she's turned the phone over / picked it up
    faceDownVolume: 0.35,       // the ringtone while the phone lies face-down
    faceDownLowpassHz: 650,     // how muffled it is face-down: lower = more muffled (about 300–2000)
    vibrationVolume: 0.2,      // the buzz/rattle of the phone on the table (0 = no buzz sound)
    vibrationIntensity: 1,    // how rattly that buzz is: 0 = smooth hum, 1 = very rattly
    transitionMs: 900,          // how long muffled → clear takes when she turns it over (milliseconds)
  },

  files: {
    // If this file is missing, a built-in ringtone is played instead,
    // so you can test before you have your own.
    ringtone: "assets/audio/ringtone.mp3",

    // The ONE video with all your audio mixed in.
    // The one in the folder right now is a 30-second sync-test placeholder.
    // Replace it with yours (easiest: same name), or change this path to your file.
    video: "assets/video/call-master.mp4",

  },


  /* ---------- Audio behaviour ----------
     The incoming ringtone is stopped when she answers. From that point onward,
     audio comes exclusively from the MP4 video. No synthetic beeps are added. */


  /* ---------- The video (Stage 3) ----------
     All times are in SECONDS from the start of the video.
     Tip: in VLC, pause where you want something to happen and read the time
     (1:05 = 65 seconds). Decimals are fine, e.g. 42.5.                      */
  video: {
    // When the phone turns sideways and the video fills the screen.
    // Before this moment she only hears the video (the in-call screen is showing).
    montageStartsAt: 8,

    // Ask the browser to go fullscreen when she answers (laptop + Android).
    fullscreen: true,
  },


  /* ---------- After the call ---------- */
  callReplay: {
    label: "Call Replay",
    // Keep the Call Replay app on her home screen when she opens the link again later
    rememberAfterFirstCall: true,
  },


  // Testing helper: press R on the keyboard to restart the call from the beginning.
  // Set to false before you send her the link.
  devShortcuts: true,
};
