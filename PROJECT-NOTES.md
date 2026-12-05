# Project notes

A running record of what's built and what we decided, so nothing gets lost between stages.

## Folder layout

```
birthday-website/
├── index.html          the page skeleton
├── css/style.css       all the looks (colours, sizes, animations)
├── css/scene.css       the romantic table scene, phone case, charm
├── js/config.js        ALL personal settings: names, times, file paths
├── js/icons.js         app icon drawings
├── js/call.js          the incoming call: pill, call screens, ringtone, hang-up, Call Replay
├── js/video.js         the video, turn-sideways transition, fullscreen
├── js/scene.js         the phone on the table: moves, 3D sides + camera, decorations
├── js/script.js        home screen behaviour + starts everything
└── assets/
    ├── images/         wallpaper.jpg (optional)
    │                   case-fabric.jpg        ← active case base texture (replace this to change the fabric)
    │                   case-embroidery.webp   ← case layer 2: gold embroidery + stones (see-through)
    │                   case-fabric-original.jpeg ← original fabric reference supplied by the user
    │                   case-fabric.svg / case-embroidery.svg ← older editable artwork sources
    ├── audio/          ringtone.mp3 (Stage 2)
    └── video/          call-master.mp4 (Stage 3)
```

## Decisions so far

- Plain HTML/CSS/JS, no build tools. Scripts are normal `<script>` tags (not "modules"), so double-clicking index.html works.
- Laptop: the phone is shown in a realistic frame in the middle of the screen. Real phone: the frame disappears and the UI fills the screen.
- Everything inside the phone scales with the phone's width (CSS container units), so proportions stay identical on any screen.
- One single MP4 with all audio mixed in (confirmed by user). No separate audio files.
- Weather is set by hand in config.js (no internet weather service).
- Page title is boring ("Home") and search engines are asked not to list the site.
- Fonts: Inter (free, close to Samsung's look). Icons are original drawings inspired by One UI, not copies.

- Stage 2: the call runs on one "state" (idle → ringing → expanded → active → ended). Every timer is tracked so resetCall() can cancel everything (basis for Call Replay).
- (Superseded Dec 5, see 'Table sound'.) Ringtone used to be held until the first user gesture; now it is tried when the call starts and waits if the browser blocks it. If ringtone.mp3 is missing, the built-in ringtone plays. Declining an incoming call plays exactly three short disconnect beeps; answering and ending the video do not.
- Declining returns to the home screen, reveals Call Replay and stays idle (ringAgainAfterDecline: false since Stage 5.5).
- Call screen buttons (Mute, Speaker...) are decorative: they press but do nothing.
- Press R to restart the call while testing (turn off with devShortcuts: false).
- Stage 3: video starts (sound only) the moment she answers, behind the in-call screen. At `video.montageStartsAt` the laptop phone turns sideways and the video grows to fill the screen (on a real phone it just opens, and asks her to rotate if it can't rotate itself).
- Fullscreen is requested on the Answer click (the only moment browsers allow it).
- Timer follows the video's own clock.
- "New voicemail from..." pop-ups were built, then REMOVED at the user's request. No name pop-ups during the video.
- End button during the video (appears on mouse move / tap): stops everything, video shrinks back into the phone, "Call ended", home. Decided by the user.
- Call Replay appears after the first call and is remembered on that browser.
- Placeholder call-master.mp4 is a 30 s silent sync-test video: visual test pattern + running timecode, with no audio track. Replace it with the finished MP4; audio embedded in that MP4 will play after Answer.

- Stage 5.5: no synthetic sounds are added after she answers. The incoming ringtone stops before video playback; all post-answer audio comes only from the MP4. Decline has a separate three-beep disconnect tone (toggle with `CONFIG.call.declineToneEnabled`). If she presses End early, the video volume dips over 0.3 s before stopping.
- Do not redesign: home screen, frame, call screens, rotation, fullscreen transition, timer look. The laptop background around the phone is a separate later task.

- Romantic scene (inspired by itinerae's "roses are red" layout; mood only, all graphics drawn from scratch, none of their assets/code used). If their lace/flower images are ever used, their credit line "layout made by itinerae · pixels by foollovers" must be shown.
- The phone starts FACE-DOWN in portrait, ~6° tilt, on a lace doily. The call rings while face-down (buzz + light leak via CSS watching #screen[data-call]). Click 1 flips it (stays on table, screen up; pill not pressable). Click 2 lifts it into the old upright position. After that, everything is the old flow, unchanged.
- body[data-scene] = facedown / flipping / faceup / lifting / held. Mobile full-screen layout only applies once held.
- Scene texts + fullscreenOnPickUp live in config.js → scene.
- body uses overflow: clip so the oversized doily can never make the page scroll.
- Laptop background redesign = this scene (done).
- Video transition refinement (Dec 5): full-screen growth uses translate/scale instead of animating a full-window clip-path; rotation/expansion are shortened to reduce stutter. Scene hint vertical position is adjustable with `--scene-hint-offset-y` in css/scene.css.
- Phone refinement (Dec 5):
  - Charm removed completely (user's call).
  - Real 3D thickness: front (screen) pushed forward and back (case) pushed back by half of --thick (0.055 × phone height). Side walls are real 3D panels: 1 per straight side + 6 per rounded corner, built by scene.js with calc() so they follow any screen size. Walls show champagne/rose-gold metal → gold seam → burgundy case. Volume + power keys are raised panels on the right side. Lenses are stacks of discs that stick out of the case. The shadow on the table is its own layer.
  - Lift ends (and put-down starts) half a thickness further back so the screen lands exactly on the flat upright phone, with no jump.
  - Full cycle: facedown → flipping → faceup → lifting → held → lowering → faceup → unflipping → facedown. Click the phone = forward; click the background (or Escape) = back.
  - Background clicks are ignored while a move is animating, during an answered call, the video and the hang-up. A 100 ms guard catches a stray second click.
  - (superseded Dec 5, see below)

- Scene refinement (Dec 5, later):
  - Hints ("your phone is ringing . turn it over" / "pick it up ♡") moved to their own layer above the phone (z-index 3). scene.js measures the phone + shadow and places them just below; re-measured on resize/fullscreen/font load. Same VT323 font, size, colour. Very narrow screens wrap onto 2 balanced lines instead of being cut off. A soft dark pocket behind the words keeps lace from crossing them.
  - Case rebuilt much closer to the user's photos, as TWO independent layers: case-fabric.jpg (dark wine satin, embossed with a real height-map + lighting, recessed grooves, mottling, weave) and case-embroidery.webp (transparent: open antique-gold sprays flowing in streams, small flowers, faceted kite crystals in beaded settings, small rubies, seed beads, a modest red silk flower). Removed: the winding gold centre line, the big illustrated flower, the bold gold border (now a fine stitched seam).
  - Flip = one continuous rotation (CSS `rotate` with a single easing) + a separate lift (CSS `translate`), so the turn never stalls. The old version had a mid-keyframe whose easing applied per half → it slowed to a stop halfway. Verified frame by frame (0.00° off the curve).
  - Pick-up 950 ms, put-down 800 ms (were 1350), each = one smooth pose animation + a small separate rise. Durations in config.js → scene.flipMs / pickUpMs / putDownMs, passed to CSS as --flip-ms etc. JS waits for the real animationend.
  - First ring: 2000 ms after the table appears (scene.ringDelayMs), counted from when the case images are ready + the scene is shown. Tapping the phone sooner clears the timer and starts the call right then. call.js only uses its own ringDelaySeconds timer when the scene is turned off.

- Hint, shadow and table sound (Dec 5, latest):
  - Hint position is pure CSS: top = 50% + phone height × --phone-reach + --scene-hint-gap + --scene-hint-offset-y, capped above the bottom lace. scene.js only measures --phone-reach (a ratio, in phone heights), via ResizeObserver + resize + fullscreenchange + fonts. Being a ratio, it can't go stale while the phone's height animates, which was what threw it off in fullscreen. Same text position windowed / fullscreen / back.
  - Phones held sideways (max-height 480px, landscape): the phone rests at scale 0.72 (like portrait phones already do) so the hint fits between it and the lace.
  - Very short laptop windows (under ~700 px tall): the text sits right above the lace, over the faint outer fade of the shadow; never over the phone or the lace.
  - Shadow = one layer (.handset-shadow) with .shadow-ambient (soft, wine-tinted, leans right since the light is top-left) and .shadow-contact (thin dark line at the edges). Flickers with the buzz, softens during the flip, broadens + fades on lift, comes back on put-down. No glow.
  - Face-up glow removed: once turned over the screen is clean (only the face-down leak pulse remains).
  - Table sound (call.js → Ringtone, settings in config.js → ringAudio): one shared AudioContext. Ringtone → low-pass "muffler" → volume → gate. Face-down: faceDownVolume + low-pass at faceDownLowpassHz. Turning over glides to normalVolume + open filter over transitionMs. Buzz/rattle = generated texture (uneven knocks + noise, no pitched notes), only while ringing on the table, timed from the tableBuzz animation itself (measured 0–24 ms apart). Answer/Decline close everything within 15 ms. One ringtone at a time (checked with repeated replays).
  - The ringtone file is decoded into Web Audio when the site is served (GitHub Pages / Live Server). Opened straight from a folder, browsers block that, so it plays through a plain <audio> element and face-down is only quieter. The built-in ringtone (no file) is muffled everywhere.
  - Autoplay: tried when the call starts. If blocked, it stays pending (never marked as playing) and starts on her first click/tap. In practice that's usually the flip click, so she hears it clear up as the phone turns.
  - A silent keep-alive input on the muffler stops Chrome from freezing a half-done fade during gaps in the ringtone.

## Stage status

- [x] Stage 1: home screen
- [x] Stage 2: incoming call
- [x] Stage 3: voicemail + video
- [x] Stage 4: monologue + ending (monologue visuals live in the video itself)
- [~] Stage 5: replay + polish (Call Replay done; real-device testing left)
- [ ] Stage 6: going live
