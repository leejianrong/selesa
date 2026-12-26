# Selesa

See what a bra size looks like on a body, and try bras and bikinis on it. Type a
size such as 34DD, or two measurements, shape the model, and share it as a link.

**Status: early, and not published yet.** It runs on your own computer. It has not
been tried on a real phone, and the shapes have not been checked against scans or
fittings.

![The app showing a 34DD body in a white triangle bikini with red strings](docs/img/app.png)

```mermaid
flowchart LR
  size["32A, or underbust + bust"] --> solver --> blend["blend CC0 body shapes"] --> view["3D view"]
  blend -- "underbust and volume" --> solver
```

## Quick start

Needs Node 22.18 or later.

```bash
git clone https://github.com/leejianrong/selesa
cd selesa
make setup
make dev     # open the printed address
```

To run it with accounts (saved bodies, and uploads for designers):

```bash
make serve   # http://localhost:3000, data kept in ./data
```

Settings, including Postgres and Google, Microsoft or Apple sign-in, are in
[.env.example](.env.example).

Run `make` to list the other targets.

## Using it

- Pick a band and cup in UK or US sizing, or type underbust and bust in cm or
  inches under **Measurements**.
- **Breast shape** has sag, firmness, spacing, position, projection and upper
  fullness. **Left and right** makes one side differ.
- **Body** has build, height, ribcage width and depth, shoulder width and slope,
  age (25 and over) and skin tone. Build follows the size (slighter under small
  cups, fuller from DD up) until you move it. Drag to turn the model.
- **Unclothed (18+)** asks you to confirm your age each visit. It then offers
  **Nipple detail**, off until you turn it on and never part of a link, with areola
  size and tone and nipple size and projection.
- **Wear a bra, bikini or lingerie** puts on a soft cup, plunge, balconette or
  sports bra, a triangle or bandeau bikini, or a bralette, camisole or bodysuit
  set, and reshapes the breasts to suit. Pick a colour; bikinis and lingerie take
  a second one for strings and edges.
- With accounts, a designer can upload artwork and see it on the kind of garment
  it was made for.
- **Copy link** saves the body and what it wears in the address. A link always opens clothed.
- `review.html` steps through every size so you can mark each good or wrong.

The model is clothed unless you confirm you are 18 or older. Sizes are an
illustration, not fitting or medical advice.

## Accuracy

- All 154 sizes (bands 28 to 48, cups AA to J) match their underbust and a target
  volume ([size reach](docs/size-reach.md)). The volume curve is an estimate.
- Sister sizes hold equal volume, so the model's tape bust can differ from the
  bra-size figure.
- Large cups are an extrapolation of the source data's shape, and many have a
  sharp turn in the fold under the breast ([shape checks](docs/shape-checks.md)).

## Docs

[Tasks](docs/TASKS.md), [plan](docs/PLAN.md), [slices](docs/SLICES.md),
[what we learnt](docs/LESSONS.md), [decisions](docs/adr/),
[question register](docs/QUESTIONS.md), [design](DESIGN.md),
[asset licences](ASSETS.md), [running on k3s](docs/K3S.md),
[static deploy](docs/DEPLOY.md).

## Contributing

Report a problem in the [issue tracker](https://github.com/leejianrong/selesa/issues).
`make check` runs the types and tests, `make e2e` the browser tests, and working
rules are in [AGENTS.md](AGENTS.md).

## Licence

All rights reserved ([LICENSE](LICENSE)). Third-party parts keep their own
licences ([ASSETS.md](ASSETS.md)).
