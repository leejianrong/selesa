/**
 * Draws the lingerie sets' pieces laid flat, with no body, to
 * docs/img/lingerie-sheet-flat.png (or the path given).
 */
import { chromium } from "playwright";
import { BRIEFS, LINGERIE, type Side } from "../src/model/lingerie.ts";
import { outline } from "../src/model/patterns.ts";

const out = process.argv[2] ?? "docs/img/lingerie-sheet-flat.png";
const colourways = [["Black", "#2b272e"], ["Blush", "#d99a9c"]];

/** Lace: a thin net of the fabric's colour, with a small ring here and there. */
const lace = (id: string, colour: string) => `<pattern id="${id}" width="2" height="2" patternUnits="userSpaceOnUse">
  <rect width="2" height="2" fill="${colour}" opacity="0.22"/>
  <path d="M0 0 L2 2 M2 0 L0 2" stroke="${colour}" stroke-width="0.12" fill="none"/>
  <circle cx="1" cy="1" r="0.45" fill="none" stroke="${colour}" stroke-width="0.18"/></pattern>`;

const drawing = ({ pieces, straps }: Side, colour: string, id: string) => `
  <defs>${lace(id, colour)}</defs>
  <g stroke="${colour}" fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${straps.map((line) => `<path stroke-width="0.7" d="M ${line.join(" L ")}"/>`).join("")}
    ${pieces.map((piece) => `<path stroke-width="0.45" d="${outline(piece)}" fill="${piece.sheer ? `url(#${id})` : colour}"/>`).join("")}
  </g>`;

// Every drawing is to the same scale: 4 px a centimetre.
const figure = (label: string, side: Side, colour: string, id: string) => {
  const ys = [...side.pieces.flatMap((p) => p.corners), ...side.straps.flat()].map(([, y]) => y);
  const [top, height] = [Math.min(...ys) - 2, Math.max(...ys) - Math.min(...ys) + 4];
  return `<figure><svg viewBox="-18 ${top} 36 ${height}" width="180" height="${height * 5}">${drawing(side, colour, id)}</svg><figcaption>${label}</figcaption></figure>`;
};

const rows = LINGERIE.flatMap((set, i) => colourways.map(([name, colour], j) => {
  const parts: [string, Side][] = [["Front", set.front], ["Back", set.back]];
  if (set.label !== "Bodysuit") parts.push(["Briefs, front", BRIEFS.front], ["Briefs, back", BRIEFS.back]);
  return `<h2>${set.label} · ${name}</h2><div>${parts.map(([label, side], k) => figure(label, side, colour, `l${i}-${j}-${k}`)).join("")}</div>`;
}));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 100 }, deviceScaleFactor: 2 });
await page.setContent(`<style>body{margin:0;padding:16px;background:#e9e6ef;font:14px sans-serif}h2{font-size:15px;margin:14px 0 4px}
  div{display:flex;gap:24px;align-items:flex-end}figure{margin:0;text-align:center}</style>${rows.join("")}`);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
