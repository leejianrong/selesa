# Selesa

A web tool for seeing breast size and shape on a 3D female body. Type a bra size
or two measurements and the model changes to match.

**Status: early.** Only the size range test (slice V1) is built. It is not
deployed, and whether the extreme sizes look right has not been reviewed.

```mermaid
flowchart LR
  size["32A, or underbust + bust"] --> solver --> blend["blend CC0 body shapes"] --> view["3D view"]
  blend -- "measured girths" --> solver
```

## Quick start

Needs Node 22.18 or later.

```bash
make setup
make dev     # open the printed address
```

Run `make` to list the other targets.

## What works

- UK sizes 24 to 42, AA to J, all measured within 2 cm
  ([size reach](docs/size-reach.md)). Half of them need controls pushed past the
  source data.
- Adult bodies only, as a matte mannequin with nipples flattened.

Sizes are an illustration, not fitting or medical advice.

## Docs

[Plan](docs/PLAN.md), [slices](docs/SLICES.md), [decisions](docs/adr/),
[question register](docs/QUESTIONS.md), [asset licences](ASSETS.md).

## Licence

No licence has been chosen yet, so all rights are reserved for this project's own
code. Third-party parts keep their licences ([ASSETS.md](ASSETS.md)).
