# ADR-0005: The breast shape is our own, not the source data's cup targets

Date: 2026-12-22. Status: replaced by ADR-0007.

## Context

The source data's cup targets stop around UK F, stand only a little off the chest
and, stretched further, pass through themselves.

## Decision

Sizes are built on the source data's smallest cup (a flat chest) plus a breast
form written in `src/model/breast.ts`. The ribcage still comes from the source
data. The viewer and outlines smooth the mesh by one round of subdivision;
measurements use the original vertices.

## Consequences

- Every cup from AA to J comes from one rule, and can be given shape controls.
- Realism is our responsibility. Nothing has been compared with scans or fittings.
- The source data's firmness and age changes no longer shape the breast. Controls
  for those have to be built into the form.
- Sister sizes (30DD, 32D, 34C) do not hold equal volume. Matching the tape
  measurements and matching volume conflict in this model, and tape won.
