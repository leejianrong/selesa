/**
 * Draws the draft garments (src/model/drafts.ts) laid flat in each colourway, with a 5 cm rule and
 * the construction notes, to docs/img/drafts-flat.png (or the path given). For the owner to approve.
 * --compare puts each reference picture beside its flat and writes to ~/selesa-references (never the repo).
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright";
import { DRAFTS, draftProblems, type Colourway, type Draft, type DraftSide, type Extra } from "../src/model/drafts.ts";
import { outline, type Point } from "../src/model/patterns.ts";

const compare = process.argv.includes("--compare");
const refs = `${homedir()}/selesa-references`;
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const out = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? (compare ? `${refs}/garments/compare.png` : "docs/img/drafts-flat.png");
const BACKGROUND = "#b9b4c2";

/** Fills for lace and each print, in centimetres. */
const fills = (id: string, { fabric, trim, print }: Colourway) => `
  <pattern id="${id}-lace" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="${fabric}" opacity="0.22"/>
    <path d="M0 0 L2 2 M2 0 L0 2" stroke="${fabric}" stroke-width="0.12"/><circle cx="1" cy="1" r="0.45" fill="none" stroke="${fabric}" stroke-width="0.18"/></pattern>
  <pattern id="${id}-print" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="${fabric}"/>${{
    stripe: `<rect y="0.3" width="3" height="0.9" fill="${trim}"/><rect y="1.8" width="3" height="0.9" fill="${trim}"/>`,
    gingham: `<rect y="0" width="3" height="1.5" fill="${trim}" opacity="0.45"/><rect x="0" width="1.5" height="3" fill="${trim}" opacity="0.45"/>`,
    dots: `<circle cx="0.75" cy="0.75" r="0.38" fill="${trim}"/><circle cx="2.25" cy="2.25" r="0.38" fill="${trim}"/>`,
    flower: [0, 72, 144, 216, 288].map((a) => `<ellipse cx="1.5" cy="0.9" rx="0.32" ry="0.55" fill="${trim}" transform="rotate(${a} 1.5 1.5)"/>`).join("") + `<circle cx="1.5" cy="1.5" r="0.25" fill="#ffd54a"/>`,
    leopard: `<path d="M0.4 0.6 q0.7 -0.5 1.1 0.2 q-0.6 0.4 -1.1 -0.2 M1.9 1.9 q0.8 -0.4 1 0.4 q-0.6 0.4 -1 -0.4" fill="none" stroke="${trim}" stroke-width="0.32"/>`,
    knit: `<path d="M0 0.75 l0.75 -0.5 l0.75 0.5 l0.75 -0.5 l0.75 0.5 M0 2.25 l0.75 -0.5 l0.75 0.5 l0.75 -0.5 l0.75 0.5" fill="none" stroke="${trim}" stroke-width="0.4"/>`,
  }[print ?? "stripe"]}</pattern>`;

/** A bow with two loops and two tails, hanging from a knot. */
const bow = ([x, y]: Point) => `<path d="M ${x} ${y} c -2.6 -2.4 -3.6 1.6 0 0 c 2.6 -2.4 3.6 1.6 0 0 M ${x} ${y} q -0.3 2 -1.3 4.5 M ${x} ${y} q 0.4 2.2 1.1 5"/><circle cx="${x}" cy="${y}" r="0.45"/>`;
const extra = ({ kind, at: [x, y] }: Extra, trim: string) => ({
  ring: `<circle cx="${x}" cy="${y}" r="1" fill="none" stroke="#c9c3cf" stroke-width="0.38"/>`,
  bow: bow([x, y]),
  charm: `<path d="M ${x} ${y} v 1.2" stroke="#c9a14a"/><circle cx="${x}" cy="${y + 1.8}" r="0.6" fill="#c9a14a" stroke="none"/>`,
  bar: `<rect x="${x - 1.4}" y="${y - 0.35}" width="2.8" height="0.7" rx="0.35" fill="#d9b24a" stroke="none"/>`,
  bead: `<circle cx="${x}" cy="${y}" r="0.55" fill="${trim}" stroke="#fff" stroke-width="0.15"/>`,
}[kind]);

const figure = (label: string, side: DraftSide, way: Colourway, id: string) => {
  const ys = [...side.pieces.flatMap((p) => p.corners), ...side.straps.flat()].map(([, y]) => y);
  const [top, height] = [Math.min(...ys) - 3, Math.max(...ys) - Math.min(...ys) + 12];
  const { fabric, trim, print } = way;
  const edge = print ? trim : fabric;
  return `<figure><svg viewBox="-23 ${top} 46 ${height}" width="230" height="${height * 5}"><defs>${fills(id, way)}</defs>
    <g stroke="${trim}" fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${side.straps.map((l) => `<path stroke-width="${side.cord ?? 0.5}" d="M ${l.join(" L ")}"/>`).join("")}
    ${side.pieces.map((p) => `<path stroke-width="${p.bind ? 0.9 : 0.3}" stroke="${p.bind ? trim : edge}" d="${outline(p)}"
        fill="${p.hole ? BACKGROUND : p.sheer ? `url(#${id}-lace)` : print ? `url(#${id}-print)` : fabric}"/>
      ${(p.gather ?? []).map((g) => `<path d="M ${g.join(" L ")}" stroke="#000" stroke-opacity="0.3" stroke-width="0.2"/>`).join("")}`).join("")}
    ${(side.extras ?? []).map((e) => extra(e, trim)).join("")}</g>
    <path d="M -23 ${top + height - 1.5} h 5" stroke="#555" stroke-width="0.3"/><text x="-23" y="${top + height - 2.2}" font-size="1.6" fill="#555">5 cm</text>
    </svg><figcaption>${label}</figcaption></figure>`;
};

const picture = (d: Draft) => compare && d.reference
  ? d.reference.map((r) => `<figure><img height="360" src="data:image/png;base64,${readFileSync(`${refs}/${r}`).toString("base64")}"><figcaption>Reference</figcaption></figure>`).join("") : "";

const rows = DRAFTS.filter((d) => !only || d.id === only).flatMap((d, i) => {
  const problems = draftProblems(d);
  return [`<h2>${d.label}</h2><div>${picture(d)}<ul>${d.construction.map((c) => `<li>${c}</li>`).join("")}${problems.map((p) => `<li class="bad">Check: ${p}</li>`).join("")}</ul></div>
    <div class="ways">${d.colourways.map((w, j) => `<section><h3>${w.name}</h3>${figure("Front", d.front, w, `d${i}-${j}-f`)}${d.back ? figure("Back", d.back, w, `d${i}-${j}-b`) : ""}</section>`).join("")}</div>`];
});

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1620, height: 100 }, deviceScaleFactor: 1.5 });
await page.setContent(`<style>body{margin:0;padding:16px;background:${BACKGROUND};font:14px sans-serif}h2{font-size:17px;margin:22px 0 4px;border-top:2px solid #bbb;padding-top:10px}h3{font-size:13px;margin:0}
  div{display:flex;gap:24px;align-items:flex-start}.ways{flex-wrap:wrap;gap:10px 30px}section{display:flex;flex-direction:column}section{margin-bottom:8px}
  section>figure+figure{margin-left:0}figure{margin:0;text-align:center;display:inline-block}section{flex-direction:row;flex-wrap:wrap;width:500px;gap:0 12px}section h3{width:100%}
  ul{font-size:12px;max-width:420px}.bad{color:#a00}</style>${rows.join("")}`);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
