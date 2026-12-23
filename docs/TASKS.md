# Tasks

The work agreed at kickoff, and what has come up since. Detail and test plans are
in [SLICES.md](SLICES.md); scope is in [PLAN.md](PLAN.md). Updated 2026-12-23.

## MVP

- [x] **V1 Size range on a real mesh:** export the model, solve sizes, size sheets
      ([PR 1](https://github.com/leejianrong/selesa/pull/1))
- [x] **V2 Usable body tool:** size picker, sliders, phone layout, skin tones
      ([PR 2](https://github.com/leejianrong/selesa/pull/2))
  - [ ] Check speed and 30 fps on a real phone (below)
- [x] **V3 Sag and asymmetry:** sag (up to 0.7), separate right cup and sag
      (`make sag`; PRs 3 to 5)
  - [ ] Owner reviews the sag sheet
- [ ] **V4 Share and nipple detail**
  - [x] Copy a link that rebuilds the same body, always opening clothed
  - [ ] Nipple detail: not built. A safety check stopped the work; the body stays
        smooth. Leave it unless the owner raises it.
- [ ] **V5 Public launch.** Nothing is published before the whole MVP is done.
  - [x] CI fails when an asset has no licence row
  - [x] About, privacy and "illustration only" notes, with the licence texts
  - [x] Deploy workflow, started by hand ([how](DEPLOY.md))
  - [ ] Owner sets up Cloudflare and says to deploy
  - [ ] Check the public address in Chrome and Safari, phone and desktop

## Shape quality, open

- [ ] Owner reviews the sizes and marks what looks wrong (`review.html`)
- [ ] Check wide bands (48) again since ADR-0007
- [x] Rounder, softer shapes from the source data's cup (ADR-0007)
- [ ] A few sizes have triangles crossing, mostly in the fold (`make shapes`)
- [ ] Soft-tissue physics simulation, to check or replace the gravity rule of thumb
- [ ] Check the volume curve against real fitting or scan data (ADR-0006)
- [ ] Shape presets and base width ([shape notes](shape-notes.md))

## Owner's checks

Run these on your own computer, after `git pull` and `make setup`.

- **Sag sheet:** `make sag`, then open `docs/img/sag-sheet.png`. Look for creases,
  points, angles or parts passing through each other.
- **Sizes:** `make dev`, then open `/review.html` at the printed address. Mark each
  size Good or Wrong with a note, then **Copy results** and paste them to Claude.
  `make sheet` gives all sizes in two images instead.
- **Phone speed:** with the phone on the same Wi-Fi, `make phone`, then on the phone
  open the printed `Network` address with `?speed` added. Expect 30 frames per
  second or more while it turns, and "Updated in" under 200 ms after moving a
  slider. Low power mode can cap the frame rate.

## After the MVP

- [ ] Apparel on the model: bras, lingerie, bikinis
- [ ] Design apparel on the platform and sell it
- [ ] Instagram marketing campaign
- [ ] Runway walk with realistic rendering and many skin tones
- [ ] Bounce and soft-tissue motion
- [ ] Areola and nipple options, pregnancy, nursing and post-surgery shapes,
      ribcage, shoulders and posture
