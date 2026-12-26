# Bounce spike (M2)

Question: can the soft-body solve keep up frame by frame? `node
scripts/bounce_spike.ts` runs a jump on the spot, without a bra and in the soft
bra, and times it. Answer on 2026-12-26: **not at 30 fps and acceptable
quality**, and the owner chose to compute the
motion once and play it back.

Measured on one core of a cloud server (Intel Xeon, 2.1 GHz), not a laptop or a
phone; both of those figures are still missing.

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

## As built

`src/model/bounce.ts`, worked out in a worker (about 4 to 5 s on the server
above), one loop of 19 frames at 30 fps.

- Moving tissue is stiffer than resting tissue (2.5 times bare, 8 times in a bra)
  and loses speed to friction. At the resting stiffness, large breasts drew out
  long on landing and folded through themselves. The figures are by eye.
- A garment's own fabric and strings ride on the skin beside them.
- Each frame's mesh is built once, then swapped in: rebuilding the strings cost
  40 ms a frame.
- Playback frame rate on real graphics hardware is not measured.
