# ADR-0010: Designers print on set bra shapes

Date: 2026-12-23. Status: accepted.

## Context

Designers need to see their work on any body. Fitting arbitrary patterns or 3D
garments to a body that changes size needs cloth simulation and authoring tools.

## Decision

We build the garment shapes, defined on the body mesh so they follow every size.
Designers supply artwork and colours. One everyday bra comes first.

## Alternatives considered

| Option | Why not |
|--------|---------|
| Set shapes with cut controls | Likely next; not needed to prove the idea |
| Designers' own patterns or 3D files | Months of work and a high risk of poor results |

## Consequences

Mesh vertex order must stay fixed (already a rule). Designers cannot change the
cut yet.
