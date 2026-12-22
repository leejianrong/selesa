# ADR-0006: A size sets the breast's volume; the bust is measured

Date: 2026-12-22. Status: accepted. Replaces the bust target in ADR-0004.

## Context

Fitting the breast to the bust girth gave sister sizes (30DD, 32D, 34C, 36B)
volumes up to 4 times apart, and large cups much bigger than published figures.

## Decision

The ribcage still matches the underbust. The breast is sized to hold `volumeFor`
(`src/model/sizes.ts`), which gives sister sizes the same figure.

## Consequences

- Sister sizes hold equal volume, which designing cups depends on.
- The model's tape bust differs from the bra-size figure, by up to about 11 cm
  ([size reach](../size-reach.md)). The app shows the measured one.
- The volume curve is our own estimate within published ranges. Real fitting or
  scan data should replace it.
