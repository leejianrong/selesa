# Assets and licences

Every third-party asset shipped or committed needs a row here (PLAN R8).

| Path | What | Licence | Source |
|---|---|---|---|
| `public/model/body.bin`, `manifest.json` | Adult female base mesh and shape targets, converted by `scripts/export_assets.py` | CC0-1.0 (MakeHuman data) | https://github.com/naver/anny at `8f35dc2`, `src/anny/data/mpfb2` |
| `tests/fixtures/parity.json` | Sample vertices computed by Anny, for tests | Anny code is Apache-2.0, Copyright (c) 2025 NAVER Corp. | same |
| `src/model/body.ts` | Blending logic ported from Anny | Apache-2.0, Copyright (c) 2025 NAVER Corp. | same, `src/anny/models/phenotype.py` |
| `licenses/Apache-2.0.txt` | Licence text for the Anny port | Apache-2.0 | same |
| three | 3D rendering (dependency) | MIT | https://github.com/mrdoob/three.js |
