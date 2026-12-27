# HyperMapping

Web-first projection mapping for phones and laptops: pin a video (or a generated picture) onto a surface or a whole box, with several faces, a 3D virtual-projector simulator, phone-camera auto-calibration, saved setups, random visuals, sound reaction, and a box that opens up to show a little universe inside. It runs in the browser (WebGPU, with a WebGL2 fallback) and needs no app install.

## Start it with one click (Windows)

Double-click the **HyperMapping** shortcut on the Desktop (or `start-hypermapping.bat`). It builds the app only if the code changed since the last build, serves the finished files (light on memory), and opens the app and the simulator in your browser. It also prints the address to use on your phone. Close its window to stop. The shortcut was made by `create-desktop-shortcut.ps1` (run it again if you move the folder).

- Add `-Dev` (`start-hypermapping.bat -Dev`) for the heavier dev server with live reload.
- The self-signed certificate warning is expected: accept it once per browser.

## Run

    npm install
    npm run dev        # https://<your-LAN-IP>:5173  (self-signed cert: accept the warning)
    npm test
    npm run build

HTTPS is required: WebGPU only exists in secure contexts. Plain `http://<LAN-IP>`
silently falls back to WebGL2. Android alternative: `adb reverse tcp:5173 tcp:5173`
then open `https://localhost:5173`.

## Use

- **Demo video** loads the bundled HYPERmapping demo (about 10 MB, 720p) with one tap, so you can try mapping without finding a video first. It is served from `public/demo/`.
- **Load video** picks a file from the phone. **Drag the four pins** (for the selected face) onto the corners of your surface.
- **Play mode** hides every control. To come back, tap or click the invisible top-left square, or press Esc (a first Esc in fullscreen only leaves fullscreen; press Esc again).
- **Open output window** opens `#output` (desktop/tablet: drag it to the projector and click once for fullscreen).
- `?renderer=webgl2` or `?renderer=webgpu` forces a backend.
- With no video loaded the app shows a built-in **test pattern** (a grid with lettered columns and numbered rows, corner labels, a TOP arrow, a circle, a word that reads wrong if mirrored, and a blinking dot that shows it is live), in the app, the Output window and the simulator, so you can line up pins and check slices without a video. **Test pattern** in the toolbar forces it on even when a video is loaded. If your browser cannot make it, the button is greyed out and the picture stays black until you load a video.

## Mapping a box (several faces)

- **+ Face** adds another grid (up to 6). Each face has its own four pins; pick a face with its tab, then drag its pins onto that face of the box. **Delete** removes the selected face, **Reset corners** resets just that face.
- All faces share one video. Each face shows its own **slice** of it, like unfolding the box: **Edit slice** opens a box that stands for the whole video (there is no picture of the video yet) where you drag the selected face's rectangle (drag the body to move it, a corner to resize it); press Done to see the result. New faces start as equal strips.
- Play mode and the output window show every face.
- **Grab:** press and drag on the body of a shape (the real shape, so a circle's or triangle's empty frame corners don't count) to move the whole thing; pressing it also selects it. The corner handles still win when you press right on one. With **Glue** on, pins glued to the shape's corners move with it, so neighbours follow and joins stay joined; with Glue off only that shape moves and shared corners separate (the glue breaks). The shape stops at the canvas edge instead of squashing, and a move that would break any glued face is refused. No snapping while grabbing (snapping stays on the single pin handles). A shape sitting under the toolbar does not take presses meant for its buttons.
- **Glue** (toolbar, on by default): pins that sit on the same spot belong together. Drag one and the others move with it, so a box corner shared by three faces moves all three. Drag a pin close to a pin of another face and it snaps onto it. A small dim dot marks the corners of your other faces and a ring marks a glued pin. To pull a pin away from its neighbours, switch Glue **off**, drag it, then switch Glue back on. A move that would break any face is refused.

## Virtual projector (simulator)

- Open `/simulator.html` (for example `https://localhost:5173/simulator.html`) in another tab while the main app is open and a video is loaded. It shows a 3D box with your real output projected onto it from a virtual projector; drag to orbit.
- Set the box size and turn, and the projector's distance, side angle, lens height, throw ratio (from its spec sheet) and lens shift.
- **Solve** computes each visible face's four pins from those numbers and previews the video wrapped on the box. **Send to app** replaces the main app's faces with them, so you start from a good layout and only nudge the pins.
- Treat the result as a starting point built from measurements; tape-measure error means you will still nudge the pins. Some things decide whether the pins are physically right at all:
  - The pins are only right when the app's output fills the projector image: open the Output window fullscreen on the projector, or mirror a screen whose shape matches the projector.
  - The simulator assumes the projector image shape chosen in the Image shape dropdown (16:9 by default). A phone wider than 16:9 (for example 19.5:9) mirrored to a 16:9 projector is letterboxed, so choose that phone's shape in Image shape or every pin will be off vertically.
  - The main app's own browser window is not the projector's shape, so its pins may look stretched there while the numbers are correct.
  - Lens shift: the model aims the lens axis at the box centre. Many cheap projectors have a fixed throw offset and are tilted instead, so leave Lens shift at 0 unless the axis really points at the box.

## Camera calibration

Let a phone camera find the pins for you.

1. Press **Calibrate**, scan the QR code with the phone (accept the certificate warning, allow the camera) and point it at the box. Hold it still.
2. Open the **Output window**, drag it to the projector and click it once for fullscreen.
3. Press **Start scan**. The projector flashes stripes for about 20 to 30 seconds; the phone watches.
4. The phone's picture appears. For each face tap its four corners: top-left, top-right, bottom-right, bottom-left. **Apply** replaces those faces' pins (save a setup first if you want to keep the old ones); then nudge as usual.  **Save result as setup** stores the new pins in Setups without changing your current ones.

- The phone and the computer must be on the same Wi-Fi. The link goes through the app's own server, so use the one-click launcher (or `npm run dev` / `npm run preview`), not a static host.
- The pins are only right when the Output window fills the projector image (see the notes under Virtual projector).
- Dim the room, aim so the projected picture covers the faces, and keep the phone steady. A tap on an unlit part of a face is refused with a message.

## Random visuals

No video handy? The **Visuals** button in the toolbar opens a panel that fills your faces with moving, generated pictures (Plasma, Kaleidoscope, Neon, Particles).

- **On / Off** switches the visuals. They always start Off after a reload; your last look and shuffle choice are remembered.
- **Look:** Auto mixes all four; pick one to lock to that style (the picture changes straight away). **Randomize** gives you a new look (and turns the visuals on), with a short cross-fade.
- **Speed:** a slider under the Look picker, 0.25x to 2x; moving it never makes the picture jump. Speed scales both the look's own motion and the loudness speed-up.
- **Auto-shuffle** (Off, 15 s, 30 s, 60 s) picks a new look by itself while the visuals are on. It runs in the Editor tab, so a minimised or background Editor tab can drift or slow the shuffle (browsers throttle hidden tabs): keep the Editor window visible.
- **Codes:** every look has a short code such as `K-7F3A92C1B`. **Copy** it, and type one into **Use code** to bring the same look back. The same code gives the same look and palette on another device, with slightly less fine detail on phones and tablets (they use a cheaper shader).
- **Priority:** the Test pattern button always wins; otherwise visuals that are On replace a loaded video; with visuals Off a loaded video shows, and with neither you see the test pattern.
- The Output window shows the same look in step with the editor.
- A minimised Output window pauses its drawing (the browser stops it); restore it and it carries on.
- If the browser cannot do this, the button is greyed out and everything else works as before.

### Sound reaction

The visuals can react to music. In the Visuals panel, under **Sound**, press **Listen** and allow the microphone.

- **Bass punch** makes the picture pulse on low sounds, **Treble sparkle** adds shimmer on high sounds, **Volume speeds motion** makes the movement faster when it is loud, and **Big beat starts a new look** picks a new look on a strong beat (never more often than every 6 seconds, and only while the visuals are on).
- **Sensitivity** (0.2 to 3) sets how strongly it reacts. If the bars jump around in a silent room, lower Sensitivity. The three bars show what the microphone is hearing.
- Keep the Editor window visible: browsers slow down hidden tabs, which makes the reaction stutter.
- The microphone stays in the browser. Only three numbers (bass, treble, volume) are sent to the other windows; no sound is recorded or sent anywhere. Listening is never remembered: after a reload press Listen again. Your Sensitivity and tick boxes are remembered.
- Each window reacts to its own copy of the numbers, so the Editor, Output and simulator pictures are close but not pixel-identical while music drives the speed.
- If the microphone is blocked, missing or busy, the panel says so and everything else keeps working.

## Triangles and circles (face shapes)

- **+ Face** now asks what shape to add: **Quad**, **Triangle** or **Circle**. Every face is still a four-handle frame; the shape is cut out of it. A circle is the ellipse inside the frame (it squashes into an ellipse when the wall is seen at an angle). A triangle has its point in the middle of the top edge and its base along the bottom edge (centred-point triangles only: equilateral, tall or flat, not lopsided or right-angled).
- The **Shape** row under the face tabs changes the selected face's shape; its pins and slice stay as they are. The dashed outline is the frame you are dragging, the solid outline is the shape; the empty frame corners of a triangle or circle are not drawn on the wall.
- The slice stays a rectangle of the video over the whole frame; the shape just hides part of it (**Edit slice** outlines the shape on the slice). The edge is smoothed, Glue, Setups and Export/Import all keep the shapes.
- The simulator's box still solves to plain quads, and **Send to app** replaces the whole face list (so it replaces a shaped collage).

## Different content on each shape

Each face can show its own thing. Pick a face tab, then use the **Source** row under the Shape row:

- **Video** shows that face's slice of the loaded video (every face starts here, and every older saved setup loads as all Video). There is still only one video.
- **Test pattern** shows the calibration grid on just that face.
- **Visual look** gives the face its own moving visuals. A **Look** row then appears: **Own look** (the face has its own look) or **Same as Face N** (the face follows another face's look; each face still shows its own slice of it, so a look can run across several faces).
- At most **4 different looks** run at once. Faces sharing a look count once, so you can still share when 4 are running. When the limit is reached, Visual look / Own look are greyed out (hover for why).
- The **Visuals** panel edits the selected face's look: Randomize, Look style, Speed, Auto-shuffle and the look code apply to that look only, and every face set to Same as it follows. Randomizing one face never changes another face's look.
- Deleting a face whose look others share, or switching it to Video or Test pattern, hands the look to the first face that shared it (the picture carries on); the others then follow that face.
- The toolbar **Test pattern** button still puts the pattern on **every** face at once (for lining up). It is not saved; switch it off and each face goes back to its own source.
- Sound: there is **one microphone** for everything. Listen/Stop, Sensitivity and the tick boxes stay in the Sound section and drive every look the same way.
- If no video is loaded, a Video face shows the test pattern. If the browser cannot make the visuals, a look face shows the video (or the test pattern) instead, and the panel says so.
- Setups, Export/Import and the remembered layout keep each face's source and look. The Output window and the simulator should show the same per-face picture as the Editor (not yet checked on real devices, see below).
- With 3 or 4 looks running, each look is drawn smaller (640x360 instead of 960x540) so four stay smooth; you may notice slightly softer visuals.

## The box opens up (Room)

Makes a real box look see-through, with a little universe and a Welsh dragon inside. Each side becomes a window into one 3D world, drawn for where people stand.

**Try it without a projector:** open the app and the simulator side by side. In the simulator tick **Put the room in the box**, then press **Solve**, **Send to app**, **Stand here** and **Open / close the box**.

**On a real box:**

1. Map the box's faces as usual (by hand, with the simulator or with Calibrate).
2. For each face choose **Room** in the Source row, then say which side it is: **Front, Right, Left, Top or Back**. At most 4 faces, quads only.
3. Type the box's size, and where people stand: how far from the box's middle, how far round to the side (0 is straight in front of the front face, plus is towards the right side), and how high their eyes are above whatever the box stands on.
4. Press **Check corners**. The lines should carry on across the box's edges. If one side looks turned, select it and press **Turn**.
5. Press **OPEN THE BOX**, or the **O** key (it works in Play mode too). It opens in 8 seconds and closes in 2. It always starts closed after a reload.

- **Listen to music** lets it react: the core beats with the bass, the stars glitter with the high notes, and a closed box thumps from inside. Sensitivity is in the Visuals panel.
- The trick is exact from **one spot** and bends as you move away. It suits a small group, or a camera. A plain matt white box in a dark room should work best.
- A side people cannot see from that spot stays dark, and the panel says so.
- The first time, the 3D part can take several seconds to load.
- It is built not to flash or strobe, even with loud music.

## Saving your setup

- **Setups** (in the toolbar) opens the setups panel. Type a name and press **Save**: the layout of all your faces (pins and slices) is stored in this browser. **Load** brings one back, **Delete** removes one (tap twice). Saving under an existing name replaces it. You can keep up to 30.
- The **video is not saved**: after loading a setup, load your video again.
- **Export file** downloads the current layout as a small `.json` file, and **Import file** loads one: use these as a backup or to move a setup to another device or browser. Saved setups live in this browser only and are lost if you clear its data or use a private window.
- The Editor also **remembers your last layout** and restores it when you reload. **Start fresh** (tap twice) goes back to a single default face.
- On an iPhone, Export may open a preview that needs "Save to Files".

## Known limits

- A phone cannot use the output window as a second screen; it opens a tab. For a phone plugged into a
  projector over USB-C/HDMI, use Play mode (screen mirror). True extended display needs the native shell (later milestone).
- At most 4 different visual looks at once (sharing a look is free). Each running look costs a hidden canvas and shader, so on a phone 3-4 looks may run warm or drop frames; use shared looks or Video faces if it struggles.
- iPhone Safari cannot make a non-video element fullscreen, so Play mode stays inside the browser
  chrome there. Use Share > Add to Home Screen and launch from the icon instead (the manifest is fullscreen).

## Status

Automated checks: the test suite (about 770 tests), the typecheck and the production build all pass.

Checked by hand by the author, on a laptop and a phone:

- Single-face and multi-face (box) mapping, slices, glued corners, Play mode, the Output window.
- The virtual-projector simulator (Solve, Send to app).
- Saved setups and the remembered last layout.
- The test pattern, the demo video and the Visuals (laptop).
- Camera calibration end to end: pairing the phone, the scan, tapping corners, Apply and Save result as setup.
- Triangle and circle faces: pixel-checked in headless Chrome on the WebGL2 renderer (clean anti-aliased edges, quads unchanged). Not yet looked at by the author on a real browser or phone.

Not checked on real hardware yet:

- **How accurate calibration is on a real box with a real projector.** In tests with a simulated camera the recovered corners are within about 0.2 pixel; a real room, lens and projector will be less exact, so expect to nudge the pins.
- **Sound reaction with a real microphone.** The microphone sensitivity numbers (noise floor, gate) are educated guesses; if the bars jump in a silent room, lower Sensitivity.
- **Face shapes on the WebGPU renderer and on a phone.** The WebGPU shader mirrors the WebGL2 one but could not be run in the headless check (no WebGPU adapter there); add a triangle and a circle and look at the edges and at how easy the handles are to grab. `?renderer=webgl2` forces the checked path.
- **Different content on each shape.** Tried by the author on the laptop and working. Pixel-checked in headless Chrome on the WebGL2 renderer only (two looks differ, a shared look matches its owner, the pattern face shows the pattern, Randomize on one look leaves another look's pixels identical, the look hand-over keeps the picture lit, 4 looks shrink to 640x360 and stay lit, a browser without visuals falls back to the pattern). Still not checked: it on a phone, `?renderer=webgpu` in a real browser (the headless check has no WebGPU), and hard numbers for frame rate and heat with 4 looks at once.
- **The Room on a real box.** Checked in the simulator and in headless Chrome (both renderers); not yet with a real projector, a phone or real music.
- **The 20-minute thermal run** and the phone frame rate for Plasma and Kaleidoscope over a long session (phones use a cheaper version of those two looks).
- iPhone-specific behaviour of the camera and microphone pages.

## Project layout and design documents

- `src/renderer/`: the WebGPU and WebGL2 renderers (one shared interface). `src/warp/`: the perspective maths. `src/surfaces/`: faces, shapes, slices and glued corners. `src/room/`: the see-through box. `src/sim/`: the 3D virtual projector. `src/setups/`: saving and loading. `src/calibrate/`: camera auto-calibration. `src/generator/`: the random visuals. `src/audio/`: sound reaction. `src/sources/`: video, the test pattern and the demo. `src/ui/`: the screens. `tools/`: the small server plugin that links the phone camera to the laptop.
- Every feature has a design spec and an implementation plan in `docs/superpowers/specs/` and `docs/superpowers/plans/` (the original idea trail is in `docs/notes/`).
- `docs/prototypes/sim.html`: the first three.js box demo that started the simulator idea. Nothing loads it; open it straight in a browser.
- The root keeps only what has to be there: the page entries (`index.html`, `simulator.html`, `camera.html`), the build config files, and the start scripts (the Desktop shortcut points at `start-hypermapping.bat`).
- `media/` (git-ignored, on this computer only) holds the full-size `HYPERmapping Demo Video.mp4` (about 41 MB). The app uses the smaller copy in `public/demo/`.
- `npm test` runs the tests; `npm run build` makes the production build.
