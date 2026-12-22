# Selesa

Browser-only tool that shows breast size and shape on a 3D body. Plan and slices
are in `docs/`. Trust the code over the docs, and fix the docs.

## Rules that are not visible in the code

- Adults only: never export or add child, teen or baby shape data (ADR-0003).
- No genitals. Clothed by default; unclothed only behind the 18+ step.
- Render only the clothed body when you need to look at it.
- "Reached" in `docs/size-reach.md` means the numbers match, not that the shape is
  sound. Check `make shapes` after touching shapes or the solver.
- Vertex order in `public/model` must not change between releases: garments and
  rigging will depend on it.
- Every new asset needs a row in `ASSETS.md`. No SMPL/SMPL-X (non-commercial).
- `public/model` is generated. Change `scripts/export_assets.py`, not the output.

## Working here

- `make check` before pushing; `make e2e` for browser changes.
- `tests/fixtures/parity.json` comes from `scripts/make_parity_fixtures.py`, which
  needs Anny installed from the commit pinned in the export script. It only covers
  nipple flattening, not enlarging.
- Work on a branch per slice and merge to `main` by pull request.
