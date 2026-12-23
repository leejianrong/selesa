# ADR-0003: Adult bodies only, mannequin presentation

- Status: Accepted
- Date: 2026-12-22
- Deciders: leejianrong

## Context

The tool shows nude bodies to the public. The source data also contains newborn,
baby and child shapes, and blends age continuously.

## Decision

The export includes only the `young` (25) and `old` adult female data; child data
is never shipped. Age cannot go below 25. No genitals: the groin is smooth.
The body is clothed by default (a sports top and shorts painted on the skin).
Removing the clothing takes an 18+ confirmation on each visit. Nipples stay
flattened; detail, when added, sits behind the same confirmation. A shared link
never turns either on for the recipient. (Clothed default added 2026-12-22.)

## Alternatives considered

| Option | Why not |
|--------|---------|
| Hide child ages in the UI only | The data would still ship and be reachable |
| Full anatomical detail by default | Limits hosting, sharing and marketing |
| No nipples at all | Users and later garment design may need them |

## Consequences

Shapes typical of ages 18 to 24 are reached through sliders, not age. The 18+
confirmation is self-declared and verifies nothing.
