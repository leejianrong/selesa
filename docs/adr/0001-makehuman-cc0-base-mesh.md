# ADR-0001: Build on MakeHuman CC0 body data

- Status: Accepted
- Date: 2026-12-22
- Deciders: leejianrong

## Context

We need a commercially usable female body whose breast size and shape can vary
continuously, ideally by real measurements.

## Decision

Use the MakeHuman/MPFB2 base mesh and targets (CC0), taking Anny's copy and its
blending logic (Apache 2.0) as the reference. Add what is missing (sag,
asymmetry) as code deformations. Do not use MakeHuman's AGPL source code.

## Alternatives considered

| Option | Why not |
|--------|---------|
| SMPL / SMPL-X | Non-commercial without a paid licence |
| Quaternius base character (used in `multi-pose-estimation-3d`) | CC0, but no morph targets and a stylised superhero build |
| Commission a custom parametric mesh | Cost and time before anything is visible |

## Consequences

Free and commercially safe, with cup, firmness, spacing and circumference
controls already made. The range and realism are limited to what the data holds
plus what we write. Attribution for Anny must be kept.
