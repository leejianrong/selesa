/**
 * Draws the bikinis' pieces laid flat, with no body, to
 * docs/img/bikini-sheet-flat.png (or the path given).
 */
import { chromium } from "playwright";
import { BIKINIS, outline, type Bikini } from "../src/model/patterns.ts";

const out = process.argv[2] ?? "docs/img/bikini-sheet-flat.png";
const colourways = [["Black", "#2b272e", "#2b272e"], ["White, red strings", "#f4f1f5", "#a8323e"]];

/** A bow with two ends, hanging from a knot. */
const tie = ([x, y]: number[]) => `<path d="M ${x} ${y} c -2.6 -2.4 -3.6 1.6 0 0 c 2.6 -2.4 3.6 1.6 0 0
  M ${x} ${y} q -0.3 2 -1.3 4.5 M ${x} ${y} q 0.4 2.2 1.1 5"/><circle cx="${x}" cy="${y}" r="0.45"/>`;

const garment = ({ pieces, strings, ties }: Bikini["top"], fabric: string, trim: string) => `
  <g stroke="${trim}" stroke-width="0.45" fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${strings.map((line) => `<path d="M ${line.join(" L ")}"/>`).join("")}
    ${pieces.map((piece) => `<path d="${outline(piece)}" fill="${fabric}"/>`).join("")}
    <g>${ties.map(tie).join("")}</g>
  </g>`;

const rows = BIKINIS.flatMap((bikini) => colourways.map(([name, fabric, trim]) => `
  <h2>${bikini.label} · ${name}</h2>
  <div>${([["Top", bikini.top, "-24 -18 48 38"], ["Bottom, front", bikini.front, "-20 -7 40 30"], ["Bottom, back", bikini.back, "-22 -7 44 30"]] as const)
    .map(([label, part, box]) => `<figure><svg viewBox="${box}">${garment(part, fabric, trim)}</svg><figcaption>${label}</figcaption></figure>`)
    .join("")}</div>`));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 100 }, deviceScaleFactor: 2 });
await page.setContent(`<style>body{margin:0;padding:16px;background:#e9e6ef;font:14px sans-serif}h2{font-size:15px;margin:12px 0 4px}
  div{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:end}figure{margin:0;text-align:center}svg{width:100%;height:280px}</style>${rows.join("")}`);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
