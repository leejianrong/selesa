/** Renders sizes against sag levels, clothed, to docs/img/sag-sheet.png. */
import { mkdirSync } from "node:fs";
import { openApp } from "./serve.ts";

const { page, errors, close } = await openApp({ width: 900, height: 900 });
await page.addStyleTag({ content: "form { opacity: 0 }" });
await page.click("summary:text-is('Breast shape')");
await page.click("summary:text-is('Left and right')");

const set = (values: Record<string, string>) => page.evaluate((entries) => {
  for (const [name, value] of entries) {
    const input = document.querySelector<HTMLInputElement>(`[name=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
}, Object.entries(values));

async function shot(label: string, angle: number) {
  await page.waitForTimeout(400); // sliders are solved after a short pause
  await page.evaluate((a) => (window as any).selesa.view(a, 0.15, 2.1), angle);
  const png = (await page.screenshot({ clip: { x: 250, y: 0, width: 400, height: 450 } })).toString("base64");
  return `<figure><img src="data:image/png;base64,${png}"><figcaption>${label}</figcaption></figure>`;
}

const cells: string[] = [];
for (const [band, cup] of [["30", "D"], ["34", "B"], ["34", "D"], ["34", "F"], ["38", "DD"]]) {
  await page.selectOption("[name=band]", band);
  await page.selectOption("[name=cup]", cup);
  for (const angle of [Math.PI / 2.5, Math.PI / 7]) {
    for (const sag of ["0", "0.25", "0.5", "0.7"]) {
      await set({ sag });
      cells.push(await shot(`${band}${cup} sag ${sag}`, angle));
    }
  }
}
await page.selectOption("[name=band]", "34");
await page.selectOption("[name=cup]", "C");
for (const [label, values] of [
  ["even", { sag: "0.3", rightCups: "0", rightSag: "0" }],
  ["right one cup larger", { rightCups: "1" }],
  ["right two cups larger", { rightCups: "2" }],
  ["right sags more", { rightCups: "0", rightSag: "0.5" }],
] as const) {
  await set(values);
  cells.push(await shot(`34C ${label}`, 0));
}

mkdirSync("docs/img", { recursive: true });
await page.setViewportSize({ width: 1200, height: 100 });
await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(4,300px);font:15px sans-serif}
  figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:8px;top:6px}</style>${cells.join("")}`);
await page.screenshot({ path: "docs/img/sag-sheet.png", fullPage: true });
if (errors.length) throw new Error(errors.join("\n"));
await close();
