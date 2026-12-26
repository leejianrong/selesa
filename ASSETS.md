# Assets and licences

Every asset shipped or committed needs a row here (PLAN R8). A test
(`tests/assets.test.ts`) fails when one is missing: files under `public/`, test
fixtures, images, models, fonts and media, and runtime dependencies. Name each in
full, in backticks, in the first column. It cannot see third-party code copied into
a source file, so add that row by hand.

| Path | What | Licence | Source |
|---|---|---|---|
| `public/model/body.bin`, `public/model/manifest.json` | Adult female base mesh, shape targets, the `game_engine` skeleton and its skin weights (`rigs/standard`), converted by `scripts/export_assets.py` | CC0-1.0 (MakeHuman data) | https://github.com/naver/anny at `8f35dc2`, `src/anny/data/mpfb2` |
| `tests/fixtures/parity.json` | Sample vertices computed by Anny, for tests | Anny code is Apache-2.0, Copyright (c) 2025 NAVER Corp. | same |
| `src/model/body.ts` | Blending logic ported from Anny | Apache-2.0, Copyright (c) 2025 NAVER Corp. | same, `src/anny/models/phenotype.py` |
| `public/licenses/Apache-2.0.txt` | Licence text for the Anny port | Apache-2.0 | same |
| `public/licenses/three-MIT.txt` | Licence text for three.js | MIT | https://github.com/mrdoob/three.js |
| `public/_headers` | Security headers for Cloudflare Pages | Ours | this repository |
| `docs/img/app.png` | Screenshot of the app | Ours | this repository |
| `docs/outlines.svg` | Breast outlines, drawn by `make outlines` | Ours | this repository |
| `@fontsource-variable/bricolage-grotesque` | Display typeface (dependency) | OFL-1.1 | https://github.com/ateliertriay/bricolage |
| `@fontsource-variable/figtree` | Text typeface (dependency) | OFL-1.1 | https://github.com/erikdkennedy/figtree |
| `public/licenses/bricolage-grotesque-OFL.txt`, `public/licenses/figtree-OFL.txt` | Licence texts for the typefaces | OFL-1.1 | the packages above |
| `hono`, `@hono/node-server` | Web server (dependencies) | MIT | https://github.com/honojs |
| `better-auth` | Accounts and sign-in (dependency) | MIT | https://github.com/better-auth/better-auth |
| `kysely`, `pg`, `better-sqlite3` | Database access (dependencies) | MIT | https://github.com/kysely-org/kysely, https://github.com/brianc/node-postgres, https://github.com/WiseLibs/better-sqlite3 |
| `three` | 3D rendering (dependency) | MIT | https://github.com/mrdoob/three.js |
