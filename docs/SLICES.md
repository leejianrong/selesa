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
