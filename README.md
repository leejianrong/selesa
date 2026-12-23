# Selesa

A web tool for seeing breast size and shape on a 3D female body. Type a bra size
or two measurements and the model changes to match.

**Status: early.** The size range test (V1) and the body tool (V2) are built. It
is not deployed, has not been tried on a real phone, and the realism of the
shapes has not been reviewed.

![The app showing a 34DD body in a sports top and shorts](docs/img/app.png)

```mermaid
flowchart LR
  size["32A, or underbust + bust"] --> solver --> blend["blend CC0 body shapes"] --> view["3D view"]
  blend -- "underbust and volume" --> solver
```

## Quick start

Needs Node 22.18 or later.

```bash
make setup
make dev     # open the printed address
```

Run `make` to list the other targets.

## What works

- UK and US bra sizes, bands 28 to 48. All 154 sizes match their underbust
  and target volume ([size reach](docs/size-reach.md)).
- Side profiles and volume for each cup ([outlines](docs/outlines.svg),
  [shape checks](docs/shape-checks.md)). Sister sizes hold equal volume, so the model's
  tape bust can differ from the bra-size figure.
- Sliders for breast shape (firmness, spacing, position, projection, upper
  fullness) and body (build, height, age), six skin tones, cm or inches, and a
  phone layout.
- Adult bodies only, clothed by default.
- `review.html`, where a person marks each size good or wrong.

Sizes are an illustration, not fitting or medical advice.

## Docs

[Tasks](docs/TASKS.md), [plan](docs/PLAN.md), [slices](docs/SLICES.md), [decisions](docs/adr/),
[question register](docs/QUESTIONS.md), [asset licences](ASSETS.md).

## Licence

All rights reserved ([LICENSE](LICENSE)). Third-party parts keep their own
licences ([ASSETS.md](ASSETS.md)).
