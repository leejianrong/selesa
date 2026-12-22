"""Record Anny's own vertices for random shapes, for tests/parity.test.ts.

Needs `pip install anny` at the commit in scripts/export_assets.py.
Usage: python3 scripts/make_parity_fixtures.py
"""
import json
import random
from pathlib import Path

import anny
import torch

# The app only ever flattens nipples (negative), so only that side is exported.
LOCALS = ["measure-underbust-circ", "nipple-point", "nipple-size"]
MACROS = ["muscle", "weight", "height", "proportions", "cupsize", "firmness"]
BODY_VERTICES = 13380
STRIDE = 37  # a sample of vertices keeps the fixture small

model = anny.Anny(topology="makehuman", local_changes="all", phenotypes="all",
                  phenotype_blendshapes="original").to(dtype=torch.float64)
rng = random.Random(1)
cases = []
for _ in range(20):
    shape = {"age": rng.uniform(25, 90), **{m: rng.random() for m in MACROS},
             "locals": {name: rng.uniform(-1, 0 if name.startswith("nipple") else 1) for name in LOCALS}}
    # The export replaces one broken old/thin/large-cup target, so stay clear of it.
    if shape["muscle"] < 0.5 and shape["weight"] < 0.5:
        shape["cupsize"] *= 0.5
    # Anny's age scale puts "young" (25) at 2/3 and "old" (90) at 1.
    phenotypes = {m: shape[m] for m in MACROS} | {"age": 2 / 3 + (shape["age"] - 25) / 65 / 3, "gender": 1.0}
    out = model(phenotype_kwargs=phenotypes,
                local_changes_kwargs={f"{k}-incr": v for k, v in shape["locals"].items()})
    vertices = out["rest_vertices"][0][:BODY_VERTICES:STRIDE]
    cases.append({"shape": shape, "vertices": [round(c, 6) for v in vertices.tolist() for c in v]})

Path("tests/fixtures/parity.json").write_text(json.dumps({"stride": STRIDE, "cases": cases}, separators=(",", ":")) + "\n")
