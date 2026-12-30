# Design loop (SEL-53)

How a new garment gets from a real reference to a flat the owner approves. The aim is to
reproduce the references as closely as we can. The loop adds no design rules of its own: no
size limits, no gusset widths, no shape tests.

1. **Look.** Find real bikini and lingerie references online. Save them in
   `~/selesa-references/garments/`, outside the repo: the page or screenshot for our own viewing, and
   notes with the source URL, the date and what the garment is (cut, trims, strings, colours,
   fabric). Nothing from that folder is ever committed.
2. **Draw it as the reference is.** Add an entry to `DRAFTS` in `src/model/drafts.ts` that matches the
   reference's outline and details as closely as the flat pieces allow. Don't change it to suit
   the body or a rule of thumb. The `construction` notes say what the reference seems to be made
   of. Anything the drawing can't do yet (gathers, braid, beads, rings, picot, scallops) is
   written down as a gap, and is a reason to extend the drawing, not to drop the detail.
3. **Draw it.** `node scripts/draw_drafts.ts` writes `docs/img/drafts-flat.png` (flats only). `--compare` puts each
   reference picture beside its flat and writes `~/selesa-references/garments/compare.png`, outside the repo;
   `--only=<id>` draws one design. The owner's own screenshots are in `~/selesa-references/screenshots/`
   (`garments/index.html` shows them); `garments/notes.md` describes each in words.
4. **Judge it off the body first.** Compare the flat to the reference, close up, before any fitting.
   Say plainly what differs. If it doesn't look like the reference, fix the drawing. Do not blame
   or touch the body model at this stage.
5. **Owner approves the flat.** Card stays `in_progress` with `pandan needs-human`.
6. **Fit.** Only an approved flat goes on a body. If it looks worse on the body than flat, that is
   a fitting problem (`drape.ts`, `fit-*.ts`, or the body mesh itself) and gets its own card. It
   is not a reason to bend the design. Then add a gallery entry and an `ASSETS.md` row, and
   run `make sheet`, `make bra`, `make gallery`.

## Kept rules

These come from `AGENTS.md`, not from the loop:

- Reference images and retailer photos are look-only and never committed. Never commit photos of real people.
- Never render the unclothed body. Adults only, no genitals.
- A garment that replaces the painted top must cover the nipples. Sheer or lace parts must not
  show skin under cups or crotch.
- Every new asset gets a licence row in `ASSETS.md`. No SMPL or SMPL-X.
- The owner approves each flat before it goes on a body.

`draftProblems` checks only that a draft's data is well-formed and that it has a reference and notes.
It has no opinion on shape.
