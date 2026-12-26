# Questions

Statuses: `DECIDED` (user answered) · `ASSUMED` (default taken, correct it if
wrong) · `FORK` (waiting on the user) · `DEFERRED` (not needed this milestone).

Mode: fresh project. Process: `plan-new-project` skill, one round.

## Open forks

None. Round 1 closed on 2026-12-22.

## Register

| ID | Question | Status | Answer or default | Landed |
|----|----------|--------|-------------------|--------|
| F1 | Who is the MVP for first? | DECIDED | Women exploring their own shape and size; designers later | PLAN §Users |
| F2 | What do users adjust? | DECIDED | Body measurements (underbust, bust, cup size) plus shape sliders | ADR-0004 |
| F3 | How is nudity shown? | DECIDED | Smooth mannequin, no nipples by default; optional toggle behind an 18+ confirmation | ADR-0003 |
| F4 | How realistic? | DECIDED | Matte, sculpture-like surface with a few skin tones | PLAN §Shape |
| F5 | Who makes shapes the base data lacks? | DECIDED | Deformations written in code; a 3D artist only if quality falls short | PLAN §Shape |
| F6 | How much body? | DECIDED | Full body (recommendation of neck to hips rejected) | PLAN §Scope |
| Q18 | Genitals on the full body | ASSUMED | Never modelled; smooth groin, with or without the nipple toggle | ADR-0003 |
| Q19 | Pose and hair | ASSUMED | One fixed relaxed A-pose, no hair, neutral face | PLAN §Scope |
| Q20 | Front-end stack and host | ASSUMED | TypeScript, Vite, three.js, no UI framework; Cloudflare Pages | ADR-0002 |
| Q21 | Ethnicity shape targets | ASSUMED | A fixed equal blend of the three MakeHuman sets; not a control | PLAN §Shape |
| Q22 | Runway walks, photorealism, wide skin tone range | DEFERRED | Important long-term goal; MVP must not block it (stated 2026-12-22) | PLAN §Long-term goal |
| Q23 | How are sizes communicated? | DECIDED | Bra labels such as 32A and 30D as well as cm | PLAN §Scope |
| Q24 | Which shape parameters? | DECIDED | Shape, perkiness, firmness, bounce, separation, and the suggested list in PLAN | PLAN §Shape parameters |
| Q25 | Licence for this project's own code and content | DECIDED | All rights reserved | LICENSE |
| Q26 | What is shown by default? | DECIDED | Clothed; unclothed behind the 18+ confirmation | ADR-0003 |
| Q1 | What is in the MVP? | DECIDED | Public web app for adjusting and viewing 3D breasts and torsos | n/a |
| Q2 | Apparel visualisation, sales, social campaign | DECIDED | After the MVP | n/a |
| Q3 | Base body model | ASSUMED | MakeHuman/MPFB2 assets (CC0), the same data Anny (Apache 2.0) uses. SMPL/SMPL-X rejected: non-commercial without a paid licence | ADR-0001 |
| Q4 | Where does the model run? | ASSUMED | In the browser (three.js). Morph targets exported offline; no server inference | ADR-0002 |
| Q5 | Backend and accounts | ASSUMED | None. Static site | ADR-0002 |
| Q6 | Saving and sharing a shape | ASSUMED | Parameters encoded in the URL, with a version number | PLAN |
| Q7 | Data model | ASSUMED | One `BodySpec` (named parameters with fixed ranges); mesh is derived from it | PLAN |
| Q8 | Concurrency | ASSUMED | Not applicable: single user, local state | n/a |
| Q9 | Bad or out-of-range input, no WebGL | ASSUMED | Clamp values and say so; show a clear unsupported-browser message | PLAN |
| Q10 | Age range | ASSUMED | Adults only. The source model includes child body shapes; those are stripped at export, not merely hidden | ADR-0003 |
| Q11 | Photo upload or body scanning | DEFERRED | Out of the MVP: large privacy and abuse surface | n/a |
| Q12 | Personal data | ASSUMED | None collected; at most cookieless page analytics | PLAN |
| Q13 | Units and sizing system | DECIDED | cm/inch toggle; UK and US sizing (owner asked for both), EU later | PLAN |
| Q14 | Devices | ASSUMED | Phone and desktop browsers, phone first | PLAN |
| Q15 | Success measure | ASSUMED | Measured underbust and bust on the mesh within 2 cm of input across the supported range; usable on a mid-range phone at 30 fps or more | PLAN |
| Q16 | Versioning | ASSUMED | Parameter schema version in every share link | PLAN |
| Q17 | Garment fitting and cloth simulation | DEFERRED | Keep mesh topology fixed so garments can be fitted to it later | n/a |

## Hosted app (2026-12-23)

| ID | Question | Status | Answer or default |
|----|----------|--------|-------------------|
| H1 | What does an account do first? | DECIDED | Saves bodies; a designer role uploads apparel designs |
| H2 | Which backend? | DECIDED | Our own, Node and TypeScript, Hono or Fastify, SQLite and Postgres |
| H3 | How do people sign in? | DECIDED | Google, Apple, Microsoft and the like; email and password too |
| H4 | Who can be a designer? | ASSUMED | Anyone, by turning it on in their account |
| H5 | Who sees uploaded designs? | ASSUMED | Only their owner, until there is moderation |
| H6 | Is an address check or password reset needed locally? | ASSUMED | No; both wait for email sending (H4) |

## Apparel and k3s (2026-12-23)

| ID | Question | Status | Answer or default |
|----|----------|--------|-------------------|
| A1 | What does a designer supply? | DECIDED | Artwork printed on set bra shapes |
| A2 | How real is the first bra? | DECIDED | It lifts and shapes the breast, with real physics |
| A3 | Which bra first? | ASSUMED | Everyday soft cup, straps and band |
| A4 | Which size of bra? | ASSUMED | The body's own. No fit advice |
| A5 | Who sees a designer's artwork? | ASSUMED | Only them, as with uploads now |
| A6 | Does physics change the body without a bra? | ASSUMED | No: the approved shapes stay |
| K1 | Where is data kept? | DECIDED | Both: SQLite on a volume, or Postgres in the cluster |
| K2 | What is the cluster? | DECIDED | Home or private, with the built-in Traefik |
| K3 | Where do images come from? | ASSUMED | ghcr.io, pushed by a workflow started by hand |

## After the MVP (2026-12-24)

| ID | Question | Status | Answer or default |
|----|----------|--------|-------------------|
| M1 | What to build first? | ASSUMED | C (apparel), then B, N, M, R |
| M2 | Which bra styles? | DECIDED | Plunge, balconette, sports (2026-12-24) |
| M3 | Who makes and ships what is sold? | OPEN | Needed before S. Default until then: show designs only |
| M4 | Runway in the browser or as video? | OPEN | Decide after R2 |
| M5 | May build follow size by default? | ASSUMED | Yes, until the person sets build |
| M6 | What makes the breasts move? | ASSUMED | A jump, then walking |
| M7 | Motion computed live, or once and played back? | ANSWERED (owner, 2026-12-26) | Once, then played back; live misses 30 fps ([bounce spike](bounce-spike.md)) |

## Facts checked (2026-12-22)

- SMPL-X: non-commercial licence; commercial use is licensed separately
  (https://smpl-x.is.tue.mpg.de/modellicense.html).
- Anny: Apache 2.0 code, MakeHuman-derived assets under CC0. Its optional SMPL-X
  topology is non-commercial (https://github.com/naver/anny).
- The CC0 data has cup size and firmness controls, and breast spacing, height,
  point and volume-distribution targets. No left/right asymmetry or direct sag
  (ptosis) control was found, and the reachable size range is untested.
- The same data has underbust, bust, waist and hip circumference targets.
- `multi-pose-estimation-3d` uses three.js and the CC0 Quaternius Universal Base
  Characters. Its female mesh has 8,844 vertices and no morph targets.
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
| Content and safety | F3, Q10, Q18 |
