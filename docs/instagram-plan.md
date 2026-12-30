# Instagram campaign plan (P1)

Status: decided by the owner (2026-12-30); see "Decisions" at the end. **Nothing is posted, scheduled or paid for
before the public launch** and the owner's say. This is a plan on paper: no account
has been made, no tool signed up to, no money spent.

## What Selesa is, for a post

A free browser tool that shows what a breast size and shape can look like on a body, in
garments you can try: bras, bikinis, lingerie. Designers can put their own artwork on
garments. It is an illustration, not fitting or medical advice, and that line goes on
anything we make.

## Audience

1. **Women exploring their own shape** (the tool's own audience): unsure of their size,
   frustrated by "one shape fits all" sizing, curious how a style sits on a larger or smaller
   cup, or on a sagging or asymmetric chest. Tone: calm, warm, plain. No "fix" language.
2. **Small apparel designers and makers** (the later audience, for D1/D2 and the showcase):
   indie lingerie and swim labels who want to see artwork on real proportions before they
   sew. Tone: practical, craft-first.
3. **Not the audience:** anyone under 18 (the tool is adults only; see "Rules we hold
   ourselves to").

## What Meta allows, and what it means for us

Read from Meta's own pages on 2026-12-30; the wording changes, so check again before
launch.

- **Ads are stricter than posts.** Meta's ad standards say ads must not show nudity or
  people in sexually suggestive positions, and that imagery focused on individual body
  parts, including the female breast, is restricted ([adult nudity and sexual activity,
  ad standards](https://transparency.meta.com/policies/ad-standards/objectionable-content/adult-nudity-and-sexual-activity/)).
  Photorealistic imagery of such body parts should be targeted to adults only.
- **Lingerie, swimwear and undergarments are allowed in ads** as long as they do not break
  the adult-nudity policy ([health and wellness](https://transparency.meta.com/policies/ad-standards/restricted-goods-services/health-wellness)).
- **Body image.** Ads may not try to make people feel bad about their bodies to sell something,
  and may not show close-ups of a body area or before-and-after "transformations"
  ([personal health and appearance](https://transparency.meta.com/policies/ad-standards/objectionable-content/personal-health-and-appearance)).
  We make no weight-loss, cosmetic or "enhancement" claims, so we stay clear, but a
  "before and after" of a size slider would look like one and is out.
- **Reach, not removal, is the usual problem.** Lingerie and swimwear brands report posts
  being not recommended to non-followers, and trouble getting ads approved
  ([Fox News on the algorithm](https://www.foxnews.com/lifestyle/lingerie-swimwear-company-instagram-algorithm-inappropriate-concerns.amp),
  [SmartCompany on brands affected](https://www.smartcompany.com.au/marketing/social-media/meta-instagram-tiktok-shadow-banning-brands-chouchou-intimates/)).
  Plan for low organic reach from non-followers and do not rely on Explore or Reels
  recommendations. Instagram's Account Status page shows real restrictions; third-party
  "shadowban checkers" are not reliable.
- **We could not confirm** the current Instagram-specific wording for swimwear in ordinary
  (unpaid) posts. The owner or a person with an Instagram business account should read the
  Community Guidelines and the Recommendation Guidelines before launch.

### How our material fits

Our pictures are 3D illustrations of a clothed figure, which is on the safe side of
these rules, but a plan should not lean on that:

- Always the **whole figure**, front, three-quarter, side or back. No crop that is "just the
  chest". The Save pictures sheet is already a whole-figure, four-angle layout.
- **Clothed only.** The unclothed view and nipple detail never appear in anything we post
  (also a project rule).
- Focus on **garment, artwork, colour and shape**, not on the body part.
- No celebrity or real-person photos, and no photos of real customers (the repo is public
  and uploads are private until there is moderation).
- Text says "illustration only, not fitting or medical advice".

## Rules we hold ourselves to

- Adults only: no content that suggests minors, no school or teen hashtags, and ads (if ever
  run) targeted at 18+ only.
- Every design shown is our own, with an `ASSETS.md` licence row. Any outside artwork needs its maker's written yes.
- No claim that the tool measures, fits, diagnoses or recommends anything medical.
- Shapes shown cover the range of sizes and tones the tool supports, including large cups,
  sagging and asymmetry, shown as ordinary, never as a flaw.
- Respond kindly and delete nothing without reason; no engagement bait, no giveaways that
  need personal measurements.

## Content pillars

| Pillar | What it shows | Source in the product |
|---|---|---|
| Same garment, different bodies | One design across 30A to 44J and ten skin tones | Gallery, size sheets, `Save pictures` |
| Runway | The catwalk clip: stop, pose, turn, back | `/show.html`, `node scripts/render_runway.ts` |
| Design spotlight | Our own garment with artwork placed on cups, band and straps | D1 placement |
| How it works | Short explainers: how a size becomes a shape, what "sag" means in the tool | Docs: size-reach, shape notes |
| Behind the build | Process shots of pattern pieces, flat drawings, fit tests | `draw_bottoms`, `draw_lingerie`, gallery flats |

## Formats and cadence

- **Feed carousels** (3 to 5 whole-figure images or flats): the main format. They survive
  recommendation limits better than relying on Reels for discovery.
- **Reels** (15 to 30 s): the runway clip and short "same design, five bodies" loops.
  Cap at one a week; check Reels against other formats in Insights before doing more.
- **Stories:** polls on colours and designs; link sticker to the tool.
- **Cadence:** three posts a week for the first eight weeks, then review. A small account
  does better with a steady, modest rhythm than a burst.

## First eight weeks (once the owner says go)

| Week | Focus | Posts |
|---|---|---|
| 1 | Launch | What it is (carousel); runway Reel; how to try it (Story) |
| 2 | Range | "One garment, six bodies" carousel; tones carousel; poll |
| 3 | Our designs | New garments from the Selesa range; D1 artwork demo Reel; how a garment is made |
| 4 | How it works | Size to shape explainer; what the sag slider does; Q&A Story |
| 5 | Design spotlight | One of our garments on three bodies, with artwork variants |
| 6 | Runway 2 | A new cast; behind the pattern |
| 7 | Community | Answers to the most asked questions; poll on next garment |
| 8 | Review | Numbers, what to stop, what to double |

## Measures

Link clicks to the tool, saves and shares per post, follower growth that comes from
non-followers (Insights), sign-ups to accounts and saved looks (server counts, no third-party
analytics: the privacy text says there are none). A restriction notice in Account Status is a
stop-and-read event, not something to work around.

## Accounts, tools and cost

- Posts go on the owner's coding/software account (decision 1), not a new one. Keep it a
  business or creator account with two-factor on. Two-factor on. Passwords never
  go in chat or files (they live with the owner).
- Nothing needs paying for. Paid ads are out of scope for now (decision 3); growth is
  organic. Their category rules above are stricter than for posts, so revisit only if the
  owner changes this.
- Scheduling and analytics: Meta's own tools are enough.

## Risks

| Risk | Handling |
|---|---|
| Reach limited as lingerie or swimwear | Carousels and Stories to followers, email or link in bio, followers sharing |
| A post is removed or flagged as adult | Appeal through the app; keep whole-figure, clothed, garment-first imagery |
| Accusations of promoting body ideals | Show a range of sizes as ordinary; no "ideal", no before and after |
| Designer artwork used without consent | Written yes per design; remove on request |
| Under-18 reach | Adults-only wording; if ads, 18+ targeting; no youth hashtags |

## Decisions

Made by the owner on 2026-12-30.

1. **Account:** posts go on the owner's existing coding/software account. A restriction on
   lingerie or swimwear content would hit that account too, so keep the content tasteful and
   clothed, and read Account Status after every post. Revisit a separate account if reach
   or standing suffers.
2. **Designers:** Selesa-only content, no external designers. The range has to be good and
   large enough to carry the feed alone (tracked on the board). Later: a loop where an
   agent finds real bikini and lingerie references online and designs new garments inspired
   by them. References stay look-only and outside the repo, and designs must stay realistic
   and manufacturable.
3. **Paid ads:** not in scope. Organic growth only.
4. **Launch post:** the runway clip.
