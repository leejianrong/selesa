/** A person looks at each size and says whether it looks right. Kept in this browser. */
import { showStartError, startApp } from "./app.ts";
import { BANDS, sizeToCm, UK_CUPS } from "./model/sizes.ts";
import { solve } from "./model/solver.ts";

const KEY = "selesa-review";
interface Verdict { verdict: string; note: string }

const form = document.querySelector<HTMLFormElement>("#controls")!;
const result = document.querySelector<HTMLOutputElement>("#result")!;
const select = form.elements.namedItem("size") as HTMLSelectElement;
const note = form.elements.namedItem("note") as HTMLTextAreaElement;
const verdicts: Record<string, Verdict> = JSON.parse(localStorage.getItem(KEY) ?? "{}");

for (const band of BANDS) for (const cup of UK_CUPS) select.add(new Option(`${band}${cup}`));

async function start() {
  const { model, viewer } = await startApp();
  viewer.view(Math.PI / 5, 0.33, 1.7);

  const show = () => {
    const [, band, cup] = /(\d+)(\D+)/.exec(select.value)!;
    viewer.show(solve(model, sizeToCm(Number(band), cup)).positions);
    const saved = verdicts[select.value];
    note.value = saved?.note ?? "";
    result.textContent = `${saved ? `Marked ${saved.verdict}` : "Not marked"}\n${Object.keys(verdicts).length} of ${select.length} reviewed`;
  };
  const step = (by: number) => {
    select.selectedIndex = (select.selectedIndex + by + select.length) % select.length;
    show();
  };
  select.addEventListener("change", show);
  document.querySelector("#previous")!.addEventListener("click", () => step(-1));
  document.querySelector("#next")!.addEventListener("click", () => step(1));
  for (const button of form.querySelectorAll<HTMLButtonElement>("button[value]")) {
    button.addEventListener("click", () => {
      verdicts[select.value] = { verdict: button.value, note: note.value };
      localStorage.setItem(KEY, JSON.stringify(verdicts));
      step(1);
    });
  }
  document.querySelector("#copy")!.addEventListener("click", async () => {
    await navigator.clipboard.writeText(JSON.stringify(verdicts, null, 1));
    result.textContent = `Copied ${Object.keys(verdicts).length} verdicts`;
  });
  show();
}

start().catch(showStartError(result));
