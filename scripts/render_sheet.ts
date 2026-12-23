/** Renders every size, clothed, to docs/img/size-sheet-uk.png and -us.png. */
import { mkdirSync } from "node:fs";
import { BANDS, sizeLabel, sizeToCm, UK_CUPS } from "../src/model/sizes.ts";
import { openApp } from "./serve.ts";

const { page, errors, close } = await openApp({ width: 360, height: 360 });
await page.addStyleTag({ content: "form { display: none }" });
const cells: { uk: string; us: string; png: string }[] = [];
for (const cup of UK_CUPS) {
  for (const band of BANDS) {
    const { underbust, bust } = sizeToCm(band, cup);
    await page.evaluate((size) => {
      const form = document.querySelector("form")!;
      form.size.value = size;
      form.size.dispatchEvent(new Event("input"));
      form.requestSubmit();
      (window as any).selesa.view(Math.PI / 5, 0.33, 1.5);
    }, `${band}${cup}`);
    const png = (await page.screenshot()).toString("base64");
    cells.push({ uk: `${band}${cup}`, us: sizeLabel(underbust, bust, "US")!, png });
  }
}
mkdirSync("docs/img", { recursive: true });
await page.setViewportSize({ width: 220 * BANDS.length, height: 100 });
for (const system of ["uk", "us"] as const) {
  const figures = cells.map((c) => `<figure><img src="data:image/png;base64,${c.png}"><figcaption>${c[system]}</figcaption></figure>`);
  await page.setContent(`<style>body{margin:0;font:15px sans-serif}h1{margin:8px}main{display:grid;grid-template-columns:repeat(${BANDS.length},1fr)}
    figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:8px;top:6px}</style>
    <h1>${system.toUpperCase()} sizes</h1><main>${figures.join("")}</main>`);
  await page.screenshot({ path: `docs/img/size-sheet-${system}.png`, fullPage: true });
}
if (errors.length) throw new Error(errors.join("\n"));
await close();
