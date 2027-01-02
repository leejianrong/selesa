# What we learnt

From building the bras, bikinis and lingerie (to 2026-12-25). The judgements on looks are
from renders, by the owner or by whoever built it; none come from real fittings.

## What works

| Practice | Why |
|---|---|
| Draw a garment flat, from simple shapes, and have it approved before it goes on a body | Shape is settled cheaply, and body work then has a target (`patterns.ts`, `node scripts/draw_bikinis.ts`) |
| Make a garment its own surface, laid over the body | Edges stay as drawn, whatever the body mesh's spacing (`drape.ts`) |
| Lay a cup on in upright slices, measured along the skin, then even the slices out | Fabric follows the underside of a breast without steps |
| Pull strings taut: they bridge hollows and leave the skin | A string that follows every dip looks crooked |
| Describe a style as data, with its own checks | A new bra is an entry in `styles.ts` and a test, not new drawing code |
| Where a breast would fold through itself, even out the cup's movement | Removes most crossing on large sizes without touching other bodies |
| Lay a bottom on the body pulled taut: the hull of each section and of the middle line (`fit-bottom.ts`) | Edges stay smooth, and no crease or hollow of the body shows in the fabric |
| Cut a bottom as one sheet, front to back through the crotch (`one-piece.ts`, `layOn` in `fit-bottom.ts`) | Two pieces laid side by side showed a seam, a notch where lace met the solid panel, and ragged leg edges; one outline has none (2026-12-29) |
| Stretch fabric that goes all the way round over its own join too | A hem dipped 3 cm into the back cleft where the two ends met |
| Join a strap to a point of the garment's own mesh | No gap between the strap and the cup |
| Run the browser tests after making a mesh finer | A list that was fine in Node overflowed the worker's stack |
| Check cover on every size, sag and preset (`make bra-check`) | It found gaps that a handful of sample sizes did not |

## What looks good

- Round, soft, teardrop and pear shapes. The fuller A to DD sizes.
- Triangle cups with rounded lower edges and straight halter strings.
- A second colour for strings and edges, and tie bows at the hips and back.
- The bandeau: one smooth band.

## What did not work

| Tried | What happened |
|---|---|
| Painting a bikini onto the skin | Jagged edges: body points are about 2 cm apart |
| Strings painted or following the skin | Bent and crooked |
| Laying cups on in level slices | Ledges under the breast, a doubled hem, wavy edges, strings short of the points |
| Casting every ray against the whole torso | Large bikinis took up to 15 s to appear |
| Placing briefs one way between the legs and another at the hips, blended | Notched leg lines and a ragged back |
| Following the skin between the legs and round the hips | Wavy, stepped leg lines, a groove down the middle, and fabric tracing the body |
| Binding every edge of each piece of a bottom | A hem across the crotch and stripes under a camisole |
| Casting straps against the torso alone, or picking the outermost hit | Straps stopped short at the shoulder, or ran under the skin |

## The front of a bottom

- A level strip between the legs turns underneath along one straight line, which
  reads as a hard edge. The lower front corner is taken off more towards the
  sides (`fit-bottom.ts`). Pushing the sides up, or bending them inwards, made
  lumps or left the line straight.

## Posing

- Fabric that takes its weights from the nearest skin crumples where it stands
  clear of a bend. Smoothing each mesh by itself opened seams; smoothing the
  movement as a field in space (`evening` in `pose.ts`) keeps pieces together.
  Strings must go through the same field or they kink.
- Holding the hips' fabric rigid made skin poke through the camisole briefs.
  Only the strip between the legs is held.
- Skin still comes through at the crotch from the skinning itself. It is painted
  as fabric underneath, so it cannot show as skin.

## Still weak

- Under the bust of a turned camisole there is a faint crease, and a slight
  shading band crosses briefs with the weight on one leg.
- The paint under posed bottoms is plain: it does not repeat lace or artwork.

- Bras, the sports top and the shorts are still painted on the skin, so their
  edges share the limit that spoiled the first bikinis.
- On smaller sizes the outer edge of a triangle has a slight S-bend.
- Fabric has no thickness and shows every contour under it. No gathers, braid,
  beads or charms.
- A bikini takes about a second longer to appear than a bra (measured in a cloud
  container, not on a phone).
- The sports style flattens large breasts only modestly. On small sizes the bra
  styles differ more in cut than in shape. A faint peak can show at the nipple.
- 42J and 44J with the Narrow preset still cross slightly in some styles.
- - Bottoms are one sheet now (2026-12-29). Between the legs it is a strip 4.4 cm wide (bikini)
  or 7.2 cm (briefs), as a real gusset is, so from behind a short tab of fabric shows
  between the cheeks where the old pointed back ended in a point. A narrower strip would
  not be a believable gusset to cut and sew. The briefs' front leg line has a soft bump
  at the hip, from the body's own hull.
- Designs may be made and shipped one day: draw them as patterns that could be cut and
  sewn (real gusset, hem and elastic widths), not only as shapes that render well.
- Lace is a flat printed net: no open holes, scallops or raised pattern.
- Lingerie takes two to five seconds to appear (cloud container, not a phone).
- Large cups are an extrapolation of the source data
  ([shape checks](shape-checks.md)).

## Sets from the owner's screenshots (2026-12-30)

- Ruched, Bound, Thong and Cross are the triangle top with another bottom (`RUCHED_ONE`, `BOUND_ONE`,
  `THONG_ONE` in `one-piece.ts`), and for Cross strings that run to the far side of the neck.
  Their flats are in `docs/img/drafts-flat.png`.
- Fitted so far: shape only. Not drawn on the body: gathers, a second colour for binding, rings,
  charms, prints. The leg line is higher than the plain bikini's but not as high as in the references.
- Not fitted yet: the lace bra with cutout, the garter skirt, the twist bandeau with keyhole (SEL-57 to SEL-59).
- A thong bottom's narrow strip passed `node scripts/check_bra.ts thong`: nothing bare, and only the three known crossings.

## Judging the look

- Passing tests have missed bad results more than once. Render and look.
- Look close up, from the front, three-quarter and side. Full-body thumbnails hid
  ledges and gaps that were obvious close up.
- Check the smallest and largest sizes and heavy sag, not only the middle.
- Time a change that casts rays or runs the simulation, on a large size.

## Moving tissue

- Tilting gravity by the chest's lean moves a breast very little: the soft body hangs
  about 1.7 cm in all between upright and bent over 90 degrees. A visible hang needs
  softer tissue, not a stronger lean. A bra's grip was the cups' shape: with a fixed
  cup the sports bra left under 1 cm of travel at any size, so the cups give (`GIVE`).

- A deep, slow crouch is a gentle landing: it barely moved the breasts. A short
  jolt at touchdown gives the bounce, but past 16 m/s² a 38G folds through itself.
- A bikini does not hold the breast like a bra: stiffness and held cups follow
  `hold` in `styles.ts`, or a triangle looked as still as a sports bra.
- The resting stiffness is too soft for a jump: it draws large breasts into long
  drooping shapes. Motion has its own stiffness (`bounce.ts`).
- What is rebuilt per frame is slow; a loop only needs building once.
- A walk with the hips a few cm low reads as creeping: measure the knee of the
  standing leg.
- Chromium in headless mode draws in software (about 22 frames a second for a
  loop) unless started with `--enable-features=Vulkan --use-angle=vulkan
  --disable-vulkan-surface`, which reaches the graphics card. Check the
  renderer name before trusting a frame rate.

## Leftovers
- Painted bra strap and band edges wobble by about 1.5 mm at three-quarter view, because the edge is measured on
  the skin's own ripples. Smoothing x and y of the vertices (Laplacian, 6 to 8 rounds) made the band edge worse
  and left the straps wobbly. The real fix is straps and band as fabric strips, as the bikinis are.
- A `node_modules` symlink once got committed (PR #40) because `.gitignore` said `node_modules/`, which does not
  match a symlink. It now says `node_modules`.

### Higher cuts and smaller triangles (2026-12-31)
- A bottom's leg line on the body follows the flat: the cut must climb to the hip corner (waist half-width 12 to 15 cm) and sweep in steeply. Narrowing the strip alone changes nothing from the front.
- A thong strip narrower than 3.6 cm (the test's middle band is 1.8 cm each side) leaves the crotch bare; the strip is 4.2 cm.
- `Bikini.small` shrinks a triangle's reach and height, but the cup cannot get much smaller: the 3.5 cm covered circle round each nipple sets its width (about 8 cm each side on a 34B). Only a smaller `ALWAYS_COVERED` would shrink it further, and that is the owner's call.
- The four new sets cover 2.8 cm round each nipple (`Style.covered`; the rest keep `ALWAYS_COVERED`, 3.5 cm). Tests and `check_bra` use `marginOf(style)`. The cups shrank only about 10%: their width follows the covered circle and the breast's curve.

### Prints, gathers and rings (2026-12-31)
- The second colour ("Strings and edges") already coloured the strings and bound edges; it is also the ink of a print. Prints are made in the fabric shader (`PATTERN` in `garment.ts`) from the body-at-rest position, so they do not swim when posed. Only fabric sets take them; a painted bra takes artwork.
- Gathers are a shader ripple on the bottom of a style marked `ruched`, not geometry. They read faintly from the front.
- Gold rings (`Bikini.rings`, `Drape.rings`) lie on the fabric where a string meets it; the thong set has them.

### Twist bandeau, lace underwire, lace garter set, crochet (2026-12-31)
- Twist bandeau: the bandeau wrap, pinched in height at the centre front, with an opening whose edge is bound. The opening is cut in grid space (`mesh`'s `skip`), so it follows the sheet. It sits between the breasts, never near a nipple.
- Underwire and garter sets (`fit-lingerie.ts`): round lace cups with a scalloped edge, a solid band with an opening at each side (both sides, the reference shows one), double halter strings from `halterString`. The garter set adds a waistband, a flared lace skirt (lift grows with depth, hem just above the crotch, not to mid-thigh) and two garter strings per thigh ending in gold clip rings, over solid briefs.
- The crochet set is the small triangle with a gold bar at the middle of the string under the bust; the bound set has a bead there. Both are `Drape.rings` entries with a `kind`.
- Named colourways: the palette grew to 14 (new colours go on the end; share links hold an index) and `LOOKS` in styles.ts gives each draft-based set a "Look" picker. Not done: the embroidery on the lace, the wire channel.

## SEL-55: the lace set against the reference (2027-01-02)

- Underwire cups are lower (dome 0.72 of the way to the nipple line, was 0.86), and the band has one cutout, as in the reference, not two.
- The garter straps hang from the skirt at the outer thigh (angles 1.25 and 1.95 from the front), 15 cm below the waistband's lower edge, not in front of the legs. The skirt hem is 1.2 cm below the crotch line.
- Still different from the reference: the skirt is a flare, not ruffled shorts; the straps are thin cords, not 1 cm elastic; clips are rings; no lace embroidery or wire channel.
