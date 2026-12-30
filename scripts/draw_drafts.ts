/**
 * Draws the draft garments (src/model/drafts.ts) laid flat, with a 5 cm rule and the
 * construction notes, to docs/img/drafts-flat.png (or the path given). For the owner to approve.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright";
import { DRAFTS, draftProblems, type Draft } from "../src/model/drafts.ts";
import type { Side } from "../src/model/lingerie.ts";
import { outline } from "../src/model/patterns.ts";

// --compare puts each reference picture beside its flat, and writes to ~/selesa-references (never the repo).
const compare = process.argv.includes("--compare");
const refs = `${homedir()}/selesa-references/garments`;
const out = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? (compare ? `${refs}/compare.png` : "docs/img/drafts-flat.png");
const colourways = [["Black", "#2b272e"], ["Blush", "#d99a9c"]];

const lace = (id: string, colour: string) => `<pattern id="${id}" width="2" height="2" patternUnits="userSpaceOnUse">
  <rect width="2" height="2" fill="${colour}" opacity="0.22"/><path d="M0 0 L2 2 M2 0 L0 2" stroke="${colour}" stroke-width="0.12" fill="none"/>
  <circle cx="1" cy="1" r="0.45" fill="none" stroke="${colour}" stroke-width="0.18"/></pattern>`;

const figure = (label: string, side: Side, colour: string, id: string) => {
  const ys = [...side.pieces.flatMap((p) => p.corners), ...side.straps.flat()].map(([, y]) => y);
  const [top, height] = [Math.min(...ys) - 2, Math.max(...ys) - Math.min(...ys) + 6];
  return `<figure><svg viewBox="-18 ${top} 36 ${height}" width="180" height="${height * 5}"><defs>${lace(id, colour)}</defs>
    <g stroke="${colour}" fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${side.straps.map((l) => `<path stroke-width="0.7" d="M ${l.join(" L ")}"/>`).join("")}
    ${side.pieces.map((p) => `<path stroke-width="0.45" d="${outline(p)}" fill="${p.sheer ? `url(#${id})` : colour}"/>`).join("")}</g>
    <path d="M -17 ${top + height - 1.5} h 5" stroke="#555" stroke-width="0.3"/><text x="-17" y="${top + height - 2.2}" font-size="1.6" fill="#555">5 cm</text>
    </svg><figcaption>${label}</figcaption></figure>`;
};

const rows = DRAFTS.flatMap((d: Draft, i) => {
  const problems = draftProblems(d);
  const picture = compare && d.reference
    ? `<figure><img height="330" src="data:image/jpeg;base64,${readFileSync(`${refs}/images/${d.reference}`).toString("base64")}"><figcaption>Reference</figcaption></figure>` : "";
  return colourways.map(([name, colour], j) => `<h2>${d.label} · ${name}</h2><div>${picture}
    ${[["Front", d.front], ...(d.back ? [["Back", d.back]] : [])].map(([l, s], k) => figure(l as string, s as Side, colour, `d${i}-${j}-${k}`)).join("")}
    <ul>${d.construction.map((c) => `<li>${c}</li>`).join("")}${problems.map((p) => `<li class="bad">Check: ${p}</li>`).join("")}</ul></div>`);
});

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 100 }, deviceScaleFactor: 2 });
await page.setContent(`<style>body{margin:0;padding:16px;background:#e9e6ef;font:14px sans-serif}h2{font-size:15px;margin:14px 0 4px}
  div{display:flex;gap:24px;align-items:flex-end}figure{margin:0;text-align:center}ul{font-size:12px;max-width:320px}.bad{color:#a00}</style>${rows.join("")}`);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
