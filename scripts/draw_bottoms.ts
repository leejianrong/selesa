/**
 * Draws the one-piece bottoms (one-piece.ts) laid flat, with no body, to
 * docs/img/bottoms-flat.png (or the path given).
 */
import { chromium } from "playwright";
import { BIKINI_ONE, BRIEFS_ONE, drawn, type OnePiece } from "../src/model/one-piece.ts";

const out = process.argv[2] ?? "docs/img/bottoms-flat.png";
const colourways = [["Black", "#2b272e", "#6d5a7a"], ["Blush", "#d99a9c", "#a8575f"]];
const figure = (piece: OnePiece, colour: string, trim: string, id: string) => `<figure><svg viewBox="-22 -7 44 60" width="264" height="360">
    ${drawn(piece, colour, trim, id)}
    <path d="M 0 -4 L 0 51" stroke="#8884" stroke-width="0.15" stroke-dasharray="1 1"/>
    <text x="-21" y="1" font-size="1.7" fill="#777">front waist</text><text x="-21" y="${piece === BRIEFS_ONE ? 49.5 : 45}" font-size="1.7" fill="#777">back waist</text>
    </svg><figcaption>${piece.label}</figcaption></figure>`;

const rows = colourways.map(([name, colour, trim], j) =>
  `<h2>${name}</h2><div>${[BRIEFS_ONE, BIKINI_ONE].map((p, i) => figure(p, colour, trim, `o${j}${i}`)).join("")}</div>`);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 700, height: 100 }, deviceScaleFactor: 2 });
await page.setContent(`<style>body{margin:0;padding:16px;background:#e9e6ef;font:14px sans-serif}h2{font-size:15px;margin:10px 0 4px}
  div{display:flex;gap:24px;align-items:flex-end}figure{margin:0;text-align:center}</style>${rows.join("")}`);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
