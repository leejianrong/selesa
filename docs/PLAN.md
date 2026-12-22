# Selesa: Plan

Status: draft · Milestone: MVP

## Problem

Women cannot easily see what a given size or shape of breast looks like on a
body, their own included. Size labels say little about shape, and product photos
show a narrow range of bodies.

## Solution

A free web page with a 3D female body. Enter your underbust and bust, or pick a
size, then adjust the shape with sliders. Turn the model around, and copy a link
that reproduces it. No account, no upload.

Later milestones add apparel on the model, then selling apparel designed here.

## Users and actors

1. Women exploring their own shape and size. They win any conflict.
2. Apparel designers (after the MVP).

## Scope

**In this milestone.**

- Full female body, one relaxed pose
- Measurement input (underbust, bust, UK cup size; cm or inches)
- Shape sliders: build, height, age (25 and over), firmness, sag, spacing,
  height on chest, projection, upper/lower fullness, left/right difference
- Matte surface, several skin tones, orbit and zoom
- Shareable link; optional nipple detail behind an 18+ confirmation
- Public deployment, phone first

**Out.**

- Apparel, cloth simulation, shop, social campaign (later milestones)
- Photo upload and body scanning (privacy and abuse risk)
- Accounts and any backend
- Genitals, hair, facial editing, posing, male and child bodies
- Medical or fitting advice: the model is an illustration

## Requirements

| ID | Requirement | Status |
|----|-------------|--------|
| R0 | Anyone can see a body with the breast size and shape they describe | Core goal |
| R1 | Underbust and bust on the model match the input within 2 cm | Must-have |
| R2 | Underbust 60 to 110 cm and UK cups AA to J are reachable (to be proven in V1) | Must-have |
| R3 | Shape can be varied independently of size, including sag and asymmetry | Must-have |
| R4 | Full body with adjustable build and height | Must-have |
| R5 | 30 fps or better while rotating on a mid-range phone; shape updates within 200 ms | Must-have |
| R6 | Only adult bodies exist in shipped assets; no personal data collected | Must-have |
| R7 | A shape can be shared by link | Must-have |
| R8 | Every shipped asset is licensed for commercial use | Must-have |

## Shape

| Part | Mechanism | ADR |
|------|-----------|-----|
| S1 | Offline script: MakeHuman base mesh and `.target.gz` files to a compact binary of sparse vertex offsets, adult female only | 0001, 0003 |
| S2 | Browser blends the offsets into one vertex buffer; the multi-factor weighting is ported from Anny | 0002 |
| S3 | Solver: finds the cup and underbust weights whose measured girths match the input | 0004 |
| S4 | Girth measurement: slice the torso at underbust and bust height, take the tape-measure (convex) length | 0004 |
| S5 | Code deformations for sag and left/right difference, applied after blending, limited to the breast region | 0001 |
| S6 | three.js viewer: orbit, matte material, skin tones | 0002 |
| S7 | `BodySpec` to and from a versioned URL fragment | 0002 |

## Affordances

**UI.**

| Affordance | Place | Wires to |
|------------|-------|----------|
| Measurement fields and size picker | Main page | S3 |
| Shape and body sliders | Main page, drawer on phone | S2, S5 |
| 3D view | Main page | S6 |
| Skin tone swatches | Main page | S6 |
| Nipple detail toggle with 18+ confirmation | Settings | S2 |
| Copy link | Main page | S7 |

**Non-UI.**

| Affordance | Kind | Wires to |
|------------|------|----------|
| `BodySpec` store | store | S2, S3, S5, S7 |
| Asset export | command | S1 |

## Implementation decisions

- `BodySpec` is the only state: a schema version and named numbers with fixed
  ranges. The mesh is always derived from it.
- Out-of-range values are clamped and the UI says so. If the solver cannot reach
  a measurement, show the closest result and the actual girths.
- Without WebGL, show a plain explanation instead of a blank canvas.
- Mesh topology and vertex order never change between releases, so garments can
  be fitted to it later.
- An asset licence ledger (`ASSETS.md`) is checked in CI.

## Testing approach

Test at three seams: the export (no child data, topology), `BodySpec` to mesh
(measured girths, parity with Anny) and the page in a real browser. Shape quality
is judged by eye from a fixed set of rendered sizes; that review is manual.

## Assumed defaults

| ID | Assumed | Cost if wrong |
|----|---------|---------------|
| Q3 | MakeHuman data is good enough | Weeks: new base mesh or a 3D artist |
| Q13 | UK cup sizing first | About a day per extra system |
| Q18 | No genitals at all | Small to add a choice; content policy changes |
| Q19 | One fixed pose | Posing needs a rig; days |
| Q20 | No UI framework, Cloudflare Pages | A day or two |

## Open risks

- **Size range.** The base data may stop well short of J cup or look wrong at the
  extremes. V1 measures this.
- **Realism of code-written sag.** It moves vertices without simulating tissue,
  and may look artificial. V3 reveals it; the fallback is a 3D artist.
- **Cup size is not a volume standard.** Brands differ, so label results as an
  illustration.
