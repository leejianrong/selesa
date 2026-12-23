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
| Base width against projection | The projection slider | A separate base width control |
| Tissue mix | The firmness slider only moves sag | Softness that changes the contour |
| Named shapes | None | Presets: round, teardrop, bell, conical, slender, shallow, east-west, wide-set, close-set, relaxed |
| Asymmetry and sag | None | Slice V3 |
