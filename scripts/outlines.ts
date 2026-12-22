/** Draws cross-sections as line plots into docs/outlines.svg. */
import { writeFileSync } from "node:fs";
import { crossSection } from "../src/model/girth.ts";
import { loadModel } from "../src/model/load-node.ts";
import { sizeToCm } from "../src/model/sizes.ts";
import { solve } from "../src/model/solver.ts";

const model = loadModel();
const { nipple } = model.manifest.landmarks;
const SIZE = 420;
const PX = 900; // pixels per metre
const COLOURS = ["#2a78d6", "#1baf7a", "#eda100", "#e34948", "#4a3aa7"];

function panel(column: number, row: number, title: string, sizes: string[], view: "side" | "top") {
  const paths = sizes.map((size, i) => {
    const [, band, cup] = /(\d+)(\D+)/.exec(size)!;
    const { positions } = solve(model, sizeToCm(Number(band), cup));
    const n = nipple * 3;
    const { points, segments } = view === "side"
      ? crossSection(positions, model.torso, 0, positions[n])
      : crossSection(positions, model.torso, 1, positions[n + 1]);
    // Side view: front to the right, height upwards. Top view: front downwards.
    // Each outline is centred on its own nipple, so heights and depths line up.
    const [y, z] = [positions[n + 1], positions[n + 2]];
    const place = ([a, b]: [number, number]) => view === "side"
      ? [SIZE * 0.68 + (b - z) * PX, SIZE / 2 - (a - y) * PX]
      : [SIZE / 2 + a * PX, SIZE * 0.82 + (b - z) * PX];
    const d = segments.map((s) => "M" + s.map((k) => place(points.get(k)!).map((c) => c.toFixed(1)).join(" ")).join("L")).join("");
    return `<path d="${d}" stroke="${COLOURS[i]}"/><text x="${12 + i * 64}" y="${SIZE - 12}" fill="${COLOURS[i]}">${size}</text>`;
  });
  return `<svg x="${column * SIZE}" y="${row * SIZE}" width="${SIZE}" height="${SIZE}"><text x="12" y="24">${title}</text>${paths.join("")}</svg>`;
}

const cups = ["34AA", "34B", "34DD", "34FF", "34J"];
const bands = ["28D", "32D", "36D", "42D", "48D"];
writeFileSync(new URL("../docs/outlines.svg", import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE * 2}" height="${SIZE * 2}" font-family="sans-serif" font-size="15" fill="none" stroke-width="1.4">
<rect width="100%" height="100%" fill="white"/><g>
<g fill="#222">${panel(0, 0, "Side, through the nipple: cups on a 34 band", cups, "side")}
${panel(1, 0, "Top, at nipple height: cups on a 34 band", cups, "top")}
${panel(0, 1, "Side: D cup across bands", bands, "side")}
${panel(1, 1, "Top: D cup across bands", bands, "top")}</g></g></svg>
`);
