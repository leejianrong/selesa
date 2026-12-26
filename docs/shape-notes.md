# Shape notes for later

From the product owner, 2026-12-23. Input for shape presets and later slices; the
claims have not been checked against a source.

Breast shape does not follow a strict rule by cup size, though some profiles are
more common at smaller or larger volumes, and the same cup letter can look very
different across band sizes.

## Why cup size alone does not predict shape

- **Proportional, not fixed, volume:** a cup letter is the difference between bust
  and band, so a C cup on a small band holds less than a C cup on a large one.
- **Base and chest anatomy:** a wide base spreads tissue across the chest; a
  narrow base projects more for the same volume.
- **Tissue mix:** glandular tissue, connective tissue and fat affect firmness,
  softness and how the contour changes with weight or hormones.

## Common patterns

- **Smaller volumes:** conical, slender and athletic or shallow profiles are noted
  more often, especially on smaller frames.
- **Larger volumes:** bell-shaped, relaxed or elongated contours are more common,
  especially as gravity, age or skin elasticity pull volume down.
- **At any size:** round, teardrop, east-west, wide-set, close-set and asymmetrical
  shapes. A mild left and right difference is common.

## What this means for the model

| Note | Today | Still to do |
|---|---|---|
| Volume depends on band | `volumeFor` (ADR-0006) | Check the curve against real data |
| Base width against projection | Base width and projection sliders | |
| Tissue mix | The firmness slider only moves sag | Softness that changes the contour |
| Named shapes | Presets: round, teardrop, bell, shallow, narrow (slender), wide set, close set, relaxed | East-west; conical is left out as too pointed |
| Asymmetry and sag | Sag, right cup size and right sag | |

## Observations from before and after surgery photos

From adult breast reduction photos the owner shared on 2026-12-23. The photos are
of real patients and are deliberately not in this repo. These are visual
impressions, with no scale, from very few people.

"Model then" describes the model on the day of the photos, before V3.

| Observed | Model then | To do |
|---|---|---|
| The upper slope runs long and nearly straight from the collarbone to the nipple | Similar | Keep |
| The lower half is full and hangs over its own fold, hiding the skin beneath | A shelf that runs straight back to the chest | A fold with the breast overlapping it |
| The nipple sits on the front of the lower half, above the lowest point, and turns down and outward with sag | At the tip, facing forward | Move and turn it with sag |
| A clear gap between the breasts, widening downward | They merge into one surface | Keep each breast's inner edge separate |
| With heavy sag the top goes flat and narrow and the volume collects low, long and pear-shaped | Not possible | Sag as its own control, slice V3 |
| Left and right differ slightly | Identical | Slice V3 |
| Reduction lifts and rounds as well as removing volume | Volume only | Do not treat an "after" photo as the natural shape of its size |

Since then: sag and left/right controls, and the source data's round shape
(ADR-0007), which overhangs the fold and keeps the breasts apart. Still missing:
nipple direction.

## Proportion (owner, 2026-12-23, to keep in mind)

In real life smaller cups usually come with smaller torsos, and large cups (DD
and up) with bigger torsos and often more fat. The app does not tie these today:
band, cup and build are set separately. When shapes or limits are next changed,
this is a reason to let constraints give a little (for example, build following
size) so that bodies look natural.

Done 2026-12-25 (B1): build follows the cup until the person sets it (`buildFor`
in `sizes.ts`). The ribcage search, holding the underbust, takes back about half
of the added fat, so the effect is moderate at the waist and clearer at the hips
and thighs.

## Frame (B2)

- A wider or deeper ribcage keeps the build the underbust has with a neutral one.
  Without that the ribcage search paid for it by slimming the hips.
- The source data has shoulder width but no slope. `src/model/frame.ts` lowers the
  shoulders with one smooth function of position. Ramping the drop over only the
  shoulder left a knob at its tip; spreading it into the upper arm did not.

## Nipple detail (N1)

- A dome and a tint laid on the smooth breast (`src/model/nipple.ts`, the viewer).
  The mesh and measurements do not change, and clothing hides both.
- The owner alone judges the look. The options (N2) are not saved: not in links or saved bodies. The dome is held
  to at most 1.1 times as tall as it is half wide, so that it stays round.
