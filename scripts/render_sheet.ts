/** Renders a grid of sizes to docs/img/size-sheet.png for review by eye (slice V1). */
import { mkdirSync } from "node:fs";
import { openApp } from "./serve.ts";

const bands = [24, 28, 32, 36, 40, 42];
const cups = ["AA", "B", "D", "F", "H", "J"];

const { page, errors, close } = await openApp({ width: 500, height: 500 });
await page.addStyleTag({ content: "form { display: none }" });
const cells: string[] = [];
for (const cup of cups) {
  for (const band of bands) {
    await page.evaluate((size) => {
      const form = document.querySelector("form")!;
      form.size.value = size;
      form.size.dispatchEvent(new Event("input"));
      form.requestSubmit();
      (window as any).selesa.view(Math.PI / 5, 0.33, 1.5);
    }, `${band}${cup}`);
    const png = (await page.screenshot()).toString("base64");
    cells.push(`<figure><img src="data:image/png;base64,${png}"><figcaption>${band}${cup}</figcaption></figure>`);
  }
}
await page.setViewportSize({ width: 1500, height: 100 });
await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${bands.length},1fr);font:16px sans-serif}
  figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:8px;top:6px}</style>${cells.join("")}`);
mkdirSync("docs/img", { recursive: true });
await page.screenshot({ path: "docs/img/size-sheet.png", fullPage: true });
if (errors.length) throw new Error(errors.join("\n"));
await close();
