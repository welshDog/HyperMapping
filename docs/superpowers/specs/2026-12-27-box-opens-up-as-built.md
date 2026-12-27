# The box opens up: as built (2026-12-27)

Design: `2026-12-27-box-opens-up-design.md`. Plan: `../plans/2026-12-27-hypermapping-box-opens-up.md`. Merged to main in PR #2 (2026-12-27).

## What was built

- **Window maths** (`src/room/window.ts`): an off-axis camera from the viewer's eye through each side of the box, with the side's `turn`. World space is the box's own: y = 0 is what it stands on, front is +Z.
- **Face data**: `FaceSource` gained `'room'`; a room face carries `room: { side, turn }`. `normalizeSources` keeps the rules: quads only, no side twice, at most 4 room faces; anything else becomes a Video face. Choosing a side another face has swaps the two.
- **Room settings** (`src/room/settings.ts`): box size and viewing spot, remembered in the browser and saved as an optional `room` part of a setup, only when a face shows the room.
- **One canvas, four slots** (`src/room/atlas.ts`): 768 x 768. `surfacesForRenderer` swaps a face's slice for its slot only while it really shows the room. The Editor, Output window and simulator all use it.
- **Renderers take a live canvas** as well as a video (`src/renderer/live-canvas.ts`). It is uploaded only after `markDrawn`. WebGPU has a second pipeline for it, because canvases cannot be external textures.
- **Room host** (`src/room/host.ts`): loads three.js and the scene when a face first shows the room. A failed start is not retried; faces fall back to the video, else the pattern.
- **The scene** (`src/room/little-universe.ts`, positions in `universe.ts`). Everything comes from the clock. Nothing may face "the camera" (sprites, points): each side has its own camera, so it would not match at the edges. Glows face the viewer's eye instead.
- **The dragon's head comes out along its own line of sight**, so from the viewing spot it cannot pass the box's outline.
- **Opening and closing** (`show.ts`, `shell.ts`): one number, 0 to 1, drives every stage. 8 s to open, 2 s to close, and it can turn round half way.
- **Sound** (`sound.ts`): bass swells the core and lights the cracks of a closed box, treble makes the stars glitter, volume widens the wing beats. Levels can only rise and fall at a limited speed.
- **Channel**: new `room` (settings + show) and `openBox` (simulator presses the Editor's button); `layout` may carry room settings.

## Different from the design

- The canvas goes straight to the renderers, not through a live video (approved after the speed test).
- The simulator also has an **Open / close the box** button, and the room panel has **Listen to music**.
- `src/room/scene.ts` has no special handling for a lost graphics context beyond skipping frames while it is lost; three.js restores itself. Not tested.

## Checks

Windows laptop, 8 GB, Intel UHD, headless Chrome.

- 771 tests, typecheck and production build pass.
- **Corners:** the real room canvas wrapped on a box against a direct 3D view of the same scene: 0.02 to 0.11% of the box's pixels clearly differ (6 moments while open, 6 during opening).
- **No flashing:** whole-picture brightness (relative luminance, 0 to 1) 30 times a second through opening, open and closing. Biggest change within a third of a second: 0.023. With sound switching fully on and off 4, 8 and 20 times a second: 0.020 or less. The usual flash guideline starts at 0.1.
- **Speed**, new room pictures a second, WebGL2, Editor + Output window: closed 29, opening 29, open 27 to 30, open and listening 26 to 29. With the simulator open too: 22 to 27. Lowest free memory seen: about 490 MB.
- WebGPU: scene, opening and closing seen working, 22 to 24 a second with all three windows open.
- Microphone chain run with Chrome's fake (beeping) microphone.
- First use took anywhere from 2 to 17 seconds on a busy laptop while the 3D code loads; the panel says so.

## Not checked

- A real projector on a real box, a phone, and a real microphone with real music.
