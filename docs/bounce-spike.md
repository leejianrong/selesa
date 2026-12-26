# Bounce spike (M2)

Question: can the soft-body solve keep up frame by frame? `node
scripts/bounce_spike.ts` runs a jump on the spot, without a bra and in the soft
bra, and times it. Answer on 2026-12-26: **not at 30 fps and acceptable
quality**, so the slice waits on the owner.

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

## Choices

1. **Compute once, then play back** (the fallback in the plan): a few seconds of
   work after each change, then smooth at any frame rate. Keeps the 20-step
   quality.
2. **Make the solve faster**: WebAssembly with SIMD, or a coarser mesh for
   motion only. Neither is measured; live would still be doubtful on a phone.
3. **Run it on the graphics card**: the most speed and by far the most work.
