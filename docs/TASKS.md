# Tasks

The work agreed at kickoff, and what has come up since. Detail and test plans are
in [SLICES.md](SLICES.md); scope is in [PLAN.md](PLAN.md). Updated 2026-12-23.

## MVP

- [x] **V1 Size range on a real mesh:** export the model, solve sizes, size sheets
      ([PR 1](https://github.com/leejianrong/selesa/pull/1))
- [x] **V2 Usable body tool:** size picker, sliders, phone layout, skin tones
      ([PR 2](https://github.com/leejianrong/selesa/pull/2))
  - [ ] Check speed and 30 fps on a real phone (below; put off indefinitely, 2026-12-23)
- [x] **V3 Sag and asymmetry:** sag (up to 0.7), separate right cup and sag
      (`make sag`; PRs 3 to 5)
  - [x] Owner reviews the sag sheet (approved 2026-12-23)
- [x] **V4 Share:** copy a link that rebuilds the same body, always opening clothed
      (nipple detail moved after the MVP, 2026-12-23)
- [ ] **V5 Public launch.** Deploying is put off (2026-12-23). The target is now the
      hosted app on k3s, not the static site.
  - [x] CI fails when an asset has no licence row
  - [x] About, privacy and "illustration only" notes, with the licence texts
  - [x] Deploy workflow, started by hand ([how](DEPLOY.md))
  - [ ] Owner sets up Cloudflare and says to deploy
  - [ ] Check the public address in Chrome and Safari, phone and desktop

## Hosted app with accounts

Plan in [SLICES.md](SLICES.md), decisions in
[ADR-0008](adr/0008-hosted-app-with-accounts.md). Local only for now.

- [x] **H1 Accounts:** server, sign up and in, delete account, SQLite and Postgres
- [x] **H2 Saved bodies:** save, name, open and delete
- [x] **H3 Designer uploads:** designer role, upload and manage designs
- [ ] **H4 Ready to go online**
  - [ ] Owner creates the Google, Microsoft and Apple sign-in apps (Apple needs a
        paid developer account and an HTTPS address)
  - [ ] Email sending, for address checks and password reset. Until then an address
        someone else registered first cannot be used by its owner
  - [ ] Sign-in rate limits checked (the library's apply only in production)
  - [ ] Privacy policy and terms; a lawyer's view on storing body measurements
  - [ ] Moderation, before any upload is shown to other people
  - [ ] Hosting, backups and monitoring

## Apparel: one bra

Plan in [SLICES.md](SLICES.md).

- [x] **A1 Soft-body spike:** it can ([results](adr/0011-soft-body-simulation.md));
      owner to look at `docs/img/bra-sheet.png`
- [x] **A2 The bra on the body:** lift and shape, colour, in links and saved bodies;
      owner to look ("Wear a bra", or `make bra`)
- [x] **A3 Designer artwork** on the bra; owner to look

- [x] **A4 Bottoms as one sheet:** bikini and lingerie bottoms cut as one continuous
      piece, front through the crotch to the back (`bottoms-flat`: `node scripts/draw_bottoms.ts`);
      owner to look at the renders (`make poses`, `MOTION=1` for walk and jump)

## Running on k3s

- [x] **K1 Image and manifests,** SQLite or Postgres ([how](K3S.md)); not yet
      applied to a cluster
- [ ] **K2 On the owner's cluster** (on hold until the owner says; [how](K3S.md))

## Design

- [x] Frontend design pass ([DESIGN.md](../DESIGN.md))

## Shape quality, open

- [x] Owner reviews the sizes (approved 2026-12-23)
- [x] Check wide bands (48) again since ADR-0007 (round, nothing pointed)
- [x] Rounder, softer shapes from the source data's cup (ADR-0007)
- [x] No size has triangles crossing at sag 0, 0.35 or 0.7
  - [ ] Projection turned fully down still crosses slightly on 30F and, sagged, 48J
- [x] Soft-tissue simulation as a check on the gravity rule; the rule stays
      ([gravity check](gravity-check.md))
- [x] Check the volume curve against published data: not enough to change it
      ([volume check](volume-check.md))
  - [ ] Read McGhee and Steele's full table, then decide on a refit
- [x] Shape presets and base width ([shape notes](shape-notes.md))
  - [x] Owner reviews the presets (approved 2026-12-23)
  - [ ] "East-west" needs a nipple direction control; "conical" is left out on purpose
  - [ ] Narrowest base width crosses slightly on large 42 and 44 sizes (9 of 154);
        the Narrow preset on 44H to 44J

## Owner's checks

Run these on your own computer, after `git pull` and `make setup`.

- **Phone speed:** with the phone on the same Wi-Fi, `make phone`, then on the phone
  open the printed `Network` address with `?speed` added. Expect 30 frames per
  second or more while it turns, and "Updated in" under 200 ms after moving a
  slider. Low power mode can cap the frame rate.

## After the MVP

Slices and what "done" means are in [SLICES.md](SLICES.md). Planned 2026-12-24.

- [x] **C1** Bra styles: plunge, balconette, sports; owner to look (`make bra`)
  - [x] Soft cup: straps reach the cups, and large cups no longer cross
        (44J Narrow still does, as it does without a bra)
  - [x] No style crosses on large cups (44J Narrow still does, as without a bra)
  - [ ] Real self-collision in the simulation, instead of evening out afterwards;
        try it with the bounce spike (M2)
- [x] **C2** Bikinis: triangle and bandeau, with briefs; owner to look (`make bra`)
  - [x] Closer to the owner's references ([bikini-notes.md](bikini-notes.md)):
        tie-side string bottoms, a second colour, straight halter strings
  - [ ] Not yet: gathered fabric, braided strings, beads and charms
- [ ] **C3** Lingerie
  - [x] Drawn flat (`node scripts/draw_lingerie.ts`)
  - [x] Owner approves the flat designs
  - [x] On the body, with checks as for C2; a design goes on its own kind of
        garment; owner to look (`make bra`)
- [x] **B1** Natural proportions: torso and fat follow cup size; owner to look
- [x] **B2** Ribcage and shoulders: width, depth, shoulder width and slope; owner
      to look
- [x] **N1** Nipple detail behind the 18+ step; owner to look (nobody else renders
      the unclothed body)
- [x] **N2** Areola size and tone, nipple size and projection; owner to look
- [x] **M1** Skeleton and poses; owner to look (`make poses`)
  - [ ] No pose with an arm raised: the breast would have to lift with it
  - [ ] Hands are placed by one shape and do not wrap each hip
- [x] **B3** Posture; owner to look (`make poses`)
  - [ ] The breasts keep their upright hang when the chest tips
- [x] **M2** Bounce: live misses 30 fps ([bounce-spike.md](bounce-spike.md)), so
      a jump is worked out once and played back ("Jump on the spot")
      - [x] Revised 2026-12-27: crouch and take-off with bent knees, landing jolt, a
            string bikini lets the breast move (`hold` in `styles.ts`)
      - [ ] Owner to judge the motion; phone figure missing (desktop: 60 fps on screen,
            [bounce-spike.md](bounce-spike.md))
- [x] **M3** Walk: our own cycle on the spot (`src/model/gait.ts`), garments and
      bounce with it ("Movement" in the app)
      - [ ] Owner to judge the walk (clip made 2026-12-27)
- [x] Bottoms from behind: strip gone with a pointed back piece (owner approved the flat
      and the cheekier cut, 2026-12-28). Lingerie briefs got the same pointed back (2026-12-28).
      Superseded 2026-12-29 by one-sheet bottoms (A4): the strip between the cheeks is back, as a gusset.
- [x] Gallery of the bikini and lingerie sets without a body (`/gallery.html`): turn each in 3D, or see the flat
      patterns to one scale. Baked by `make gallery`; redo it when a pattern or fit changes. Painted bras are
      not in it: they are skin, not fabric.
- [ ] **R1** Skin tones and lighting: ten tones and soft studio lighting are the default (2026-12-29, chosen by the
      owner from `docs/img/skin-sheet.png`); skin is still one flat colour. Old links open the nearest tone.
      Hair is left to the SEL board (owner to confirm where R1 stops); skin shading and textures are SEL cards.
- [x] **R2** Rendering spike: browser or video (owner chose the browser, 2026-12-29; [numbers](render-spike.md))
- [x] **R3** Runway show (`/show.html`, `node scripts/render_runway.ts`); owner approved 2026-12-29.
  - [x] (2026-12-29) Slower, longer runway walk with feet on one line and more hip sway, after the owner found the first one quick and unnatural
  - [ ] Painted bras and artwork on the runway; a camera that follows a walker; a pause at the end of the stage
- [ ] **D1** Placing artwork
- [ ] **D2** Collections
- [ ] **P1** Instagram campaign plan (nothing posted before launch)
- [ ] **S1, S2** Showcase and selling (blocked: hosting, moderation, payments)
- [x] Polish (2026-12-28): walk with hip tip and shift, wider arm swing and rib counter-turn (hips bob 2.4 cm);
      colour or posture change mid-walk rebuilds the loop's frames at once (it stalled ~0.6 s of 6 s before);
      sloping shoulders reach 3.2 cm (was 1.8) and the narrow end of shoulder width moves as far as the wide end;
      bikini bottoms: higher front leg cut, steeper side strings; `?speed` also shows playback fps and loop time.
      Not fixed: jagged painted strap and band edges at three-quarter view (see LESSONS, Judging the look).
      Phone figure still missing: open the app with `?speed` on a phone (`make phone`).

Put off (2026-12-24): pregnancy, nursing and post-surgery shapes.
