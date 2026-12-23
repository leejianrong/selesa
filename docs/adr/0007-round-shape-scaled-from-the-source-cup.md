# ADR-0007: The breast is the source data's full cup, scaled and reshaped

Date: 2026-12-23. Status: accepted. Replaces ADR-0005.

## Context

Our own breast form (ADR-0005) reached every size but looked pointed and
angular, more so with sag. The owner judged the source data's cup shape, round
and soft, far better. That shape alone stops short of large cups.

## Decision

The breast is what the source data's largest cup adds to a flattened chest,
multiplied by a size factor that the solver chooses (above 1 for large cups).
Sag, gravity and the shape controls move that surface. The nipple and areola are
replaced by a smooth dome, to be added back as a detail of their own.

## Consequences

- Small and medium sizes keep the source data's shape; larger ones are our
  extrapolation of it.
- The source data's age and firmness changes to the cup carry through again.
- The skin doubles back in the fold of mid-sized breasts, where triangles crossed.
  One light smoothing pass there removes it, moving no point more than 6 mm.
- Gravity and sag are rules tuned by eye, not a soft-tissue simulation.
