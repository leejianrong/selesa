# Tasks

Open work is tracked on the Pandan board **SEL (Selesa), board 57**, not in this file:
`pandan list --board 57`, `pandan create --board 57 "title"`, `pandan move <id> done`.
Anything blocked on the owner gets `pandan needs-human <id> --note "..."`. Slices and
what "done" means are in [SLICES.md](SLICES.md); scope is in [PLAN.md](PLAN.md).
Moved to the board 2026-12-30.

## Done so far

MVP: V1 size range, V2 body tool, V3 sag and asymmetry, V4 share links. Hosted app:
H1 accounts, H2 saved bodies, H3 designer uploads. Apparel: A1 to A4, C1 bra styles,
C2 bikinis, B1 and B2 proportions, B3 posture, N1 and N2 nipple detail, M1 poses,
M2 jump, M3 walk. Rendering: R1 ten skin tones and soft studio lighting, R2 rendering
spike (browser chosen), R3 runway show (approved 2026-12-29). K1 image and manifests.
Detail of each is in SLICES.md and the git history.

## Owner's checks

Run these on your own computer, after `git pull` and `make setup`.

- **Phone speed:** with the phone on the same Wi-Fi, `make phone`, then on the phone
  open the printed `Network` address with `?speed` added. Expect 30 frames per
  second or more while it turns, and "Updated in" under 200 ms after moving a
  slider. Low power mode can cap the frame rate.
