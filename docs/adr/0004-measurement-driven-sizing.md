# ADR-0004: Drive size from measurements, solved against the mesh

- Status: Accepted
- Date: 2026-12-22
- Deciders: leejianrong

## Context

Users know their underbust, bust and bra size, not slider values.

## Decision

Accept underbust and bust girth, or a UK size converted to them. Solve for the
target weights by measuring the resulting mesh, and show the measured values.
Shape sliders re-run the solver so size holds while shape changes.

## Alternatives considered

| Option | Why not |
|--------|---------|
| Abstract sliders only | Cannot answer "what does my size look like?" |
| Precomputed size-to-weight table | Drifts as build, height and shape change |

## Consequences

Sizes are checkable by test. The solver must fit the 200 ms budget, and some
combinations will be unreachable and need saying so.
