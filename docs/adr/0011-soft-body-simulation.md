# ADR-0011: A soft-body simulation in the browser for worn garments

Date: 2026-12-23. Status: accepted; the A1 spike below shows it works.

## Context

The owner wants the bra to lift and shape the breast using real physics.

## Decision

A position-based (XPBD) soft-body solve in a web worker: tetrahedra filling each
breast, gravity, kept volume, the cup as a solid surface and support from band and
straps. It runs when a garment is worn; without one the approved shapes are used
unchanged.

## Alternatives considered

| Option | Why not |
|--------|---------|
| Hand-tuned lift and squash rules | Cheaper and predictable, but not what was asked; the fallback if the spike fails |
| Full finite-element solve | Too slow and too large for a phone browser |
| Simulate on a server | Cost, delay, and guests' bodies would leave their device |

## Consequences

Tissue and fabric values are assumed, not measured, so it shows plausible
behaviour and predicts nothing about a real person or garment. The notes in the
app must say so.

## What the spike showed (2026-12-23)

`src/model/softbody.ts`; look with `make bra`.

- 22 bodies took 0.5 to 1.1 s each on a cloud machine (Node). A phone was not
  tried; expect several times longer.
- Lifted shapes came out round and soft in renders, and none crossed itself.
- Volume stayed within 3% for most. It did not for small cups (up to 5%), the
  Bell and Shallow presets (up to 7%) or 48J (3%).
- The unloaded shape is only approximated, with one pass. It is used for nothing
  but the worn result: without a bra the approved shape is shown as before.
- The two breasts do not collide with each other in the solve. No crossing was
  seen in these bodies.
