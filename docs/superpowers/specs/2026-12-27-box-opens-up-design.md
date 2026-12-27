# The box opens up: design

**Status:** built and merged (PR #2, 2026-12-27). See `2026-12-27-box-opens-up-as-built.md` for what was built and what differs. Approved by Lyndz the same day, including the speed-test change (canvas handed straight to the renderers).

Who decided what: **[Lyndz]** = Lyndz said it. **[Call]** = Claude's choice, open to change.

## Intent

Projected onto a real box, the sides seem to disappear and people look *inside* it.

- The goal is that people go "whoa" and "that's amazing". **[Lyndz]**
- Idea 1 of three was picked: "the box opens up". **[Lyndz]**
- What is inside was left open: "go as wild as you like". **[Lyndz]** The scene below is a **[Call]**.

Today's visuals are flat patterns that do not know they are on a box. This adds a picture that does.

## The scene: "The Little Universe" [Call]

The box is bigger on the inside.

**Closed.** A dark box. Its edges glow softly and light breathes through hairline cracks, like something is in there.

**Opening (about 8 seconds, one button).**

1. Light races along the edges.
2. Each side splits into tiles, which tumble inwards and fall away.
3. Deep space appears behind them, far deeper than the box.
4. The core lights up, then the dragon arrives.

**Open (runs as long as you like).**

- A glowing **crystal core** floats in the middle and beats with the bass.
- Small **floating islands** with neon crystals drift around it.
- A long **red Welsh dragon made of light** swims round the core. It leaves one side of the box and carries on round the corner in the next, which is what sells the trick. Now and then its head comes *out* of the box towards you.
- **Stars** go back a long way and sparkle with the treble. Hidden among them is a paw print constellation.
- Fine glowing lines mark the box's far edges, so the eye can judge depth.

**Closing (about 2 seconds).** The tiles fly back and the box goes dark.

With no sound on, everything still moves by itself. Colours are cyan, violet, pink and dragon red on black. Black matters: a projector cannot project black, so dark areas show the bare box.

## Goals

1. Things inside line up across the box's corners when seen from the chosen spot.
2. It can be enjoyed in the simulator with no projector.
3. From the simulator: Solve, tick "Put the room in the box", Send to app, Open. No typing of numbers beyond what the simulator already asks.
4. It also works on a hand-mapped or phone-calibrated box, after choosing which side each face is.
5. At least 30 frames a second on Lyndz's 8 GB laptop with the Editor and Output window open and three faces showing.
6. Everything that exists today behaves as before, and old setups still load.

## Not in this project

- Idea 2 (the box comes alive) and idea 3 (the full show). They come next and reuse this.
- Loading your own 3D models, or choosing between scenes.
- Following a person's head as they move.
- Triangle and circle faces, and objects that are not boxes.

## This would be a failure if

- The corners do not join up, even if each side looks lovely.
- Setting it up needs maths or a long form.
- It makes the laptop crawl.
- It flashes. **No full-picture flashing at all, and no strobing**, for photosensitive people.

## Honest limits

- The trick is exact from **one spot**. Step away and it bends. It suits a small crowd or a camera.
- Close up, two eyes can tell the surface is flat. It should look strongest from a few steps back or on video.
- The real result depends on the box measurements, the pins and a dark room. A plain matt white box should work best.

## Approaches considered

| | What it is | Trade-off |
|---|---|---|
| **A. One real 3D room (chosen)** | Every face is a window into the same 3D world, drawn with three.js | Needs the box size and viewing spot. Heaviest to draw |
| B. Same room in pure shader maths | One shader works out what each point of the box sees | Probably lighter, but mostly simple shapes, and hard to grow into ideas 2 and 3 |
| C. A separate room per face | No measuring | Corners do not join, so the illusion breaks |

Claude recommended A and said it would go ahead with it unless told otherwise. Lyndz replied "you go". A joins up at the corners, uses a library the project already has, and leads to ideas 2 and 3.

## How it works

### Windows into one world

For each face we know the four corners of that side of the box in 3D. With the viewer's eye position, the standard "off-axis window" camera draws exactly what that eye would see through that side. The existing pin warp then puts the picture on the real face. The projector's position is not needed for this step, only the box, the eye, and which side each face is.

All windows show everything along the line of sight, so an object in front of the glass also lines up across corners. The dragon's head must stay inside the box's outline as seen from the eye, or it would be cut off.

### One picture, up to four windows

One hidden canvas holds a 2 x 2 grid of windows, one per room face. **The renderers take this canvas directly.** The speed test (2026-12-27, two copies, busy laptop) got 14 new pictures a second through `createStreamVideo` and 29 to 30 straight across, so the renderers learn to accept a canvas as well as a video. Today's looks, pattern and video are unchanged. A viewer sees at most three sides of a box at once; the fourth slot is spare. **At most four room faces.**

- Slots have a small gutter so neighbouring windows do not bleed into each other.
- A face whose side points away from the viewer draws black, and the panel says why.
- Canvas starts at 768 x 768 everywhere (1280 x 1280 measured 25 to 26 fps). Go sharper only if the finished scene still holds 30.

### Changes to the data

- `FaceSource` gains `'room'`. A room face carries `room: { side, turn }`.
  - `side`: front, back, left, right or top.
  - `turn`: 0 to 3 quarter turns. **This is needed:** the simulator orders pins by where they land on screen, so on the top of a turned box the "top-left" pin is not always the same box corner. The simulator works the turn out itself.
- Two faces cannot claim the same side. Repairs happen in `normalizeSources`, like every other rule. A broken or duplicate room face becomes a Video face.
- Room faces are quads. Choosing Room on another shape makes it a quad. Choosing another shape on a room face switches it to Video.
- Box size and viewing spot are one shared `RoomSettings`, remembered in the browser and saved as an **optional** part of a setup. Older files load without it. Files using the room will not load in older versions of the app.
- A room face keeps its own video slice untouched. The slot used for drawing is swapped in only when the face list goes to the renderer, and only while the face is really showing the room. When the Test pattern button is on, the normal slice is used.
- That swap is one shared function, used by the Editor, the Output window and the simulator.

### Keeping windows in step

A new `room` channel message carries the settings and the open/closed state with the time it changed. Motion is worked out from the clock, not by adding up frames, so all windows agree and a late joiner lands in the right place. It is validated like every other message. Sound uses the existing `audio` message.

The box always starts closed after a reload.

### Simulator

- **Send to app** also sends the box size, which side each face is, its turn, and a viewing spot that starts at the projector's position. After sending, the faces are set to Room only if **"Put the room in the box"** is ticked. It is off by default, so today's behaviour does not change.
- **Stand here** moves the 3D camera to the viewing spot. This is how you see the trick without a projector.

### Controls

`Room` joins the Source row. Choosing it shows a small panel:

```
 [ OPEN THE BOX ]            big button, also the O key
 This face is:  Front  Left  Right  Top  Back     Turn
 Box:           W 40   H 40   D 40  cm
 You stand:     200 cm away   0° to the side   eyes at 160 cm
 [ Check corners ]           shows side names and joined-up lines
```

- **O** also works in Play mode, so the opening can be triggered with no controls showing. It is ignored while typing.
- **Check corners** draws labelled lines instead of the scene, so a wrong side or turn is obvious.
- Heights are measured from the surface the box stands on, and distance from the box's centre.

### Loading and failure

- three.js is loaded only when a face first uses Room, so normal start-up stays light.
- If the room cannot start, room faces fall back as looks do today: the video, else the test pattern. The panel says so.
- Closed, idle or unused: draw as little as possible, and nothing at all when no face shows the room.
- Losing the graphics context keeps the last frame and rebuilds when it returns.

## Order of work

1. **Speed check first.** A throwaway test on the laptop: three windows, a rough scene, Editor and Output open. If it misses 30 fps, lower the canvas size, then the detail. If it still misses, stop and talk to Lyndz about approach B.
2. Window maths, with tests.
3. Data, saving and channel message.
4. The room source and Check corners view, joined up in the simulator.
5. Panel, O key, Put the room in the box, Stand here.
6. The scene: core, stars, islands, dragon.
7. Opening and closing.
8. Sound, then tuning, README and an as-built note.

Lyndz can look at it in the simulator after steps 4, 6 and 7.

## How we will know it works

- **Maths tests:** a 3D point seen through two neighbouring windows lands on the same place on their shared edge, for turned boxes, off-centre viewers and all four turns.
- **Turn test:** for many box and projector positions, the simulator's side and turn put each pin on the right box corner.
- **Scene tests:** the same time always gives the same picture state; the dragon stays inside the box outline.
- **Safety test:** overall brightness never jumps suddenly during opening, closing or loud music.
- **Old data:** existing setup files and saved layouts load exactly as before.
- **Picture check** in a headless browser: the simulator seen from the viewing spot matches a direct 3D view of the same scene, within a small tolerance.
- **Speed:** measured frame rate and memory on the laptop, written down.
- **Only Lyndz can do:** a real projector on a real box, and how "whoa" it is.

## Left to the builder

Exact shapes, star counts, colours within the palette, dragon path, tile pattern, easing, wording and file layout.
