# Bounce spike (M2)

Question: can the soft-body solve keep up frame by frame? `node
scripts/bounce_spike.ts` runs a jump on the spot, without a bra and in the soft
bra, and times it. Answer on 2026-12-26: **not at 30 fps and acceptable
quality**, and the owner chose to compute the
motion once and play it back.

The table below was measured on one core of a cloud server (Intel Xeon, 2.1 GHz).
The same run on the owner's desktop is in the next section. **The phone figure is
still missing** (put off with the real-phone check).

| Steps a frame | Solve, per frame | With drawing (about 12 ms) | What it looks like |
|---|---|---|---|
| 20 (matches the still shapes) | 46 to 51 ms | about 17 fps | Holds, but the breast crosses itself at 38G and up |
| 10 | 23 to 26 ms | about 28 fps | Softer than the still shape; crosses itself from 34DD |
| 6 | 14 to 16 ms | about 38 fps | Much too soft; crosses itself on every size |

- Nearly all the time is the solve's own arithmetic over about 6,000
  tetrahedra; there is no cheap saving in the code around it.
- Drawing was timed in a browser without a graphics card, so it is rough.
- The motion is not tuned. Without a bra, 38G stretches into long shapes on
  landing and 48J moves about 18 cm.

## This computer (2026-12-27)

Intel Core i7-10700 (one core) and Intel UHD 630 graphics, Chromium driving the
built app with the graphics card on.

Solve, per frame, `node scripts/bounce_spike.ts`:

| Steps a frame | Solve, per frame | What it looks like |
|---|---|---|
| 20 | 35 to 38 ms (about 27 fps before drawing) | Clean at 34C and 34DD; crosses itself at 38G, and in the bra at 48J |
| 10 | 18 to 19 ms | Crosses itself from 34DD |
| 6 | 11 ms | Crosses itself on every size |

So the answer stands: even here, a live solve at the quality that holds would not
leave room for drawing at 30 fps. Playback is what runs.

Playback of the built loops, 6 seconds each, frames the page managed (the display
is capped at 60):

| | Frames a second | Slowest frame |
|---|---|---|
| Still | 60 | 17 ms |
| Jump, bare and in the soft bra | 60 | 17 ms |
| Walk, bare and in the soft bra | 60 | 17 to 33 ms (one dropped frame in one run) |

The same page drawn in software (no graphics card, SwiftShader) managed about 22
a second for every movement, so playback needs the card. Each loop is played at 30
a second, so 60 on screen leaves room to spare on this card.

## As built, jump revised (2026-12-27)

The jump is 24 frames (0.8 s): 0.32 s in the air and 0.48 s landing and pushing
off. The hips sink 19 cm into a crouch with the feet planted and the knees bent,
the trunk leans, the arms swing back and then up (`leap` in `pose.ts`); in the air
the feet tuck up, toes down. Garments are posed with the legs as for the walk.
Landing adds a short jolt (16 m/s² dying away in 0.05 s) to what the breast
feels. A stronger one (20 or more) folded a 38G through itself.

How firmly a garment holds is `hold` in `styles.ts` (0 to 1). Moving stiffness runs
from the bare figure (2.5 times resting) to the bra's (8 times) by `hold`, and
below 0.2 (the triangle) the cups let go altogether, so the breast moves in its
fabric. Nipple travel over the loop, 34DD: bare 4 to 5 cm, triangle 3 to 4 cm, soft
cup about 1 cm, sports 0.6 cm. By eye only.

## Lean and bra grip (2026-12-28)

The chest's lean in the crouch (`LEAN`, 20 degrees) now tilts gravity in the
solve (`lean` in `stepper`), so the breast is pulled forward as well as down.
It is exaggerated 2.5 times (`HANG`), because the tissue hangs little: even
bent over 90 degrees, a 34DD nipple moves only about 1.7 cm (0.9 forward) in a
static solve. A visible hang needs softer tissue, which is a calibration against
real data, not a code change.

A bra no longer grips the same at every size. Moving, its tissue is 4 times
stiffer than resting (was 8), and while moving the cups stand 1.2 cm further
off (`GIVE`), and up to 3 cm more the less the garment holds, as a band and
straps stretch. Nipple travel (vertical span over the loop):

| | bare | triangle | soft cup | sports |
|---|---|---|---|---|
| 34DD, before | 3.1 | 2.8 | 1.1 | 0.7 |
| 34DD, now | 3.1 | 2.8 | 2.5 | 1.4 |
| 38G, before | 7.0 | 6.5 | 2.5 | 1.7 |
| 38G, now | 6.6 | 6.3 | 3.9 | 2.6 |

A sports bra now cuts a 38G's travel by about 60% against bare, which is in
the range reported for real bras (nothing here was measured on people).

## As built

`src/model/bounce.ts`, worked out in a worker (about 4 to 5 s on the server
above), one loop of 19 frames at 30 fps.

- Moving tissue is stiffer than resting tissue (2.5 times bare, 8 times in a bra)
  and loses speed to friction. At the resting stiffness, large breasts drew out
  long on landing and folded through themselves. The figures are by eye.
- A garment's own fabric and strings ride on the skin beside them.
- Each frame's mesh is built once, then swapped in: rebuilding the strings cost
  40 ms a frame.
- Playback on a phone's graphics is not measured. Open the app with `?speed` on the phone for fps and loop time.
