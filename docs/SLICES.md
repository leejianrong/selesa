# Selesa: Slices

Vertical increments. Each ends in something you can demonstrate. V1 confronts the
riskiest unknown.

The hosted app's slices (H1 to H4) follow V5.

## V1: Size range on a real mesh

**Delivers:** R1, R2, R8

**Build plan**

1. Export script for the adult female mesh and offsets
2. Port the blending weights; add girth measurement and the solver
3. Bare viewer with underbust and bust fields
4. Sweep the size grid; write a reachability table and a render per size

**Demo:** type two measurements, see the full body change and the measured girths.
Review the size sheet.

**Rests on assumptions:** Q3 (MakeHuman data is enough). If wrong, stop and
decide on extra deformations or an artist before V2.

### Test plan

#### End-to-end

- Entering 75/90 cm gives measured girths within 2 cm in the browser
- The size report lists every AA to J, 60 to 110 cm combination as reached or not

#### Integration

- Blended vertices match Anny for 20 random parameter sets within 0.1 mm
- The exported bundle contains no newborn, baby or child data

#### Unit

- Girth of a known cylinder is correct
- UK size converts to the expected underbust and bust

**Result (2026-12-22):** all 154 sizes match their underbust and a target volume
(ADR-0006); the breast's shape is now set by ADR-0007. Their realism awaits the owner's review.

## V2: Usable body tool

**Delivers:** R0, R4, R5

**Build plan**

1. Size picker with cm and inches
2. Build, height, age, firmness, spacing, position, projection and fullness sliders
3. Phone layout, matte material, skin tones, no-WebGL message

**Demo:** on a phone, pick 34DD and change build and height while the size holds.

**Rests on assumptions:** Q13 (UK sizing), Q19 (fixed pose).

### Test plan

#### End-to-end

- Changing height or build keeps both girths within 2 cm
- A shape change appears within 200 ms and rotation holds 30 fps on a real phone
- With WebGL disabled the page explains why nothing is shown

#### Integration

- Each slider changes its own measurement or region and nothing on the face or feet

#### Unit

- Out-of-range values clamp and are reported

**Result (2026-12-23):** built, and the browser tests pass, including a phone-sized
screen and the no-WebGL message. A shape change takes about 90 ms on the build
machine. Not yet checked: speed and 30 fps on a real phone.

## V3: Sag and asymmetry

**Delivers:** R3

**Build plan**

1. Breast region mask with soft edges
2. Sag deformation, then separate left and right settings

**Demo:** same size at four sag levels, and one side a cup larger than the other.

### Test plan

#### End-to-end

- Manual review of a sheet of sizes against sag levels finds no creases or
  self-intersections
- Left and right can differ and the link reproduces it

#### Integration

- Sag keeps both girths within 2 cm after re-solving

#### Unit

- Vertices outside the region mask do not move

**Result (2026-12-23):** sag and left/right controls are built. Sizes on bands 28,
34, 40 and 48 keep their ribcage and volume without crossing themselves at four
sag levels. Heavy breasts also hang by their own weight with the slider at zero; this
is a rule of thumb, not a physics simulation. Awaiting the owner's review of the
sheet (`make sag`).
Reproducing left and right from a link comes with V4.

## V4: Share and nipple detail

**Delivers:** R6, R7

**Build plan**

1. Versioned URL encoding and copy button
2. Flattened default, 18+ confirmation and detail toggle

**Demo:** copy a link, open it in a private window, get the same body with detail off.

### Test plan

#### End-to-end

- An opened link reproduces the `BodySpec` exactly
- Detail never appears without confirming in that browser

#### Integration

- A link with an unknown schema version shows a message and the default body

#### Unit

- Encode then decode is lossless

**Result (2026-12-23):** the versioned link and copy button are built. A copied
link rebuilds the same body in a fresh browser, clothed. The nipple detail toggle
is not built.

## V5: Public launch

**Delivers:** R5, R6, R8

**Build plan**

1. CI: tests, build, asset licence check
2. Deploy to Cloudflare Pages; add about, privacy and "illustration only" notes

**Demo:** a stranger opens the public address on a phone and uses the tool.

**Rests on assumptions:** Q20 (Cloudflare Pages).

### Test plan

#### End-to-end

- The public URL loads and renders in Chrome and Safari on a phone and desktop
- The page makes no request to third-party trackers

#### Integration

- CI fails when an asset has no licence row

#### Unit

- None beyond the earlier slices

**Result (2026-12-23):** the licence check, the notes and a hand-started
[deploy workflow](DEPLOY.md) are built. Not deployed, so the public-address tests
are open.

# Hosted app

**Status (2026-12-23):** H1 to H3 are built and run locally with `make serve`.
The Google, Microsoft and Apple buttons have not been tried with real keys.

The same tool served by our own server, with optional accounts. Guests keep using
it without one. Everything runs locally until the owner says otherwise.

## H1: Accounts

**Delivers:** sign up, sign in, sign out and delete an account.

**Build plan**

1. Node server (Hono) that serves the built app and `/api`
2. Sign-in with Better Auth: email and password; Google, Microsoft and Apple
   appear when their keys are set
3. SQLite by default, Postgres when `DATABASE_URL` is set; both tested
4. 18+ confirmation at sign-up

**Demo:** `make serve`, create an account, sign out, sign in, delete it.

## H2: Saved bodies

**Delivers:** keep a body under a name and reopen it.

**Build plan**

1. Store the share link's text, checked on the server by the same decoder
2. List, open, rename and delete; each person sees only their own

**Demo:** save two bodies, reload, open either.

## H3: Designer uploads

**Delivers:** a designer keeps apparel designs in their account.

**Build plan**

1. A designer switch in account settings
2. Upload a PNG, JPEG or WebP with a name and kind; list and delete
3. Files are private to their owner. Showing designs on the body comes with the
   apparel milestone.

**Demo:** turn on designer, upload a design, see it listed, delete it.

## H4: Ready to go online

Provider keys, email sending, policies, moderation, hosting and backups. See
[TASKS.md](TASKS.md).

### Test plan (H1 to H3)

#### End-to-end

- Sign up, save a body, sign out, sign in and reopen it in a real browser
- A guest can use the whole tool

#### Integration

- The API tests pass on SQLite and on Postgres
- One account cannot read, change or delete another's bodies or designs
- Deleting an account removes its bodies, designs and files
- A non-image, oversized file or bad body text is refused

# Apparel: one bra

A guest or a designer puts a bra on the body and sees it lift and shape the
breast; a designer puts their own artwork on it. Decisions:
[ADR-0010](adr/0010-apparel-as-set-shapes.md) and
[ADR-0011](adr/0011-soft-body-simulation.md). One style first: an everyday
soft-cup bra with straps and a band, in the body's own size.

## A1: Soft-body spike

**Delivers:** an answer to the riskiest question: can a browser simulate the
breast well and fast enough?

**Build plan**

1. Fill each breast with tetrahedra between the flattened chest and the skin
2. Position-based (XPBD) solver: gravity, soft tissue, volume kept, held at the chest
3. Work out the unloaded shape, so that with no bra the result is today's shape
4. A plain smooth cup as a surface the breast cannot pass through, plus support

**Demo:** renders of 34B, 34DD and 38G with and without the cup, and timings.

**Stop and ask the owner** if it needs over 1 s per body on a laptop, or the
shapes look worse than today's.

## A2: The bra on the body

**Delivers:** a "Wear a bra" switch: cups, band and straps, drawn on the body and
raised off the skin, that follow every size and shape, over the simulated breast,
in a chosen colour.

**Build plan**

1. Bra drawn from regions of the body mesh, raised off the skin, with trimmed edges
2. Simulation in a web worker, so the page stays responsive
3. Worn or not goes in links and saved bodies

**Demo:** put it on three sizes, turn the body, change size.

## A3: Designer artwork

**Delivers:** a designer picks one of their uploads and sees it on the bra.

**Build plan**

1. Fixed texture coordinates for the bra's pieces
2. Scale and repeat controls; the choice is saved with the design

**Demo:** upload a pattern, wear it, change the scale, reload.

### Test plan (A1 to A3)

#### End-to-end

- With the bra off, the body is exactly as it was before this milestone
- Wearing it changes the breast within 1 s on a laptop; the page stays usable
- A designer sees their artwork on the bra; another account cannot load it

#### Integration

- The breast keeps its volume within 3% with and without the bra
- No skin shows through the bra and nothing crosses itself, on a sample of sizes
  and sags
- Review by eye of a rendered sheet: round and soft, nothing pointed

#### Unit

- With no gravity and no bra the solver returns its rest shape
- A lone tetrahedron keeps its volume under load

# Running on k3s

[ADR-0009](adr/0009-run-on-k3s.md). Home or private cluster.

## K1: Image and manifests

A container image, and manifests for SQLite or Postgres. CI builds the image and
renders the manifests; no cluster run (owner, 2026-12-23). **Demo:** the image
serves the app with either database.

## K2: On the owner's cluster

Push the image, create the secret, apply. Only when the owner says. Steps are in
[K3S.md](K3S.md).

# After the MVP

Planned 2026-12-24 at the owner's request, without hosting work. Pregnancy,
nursing and post-surgery shapes are put off. Each slice ends with something the
owner can look at, and is judged by eye as well as by its checks. Nothing here has
an estimate. Choices still open are in [QUESTIONS.md](QUESTIONS.md).

Order: C, then B, then N, then M, then R. D can start any time after C1, and P1 any
time. S waits for hosting and the owner's decisions.

## C: More apparel

| Slice | Delivers | Done when |
|---|---|---|
| C1 Bra styles | Plunge, balconette and sports, beside today's soft cup: own cup shape, support, neckline and straps. Saved in links | Each lifts visibly differently; nipples covered on every size; soft cup unchanged |
| C2 Bikinis | Triangle and bandeau tops with matching bottoms, printable like the bra | Tops and bottoms cover on every size, sag and preset |
| C3 Lingerie | Bralette, camisole, bodysuit and briefs sets, with sheer-look trims that never show skin under cups or crotch | As C2; a design's kind decides which garments it can go on |

First step of C1: move cut and support into a style description, so a new style is
data plus its own checks.

**C1 built (2026-12-24), awaiting the owner's review.** A style is an entry in
`src/model/styles.ts` and its check in `tests/bra.test.ts`; `make bra` renders them
side by side and `make bra-check` runs every size. The soft cup is unchanged. Known
limits: sports flattens large breasts only modestly; small sizes differ more in
cut than in shape; a faint soft peak can show at the nipple, as it does without a
bra.

`make bra-check` over 594 bodies (every size, and each preset on five cups of
every band): no nipple bare in any style. Volume against no bra: soft cup 0.87 to
1.04, balconette 0.89 to 1.08, plunge 0.82 to 1.08, sports 0.73 to 1.04. Where a breast would fold through itself, the cup's movement is evened out until
it does not; other bodies are left as they are. No style crosses except on 44J
Narrow (soft cup and sports), which also does without a bra. Those large sizes take
up to about a second longer to fit.

C2 built (2026-12-24): a triangle and a bandeau bikini. Each is a few flat
pieces with straight or gently curved edges (`src/model/patterns.ts`,
`node scripts/draw_bikinis.ts`), approved by the owner before going on a body.
`src/model/drape.ts` lays each piece over the body as fabric of its own, rather
than painting it on the skin, which left jagged edges. Briefs tie at the hips,
strings and edges can be a second colour (`trim` in links), and artwork, links and
saved bodies work as for a bra. `make bra` draws them to
`docs/img/bikini-sheet*.png`. The owner's references are in
[bikini-notes.md](bikini-notes.md).

C3 built (2026-12-25): bralette, camisole and bodysuit, each with briefs, from
the approved flats (`src/model/lingerie.ts`), laid on the body by
`src/model/fit-lingerie.ts`. Lace is drawn as an opaque paler net, so it never
shows skin. A design marked bra, bikini or lingerie goes on that kind only;
"other" goes on any. `make bra` draws the sets to `docs/img/lingerie-worn*.png`.

## B: Body realism

| Slice | Delivers | Done when |
|---|---|---|
| B1 Natural proportions | Build follows the size (smaller cups on slighter torsos, DD and up on fuller ones with more fat) until the person sets build themselves | Sizes still match their measurements; old links open the same body |
| B2 Ribcage and shoulders | Ribcage depth and width, shoulder width and slope | Underbust still matches; bra straps and band still sit right |
| B3 Posture | Upright to rounded shoulders | Needs M1 (the skeleton); garments follow |

## N: Nipple detail (18+)

| Slice | Delivers | Done when |
|---|---|---|
| N1 Shape and direction | Nipple detail behind the 18+ step, turning down and out with sag | Off by default, never in links, never under a garment |
| N2 Options | Areola size and tone, nipple size and projection | As N1 |

Only the owner looks at these: the working rule is that nobody else renders the
unclothed body, so checks here are numeric and the visual review is the owner's.

## M: Movement

| Slice | Delivers | Done when |
|---|---|---|
| M1 Skeleton | MakeHuman rig and skin weights (CC0) exported alongside the mesh; a few still poses | Vertex order unchanged; rest pose identical to today |
| M2 Bounce spike | Can the soft-body solve keep up frame by frame? A jump on the spot, bare of garments and in the bra | A measured frame rate on a laptop and a phone. **Stop and ask** if it cannot reach 30 fps; the fallback is motion computed once, then played back |
| M3 Walk | A walk cycle with garments, and bounce from M2 | No skin through garments across the cycle |

**M2, as built.** Live misses 30 fps ([bounce-spike.md](bounce-spike.md)), so the
owner chose playback: "Jump on the spot" works out one loop and plays it.

The walk needs motion data with a licence that allows it, or one made by us.

**M3, as built.** A walk of our own making (`src/model/gait.ts`), on the spot, so
nothing to license. Each of its 32 frames is a pose; fabric is posed with it and
the breasts move with the hips' rise and fall. The pose choice is set aside while
walking. All frames are built before it plays.

**M1, as built.** The rig is appended to `body.bin`, so the old bytes and the
rest pose are untouched. Poses are our own (`src/model/pose.ts`): Standing (the
rest pose), Arms down, Hands on hips, Weight on one leg and Turned. Sizes are
measured on the rest pose. The ribcage and breasts move as one piece and the
waist bends, so what is worn on the chest keeps its fit. Painted garments follow
vertex by vertex; fabric follows the skin under it, evened out on the chest and
between the legs, with the skin it hides painted its colour in case any comes
through.

**B3, as built.** A "Rounded shoulders" slider, separate from the pose and on by
any amount over 0: the low back flattens, the ribs tip forward, the shoulders
roll in and the head comes forward. It is display only: sizes are measured
upright. The breasts tip with the chest as one piece; they are not re-hung for
the new angle. Saved in links and saved bodies.

## R: Runway

| Slice | Delivers | Done when |
|---|---|---|
| R1 Skin | Wide range of skin tones with realistic skin, lighting and hair | Every asset has a licence row; owner approves the look |
| R2 Rendering spike | Compare in the browser with rendering video offline | A sample of each, with speed and size; owner picks |
| R3 Show | A runway scene, several bodies and sizes walking in chosen designs | Owner approves |

**R2, as measured (2026-12-29)** in [render-spike.md](render-spike.md): the owner chose the browser.

**R3, as built (2026-12-29)**, approved by the owner. `/show.html`: five walkers (sizes 30A to 38F, tones 2 to 10, bikinis and lingerie sets), each worked out in its own workers (about 40 s for five on the build machine, all at once) and played back. A walker's tour: walks in at the ground speed at which her feet do not slide (0.69 m/s, shown at that pace by default; the runway gait is its own: 48 frames to two steps, about 75 steps a minute, a 0.66 m stride, each foot placed just across the line of the other, hips tipping 8 degrees and shifting 3.5 cm with the ribs steadier, the app's walk unchanged; `GAITS` in gait.ts), stops at the end of the stage mid-stride, puts her hands on her hips for about 3.5 s, turns on a half circle between two lanes (so walkers pass), and walks back. A director cuts between cameras (wide, end of stage, low close, side, from behind) as each walker's turn comes, or the viewer picks one camera or the free one. The cast panel changes size, skin, design and colour per walker. 60 fps with five on the build machine's integrated graphics, with shadows. `node scripts/render_runway.ts` makes stills and a stepped clip. How a model stops and turns was taken from written runway guides (a stop of at least 3 s, hand on hip, turn without losing pace; see [runway-references.md](runway-references.md)). Fabric garments only: painted bras are not on the runway; no artwork; no audience or photographers; 40G and up look lumpy under the bust in a walk, as in the body view.

**R1, as built (2026-12-29).** Ten tones (`TONES` in `main.ts`; links use `skin`, and an old `tone` maps to the nearest) and soft studio lighting (`STUDIO` in `viewer.ts`). Skin is one flat colour, a little glossier; no texture, no hair, no new asset. Skin shading, textures and hair are SEL cards, not R1. `node scripts/render_skin.ts` makes the review sheet.

## D: Design tools

| Slice | Delivers | Done when |
|---|---|---|
| D1 Placing artwork | Move, rotate and mirror artwork; different art on cups, band and straps; fabric and trim colours | Saved with the design; other accounts refused |
| D2 Collections | Save a whole look (style, colours, art, body) and export pictures of it | Reopens the same; exports are clothed only |

**D1, as built (2026-12-30).** A designer's artwork has a part (the whole garment, cups, band or straps), a size, repeat, a move across and up (±20 cm), a turn (±180°) and a mirror (the other cup shows it reversed), all saved with the design (migration `0003_artwork_placement`; `PATCH /api/designs/:id` checks the owner and the ranges; another account gets 404). Up to four designs are worn at once, one per part; the one being adjusted is picked in the artwork panel, and a design moved to another part takes what was there. In the shader (`print` in `viewer.ts`) the part of a pixel comes from its height above the underbust line on the unshaped body, so it follows the garment through sag and pose. Painted bra: cups, a band strip, straps. Lingerie and bikinis: cups and band or torso (the lace band gives way to band artwork); a bikini's strings and lingerie straps are cords, not fabric, so they take no artwork; the bandeau and triangle have no separate band. Bottoms take the whole-garment art only. Not done: trim colour per part (trim is one colour, as before); artwork is not in share links (D2); cups art is one copy per cup centred where the nipple is on the unshaped body, so on a sagging or high-cut cup a designer moves it. `node scripts/render_artwork.ts <style> <out.png>` makes a review sheet (never in the repo).

**D2, as built (2026-12-30).** A look is the body link on screen plus the designs worn on it by part, saved to the account with a name and an optional collection (a name that groups looks; `look` table, migration `0004_looks`; `/api/looks`, owner-checked, another account gets 404; a look can only name the account's own designs, at most one per part; deleting a design takes it out of the looks that wore it). The account panel lists looks by collection, and a look opens, renames, moves to another collection and deletes; opening restores the body, garment, colours and artwork. "Save pictures" (main page) downloads one PNG of the clothed figure from the front, three-quarter, side and back, with an "illustration only" line; it refuses while Unclothed is on and never turns it on. Not done: a collection's pictures in one go (one look at a time); looks are not shareable by link; artwork needs the designer switch to reopen.

## P: Promotion

| Slice | Delivers | Done when |
|---|---|---|
| P1 Campaign plan | A written Instagram plan: audience, posts, and what Meta's rules allow (they restrict imagery focused on breasts) | Owner approves. Nothing is posted before the public launch |

**P1, as written (2026-12-30):** [instagram-plan.md](instagram-plan.md): audience, content pillars, formats, an eight-week outline, measures, risks and four decisions for the owner. Meta's rules were read from its own policy pages (the ad standards; organic wording for swimwear could not be confirmed). A plan only: no account, nothing posted, nothing spent.

## S: Selling

Blocked: needs hosting, moderation of uploads, payments, terms and privacy advice,
and a decision on who makes and ships.

| Slice | Delivers |
|---|---|
| S1 Showcase | Designers publish designs, after moderation, for others to try on |
| S2 Orders | Choose a size and order |
