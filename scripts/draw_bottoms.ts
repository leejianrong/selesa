/**
 * Draws the one-piece bottoms (one-piece.ts) laid flat, with no body, to
 * docs/img/bottoms-flat.png (or the path given).
 */
import { chromium } from "playwright";
import { BIKINI_ONE, BRIEFS_ONE, outlinePoints, type OnePiece } from "../src/model/one-piece.ts";

const out = process.argv[2] ?? "docs/img/bottoms-flat.png";
const colourways = [["Black", "#2b272e", "#6d5a7a"], ["Blush", "#d99a9c", "#a8575f"]];
const lace = (id: string, colour: string) => `<pattern id="${id}" width="2" height="2" patternUnits="userSpaceOnUse">
  <rect width="2" height="2" fill="#fff" opacity="0.18"/>
  <path d="M0 0 L2 2 M2 0 L0 2" stroke="#fff" stroke-opacity="0.55" stroke-width="0.14" fill="none"/>
  <circle cx="1" cy="1" r="0.45" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="0.2"/></pattern>`;

const figure = (piece: OnePiece, colour: string, trim: string, id: string) => {
  const d = `M ${outlinePoints(piece).map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(" L ")} Z`;
  const [from, to, half] = piece.gusset;
  const strings = piece.strings.flatMap((line) => [1, -1].map((s) => `<path d="M ${line.map(([x, y]) => `${s * x} ${y}`).join(" L ")}" stroke="${trim}" stroke-width="0.5" fill="none" stroke-linecap="round"/>`)).join("");
  return `<figure><svg viewBox="-22 -7 44 60" width="264" height="360">
    <defs>${lace(id, colour)}<clipPath id="c${id}"><path d="${d}"/></clipPath></defs>
    <path d="${d}" fill="${colour}"/>
    ${piece.lace ? `<path d="${d}" fill="${colour}"/>` : ""}${piece.lace ? `<g clip-path="url(#c${id})"><path d="${d}" fill="none" stroke="url(#${id})" stroke-width="${piece.lace * 2}"/>
      <ellipse cx="0" cy="${(from + to) / 2}" rx="${half * 1.5}" ry="${(to - from) / 2 + 3}" fill="${colour}"/></g>` : ""}
    <path d="${d}" fill="none" stroke="${piece.lace ? colour : trim}" stroke-width="${piece.lace ? 0.5 : 0.9}" stroke-linejoin="round"/>
    ${strings}
    <path d="M 0 -4 L 0 51" stroke="#8884" stroke-width="0.15" stroke-dasharray="1 1"/>
    <text x="-21" y="1" font-size="1.7" fill="#777">front waist</text><text x="-21" y="${piece === BRIEFS_ONE ? 49.5 : 45}" font-size="1.7" fill="#777">back waist</text>
    </svg><figcaption>${piece.label}</figcaption></figure>`;
};

const rows = colourways.map(([name, colour, trim], j) =>
  `<h2>${name}</h2><div>${[BRIEFS_ONE, BIKINI_ONE].map((p, i) => figure(p, colour, trim, `o${j}${i}`)).join("")}</div>`);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 700, height: 100 }, deviceScaleFactor: 2 });
await page.setContent(`<style>body{margin:0;padding:16px;background:#e9e6ef;font:14px sans-serif}h2{font-size:15px;margin:10px 0 4px}
  div{display:flex;gap:24px;align-items:flex-end}figure{margin:0;text-align:center}</style>${rows.join("")}`);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
