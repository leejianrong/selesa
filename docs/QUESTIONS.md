# Questions

Statuses: `DECIDED` (user answered) · `ASSUMED` (default taken, correct it if
wrong) · `FORK` (waiting on the user) · `DEFERRED` (not needed this milestone).

Mode: fresh project. Process: `plan-new-project` skill, round 1 open.

## Open forks

| ID | Question | Recommendation | What changes |
|----|----------|----------------|--------------|
| F1 | Who is the MVP for first? | Women exploring their own shape and size. Designers later. | UI language, inputs, what "good enough" means |
| F2 | What do users adjust? | Body measurements (underbust, bust, cup size) plus shape sliders | Calibration work to map measurements to the mesh |
| F3 | How is nudity shown? | Smooth mannequin by default, no nipples; optional toggle behind an 18+ confirmation | Content rules, hosting, marketing images |
| F4 | How realistic? | Matte, sculpture-like surface with a few skin tones | Asset and rendering effort |
| F5 | How are shapes beyond the base mesh made? | Procedural deformations written in code; hire a 3D artist only if quality falls short | Budget, timeline, slice 1 |
| F6 | How much body? | Torso (neck to hips) with adjustable build; no face, hands or legs | Mesh preparation, garment fitting later |

## Register

| ID | Question | Status | Answer or default | Landed |
|----|----------|--------|-------------------|--------|
| Q1 | What is in the MVP? | DECIDED | Public web app for adjusting and viewing 3D breasts and torsos | n/a |
| Q2 | Apparel visualisation, sales, social campaign | DECIDED | After the MVP | n/a |
| Q3 | Base body model | ASSUMED | MakeHuman/MPFB2 assets (CC0), the same data Anny (Apache 2.0) uses. SMPL/SMPL-X rejected: non-commercial without a paid licence | ADR (pending) |
| Q4 | Where does the model run? | ASSUMED | In the browser (three.js). Morph targets exported offline; no server inference | ADR (pending) |
| Q5 | Backend and accounts | ASSUMED | None. Static site | ADR (pending) |
| Q6 | Saving and sharing a shape | ASSUMED | Parameters encoded in the URL, with a version number | PLAN |
| Q7 | Data model | ASSUMED | One `BodySpec` (named parameters with fixed ranges); mesh is derived from it | PLAN |
| Q8 | Concurrency | ASSUMED | Not applicable: single user, local state | n/a |
| Q9 | Bad or out-of-range input, no WebGL | ASSUMED | Clamp values and say so; show a clear unsupported-browser message | PLAN |
| Q10 | Age range | ASSUMED | Adults only. The source model includes child body shapes; those are stripped at export, not merely hidden | ADR (pending) |
| Q11 | Photo upload or body scanning | DEFERRED | Out of the MVP: large privacy and abuse surface | n/a |
| Q12 | Personal data | ASSUMED | None collected; at most cookieless page analytics | PLAN |
| Q13 | Units and sizing system | ASSUMED | cm/inch toggle; UK cup sizing first, other systems later | PLAN |
| Q14 | Devices | ASSUMED | Phone and desktop browsers, phone first | PLAN |
| Q15 | Success measure | ASSUMED | Measured underbust and bust on the mesh within 2 cm of input across the supported range; usable on a mid-range phone at 30 fps or more | PLAN |
| Q16 | Versioning | ASSUMED | Parameter schema version in every share link | PLAN |
| Q17 | Garment fitting and cloth simulation | DEFERRED | Keep mesh topology fixed so garments can be fitted to it later | n/a |

## Facts checked (2026-12-22)

- SMPL-X: non-commercial licence; commercial use is licensed separately
  (https://smpl-x.is.tue.mpg.de/modellicense.html).
- Anny: Apache 2.0 code, MakeHuman-derived assets under CC0. Its optional SMPL-X
  topology is non-commercial (https://github.com/naver/anny).
- The CC0 data has cup size and firmness controls, and breast spacing, height,
  point and volume-distribution targets. No left/right asymmetry or direct sag
  (ptosis) control was found, and the reachable size range is untested.
- Meta's ad standards restrict imagery, digital included, that focuses on female
  breasts (https://transparency.meta.com/policies/ad-standards/objectionable-content/adult-nudity-and-sexual-activity/).
  Read the current wording before planning the campaign.

## Coverage

| Category | Covered by |
|----------|-----------|
| Primary user and actors | F1 |
| Scope boundary | Q1, Q2, Q11, F6 |
| Data model and identity | Q7, F2 |
| State and storage | Q5, Q6 |
| Concurrency and conflict | Q8 |
| Interfaces and contracts | Q4, Q6 |
| Failure behaviour | Q9 |
| External dependencies | Q3 |
| Runtime and deployment | Q4, Q5, Q14 |
| Measurable success | Q15 |
| Security and secrets | Q11, Q12 |
| Versioning and migration | Q16 |
| Content and safety | F3, Q10 |
