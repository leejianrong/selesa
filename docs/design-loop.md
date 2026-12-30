# Design loop (SEL-53)

How a new garment gets from a real reference to a flat the owner can approve. Nothing
here puts a garment on a body: that comes after approval.

1. **Look.** Search the web for real bikini and lingerie references, and sewing guides for how they are
   cut. Look only. Keep notes in `~/selesa-references/garments/notes.md`, outside the repo: the source URL, the
   date, and what it says in words (cut, trims, elastic and binding widths, colours). No images, no
   retailer photos, no photos of people, nothing copied. Prefer pattern guides: they give measurements.
2. **Draft.** Add an entry to `DRAFTS` in `src/model/drafts.ts`: flat pieces from a few corners and bows (as
   `patterns.ts`), straight strings, a `construction` list (fabric, elastic, binding widths) and which
   notes it came from. Round and soft: nothing pointed, no jagged edge. Bottoms need a real gusset
   (4.4 cm bikini, 7 cm briefs, see LESSONS). A sheer part never sits under a cup or crotch.
3. **Check.** `npm test` runs `draftProblems`: no pointed corner (under 35 degrees), no tiny edge,
   strings straight, notes present. It does not judge looks.
4. **Draw.** `node scripts/draw_drafts.ts` writes `docs/img/drafts-flat.png`: front and back, 5 cm rule,
   construction notes, two colourways.
5. **Owner approves the flat.** Show the picture; say plainly what looks wrong. Pandan card stays
   `in_progress` with `pandan needs-human`.
6. **Promote.** Once approved, move the entry to `patterns.ts` or `lingerie.ts`, fit it (`drape.ts`, `fit-*.ts`), add
   a gallery entry and an `ASSETS.md` row, run `make sheet`, `make bra`, `make gallery`, and
   `node scripts/check_bra.ts <style>` if a style changed.

Limit found while setting this up: a piece of four or five corners with bows gives boxy cups or lumpy ones.
Rounder cups probably need a corner-rounding option or a spline in `outline`; try that when
the first batch of flats needs it (SEL-54).
