/**
 * Review sheet for D1 (placing artwork): a test pattern on each part of a garment, moved,
 * turned and mirrored, in the real app (so always clothed). Not for the repo.
 *   node scripts/render_artwork.ts <style> <out.png>      style: soft, triangle, bralette, camisole, ...
 */
import { openApp } from "./serve.ts";

const [name = "soft", out = "artwork.png"] = process.argv.slice(2);
const { page, errors, close } = await openApp({ width: 900, height: 900 });
await page.waitForSelector("#result[data-bust]");
await page.check("[name=bra]");
await page.selectOption("[name=braStyle]", name);
await page.waitForSelector(`#result[data-worn=${name}]`, { timeout: 60_000 });
await page.addStyleTag({ content: "form, #panel { opacity: 0 }" });
await page.waitForTimeout(500);
const L = (o: object = {}) => ({ size: 6, repeat: false, x: 0, y: 0, turn: 0, mirror: false, ...o });
const setups: [string, [string, object][]][] = [
  ["1 cups, as placed", [["cups", L()]]],
  ["2 cups moved up and turned", [["cups", L({ x: 1, y: 3, turn: 30 })]]],
  ["3 cups turned and mirrored", [["cups", L({ turn: 30, mirror: true })]]],
  ["4 cups, band and straps", [["cups", L()], ["band", L({ size: 4, repeat: true })], ["straps", L({ size: 2, repeat: true })]]],
];
const cells: string[] = [];
for (const [label, parts] of setups) {
  await page.evaluate(async ([parts]) => {
    const app = (window as any).selesa;
    // An arrow with a tick to its right: it shows a turn and a mirror at once.
    const make = (disc: string, ink: string) => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const g = c.getContext("2d")!;
      g.fillStyle = disc;
      g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
      g.fillStyle = ink;
      g.beginPath(); g.moveTo(128, 24); g.lineTo(200, 120); g.lineTo(150, 120); g.lineTo(150, 232); g.lineTo(106, 232); g.lineTo(106, 120); g.lineTo(56, 120); g.fill();
      g.fillRect(120, 150, 110, 20);
      return c.toDataURL();
    };
    const art: Record<string, string> = { cups: make("#fff", "#c81e3c"), band: make("#ffe678", "#143ca0"), straps: make("#c8ffc8", "#781478") };
    for (const p of ["all", "cups", "band", "straps"]) await app.setArtwork(null, p);
    for (const [part, layout] of parts as [string, object][]) { await app.setArtwork(art[part], part); app.setLayout(layout, part); }
    app.view(0.35, 0.25, 2.2);
  }, [parts] as const);
  await page.waitForTimeout(300);
  const png = (await page.screenshot({ clip: { x: 200, y: 150, width: 500, height: 560 } })).toString("base64");
  cells.push(`<figure><img src="data:image/png;base64,${png}"><figcaption>${label}</figcaption></figure>`);
}
await page.setViewportSize({ width: 1000, height: 100 });
await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(2,500px);font:13px sans-serif}figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:6px;top:4px;color:#222;background:#fffa}</style>${cells.join("")}`);
await page.screenshot({ path: out, fullPage: true });
if (errors.length) throw new Error(errors.join("\n"));
await close();
