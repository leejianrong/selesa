# Rendering spike (R2)

Question: for the runway show (R3), do we draw in the browser, or render video offline?
Both were made from the same 32-frame walk loop (34C, triangle bikini, clothed, soft
studio look, 1280 x 720, 30 fps), by `node scripts/walk_spike.ts` and
`blender -b -P scripts/walk_blender.py`. Measured 2026-12-29 on the owner's desktop (Intel
i7-10700, 16 threads, Intel UHD 630, no discrete GPU), Blender 5.3.1, Chromium on the graphics
card (Vulkan; see LESSONS). Samples: `~/selesa-r2/` (outside the repo).

| | Time | File (6 s clip) | What it looks like |
|---|---|---|---|
| Browser, live (canvas recorded as it plays) | 59 fps, 6 s of real time | 2.0 MB webm (8 Mbit/s cap), 0.4 MB as mp4 | The app's own look: flat colour skin, hard-edged fabric, no shadow |
| Browser, frame by frame (PNG each) | 74 ms a frame, 2.4 s for the loop | 0.37 MB mp4 | Same as live, but with no dropped frames |
| Offline, Blender EEVEE | 7.2 s a frame, 3.8 min for the loop | 0.59 MB mp4 | Soft shadows on the floor, skin with a sheen, a little blurred |
| Offline, Blender Cycles (64 samples, denoised) | 10.2 s a frame, 5.4 min for the loop | 0.46 MB mp4 | Light skin shading (subsurface), contact shadow, cleanest |

Loop work (the same for both): working out the walk takes about 10 s once per body and
size, and taking the frames out of the page for Blender took 5 s.

Notes

- The 6 s clips are the 32-frame loop repeated, so the offline cost shown is for 32 unique
  frames. A runway with a moving camera or bodies crossing the stage needs every frame
  rendered once. Estimates for 30 s (900 frames), not measured: browser about 1 to 2 min;
  EEVEE about 4 h at 1080p with one body, more with several; Cycles 8 to 15 h or more.
- File sizes are small because the picture is mostly flat background. A busier scene
  (audience, lights, several bodies) will be larger.
- Offline looks better on skin, but only a little: the body is the same mesh with flat
  colour, so the gain is shading and shadow, not realism of the skin itself. Blender's skin
  here is lighter than the app's tone because its lights are not matched exactly.
- Rule check: Blender gets the painted-garment mask, so no skin shows where the app paints
  the garment colour (any vertex with cover above 0). Frames are clothed only.
- The browser route also gives the owner an interactive show (pick designs, sizes, camera)
  that offline cannot; offline gives a fixed video that can carry film-style effects.
- Not tried: a recording by a real screen-capture tool, WebCodecs, a discrete or cloud GPU
  (paid compute needs the owner's yes), and path tracing in the browser.

## Recommendation

Build R3 in the browser. It is about 100 times faster here, it stays interactive, and the
look is the one the owner has already approved. If a polished video is wanted later,
export the same frames to Blender (the exporter is built) and render it overnight or on
a rented GPU, with the owner's yes first.
