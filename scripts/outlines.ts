/** Draws the side profile of every cup on a 34 band into docs/outlines.svg. */
import { writeFileSync } from "node:fs";
import { breastVolume, ribcageShape } from "../src/model/measure.ts";
import { crossSection } from "../src/model/girth.ts";
import { loadModel } from "../src/model/load-node.ts";
import { sizeLabel, sizeToCm, UK_CUPS } from "../src/model/sizes.ts";
import { solve } from "../src/model/solver.ts";
import { subdivider } from "../src/model/subdivide.ts";

const model = loadModel();
const n = model.manifest.landmarks.nipple * 3;
const fine = subdivider(model.torso, model.manifest.vertexCount);
const [WIDTH, HEIGHT, PX, COLUMNS] = [300, 320, 700, 5];

const panels = UK_CUPS.map((cup, index) => {
  const size = sizeToCm(34, cup);
  const { positions, shape } = solve(model, size);
  const { points, segments } = crossSection(fine.apply(positions, 3), fine.triangles, 0, positions[n]);
  // Front to the right. The back is lined up so that growth reads left to right.
  const back = Math.min(...[...points.values()].map((p) => p[1]));
  const place = ([y, z]: [number, number]) => `${(15 + (z - back) * PX).toFixed(1)} ${(HEIGHT * 0.45 - (y - model.base[n + 1]) * PX).toFixed(1)}`;
  const d = segments.map((s) => "M" + s.map((k) => place(points.get(k)!)).join("L")).join("");
  const us = sizeLabel(size.underbust, size.bust, "US");
  return `<svg x="${(index % COLUMNS) * WIDTH}" y="${Math.floor(index / COLUMNS) * HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
<path d="${d}" stroke="#2a78d6" stroke-width="1.8" fill="none"/>
<text x="10" y="22">UK 34${cup} · US ${us}</text><text x="10" y="42" fill="#666">${breastVolume(model, positions, model.blend(ribcageShape(shape))).toFixed(0)} ml each</text></svg>`;
});

const rows = Math.ceil(panels.length / COLUMNS);
writeFileSync(new URL("../docs/outlines.svg", import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH * COLUMNS}" height="${HEIGHT * rows}" font-family="sans-serif" font-size="15">
<rect width="100%" height="100%" fill="white"/>
${panels.join("\n")}
</svg>
`);
