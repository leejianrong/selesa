# Selesa

Tool that shows breast size and shape on a 3D body, for women exploring their own
shape. The 3D tool runs in the browser; `server/` adds optional accounts
(ADR-0008). Apparel and selling come after the MVP. Open work is on the
Pandan board SEL (board 57, `pandan list --board 57`); `docs/TASKS.md` points there,
and plan and slices are beside it. Add new work as a card, not to a doc. Trust the
code over the docs, and fix the docs.

## Rules that are not visible in the code

Safety and privacy

- Adults only: never export or add child, teen or baby shape data (ADR-0003).
- No genitals. Clothed by default; unclothed only behind the 18+ step. A garment
  that replaces the painted top must always cover the nipples (tests/bra.test.ts),
  and sheer or lace parts must never show skin under cups or crotch.
- Render only the clothed body when you need to look at it.
- Never commit photos of real people: the repo is public.
- Do not publish or deploy without the owner's explicit yes: nothing goes public
  until the whole MVP is done.
- Every API route checks the owner of what it touches. Add a test that another
  account gets refused. Uploads stay private until there is moderation.

Looks

- The owner wants round, soft, teardrop or pear shapes, nothing pointed or
  angular. Sag stops at 0.7.
- A new garment is drawn flat from simple shapes and approved by the owner before
  it goes on a body. No jagged edges; strings run straight.
- Judge by rendering (`make sag`, `make sheet`, `make bra`), close up and from
  front, three-quarter and side, at small, large and sagging. Tests have passed
  on results that looked clearly wrong.
- When you show work, say plainly what changed and what still looks wrong.
- Read `docs/LESSONS.md` before touching garments.

Code

- "Reached" in `docs/size-reach.md` means the numbers match, not that the shape is
  sound. Check `make shapes` after touching shapes or the solver.
- After touching `drape.ts`, `softbody.ts` or a style, run
  `node scripts/check_bra.ts <style>` (594 bodies, about 15 minutes a style).
- Vertex order in `public/model` must not change between releases: garments and
  rigging will depend on it.
- `public/model` is generated. Change `scripts/export_assets.py`, not the output.
- Every new asset needs a row in `ASSETS.md`. No SMPL/SMPL-X (non-commercial).
- Run server tests on Postgres too after changing queries (CI does).
- The app runs on k3s (ADR-0009): keep `Dockerfile` and `deploy/k8s` in step with
  new settings, files or services. No cluster test runs.

## Working here

- `make check` before pushing (`make hooks` does it for you); `make e2e` for
  browser changes.
- `tests/fixtures/parity.json` comes from `scripts/make_parity_fixtures.py`, which
  needs Anny installed from the commit pinned in the export script. It only covers
  nipple flattening, not enlarging.
- Work on a branch per slice. Open the pull request and merge it when CI is green
  without asking (owner, 2026-12-23).
