import { showStartError, startApp } from "./app.ts";
import { projection, ribcageShape } from "./model/measure.ts";
import { parseSize, sizeLabel, type System } from "./model/sizes.ts";
import { solve } from "./model/solver.ts";

const form = document.querySelector<HTMLFormElement>("#controls")!;
const result = document.querySelector<HTMLOutputElement>("#result")!;

async function start() {
  const { model, viewer } = await startApp();
  viewer.view(0, 0, 3.9);

  const update = () => {
    const want = { underbust: Number(form.underbust.value), bust: Number(form.bust.value) };
    const { shape, girths, volume, reached, positions } = solve(model, want);
    const out = projection(model, positions, model.blend(ribcageShape(shape)));
    viewer.show(positions);
    const system = form.system.value as System;
    const size = sizeLabel(want.underbust, want.bust, system);
    form.size.value = size ?? "";
    result.textContent =
      (size ? `Size ${size} (${system})\n` : "") +
      `Model underbust ${girths.underbust.toFixed(1)} cm\nModel bust ${girths.bust.toFixed(1)} cm` +
      `\nDifference ${(girths.bust - girths.underbust).toFixed(1)} cm\nProjection ${out.toFixed(1)} cm\nVolume ${volume.got.toFixed(0)} ml each` +
      (reached ? "" : "\nThis size is out of reach. Showing the closest shape.");
    result.dataset.underbust = String(girths.underbust);
    result.dataset.bust = String(girths.bust);
    result.dataset.volume = String(volume.got);
  };
  // A typed size fills the two measurements; editing those relabels the size on Show.
  const readSize = () => {
    const system = form.system.value as System;
    const measurements = parseSize(form.size.value, system);
    form.size.setCustomValidity(measurements || !form.size.value ? "" : `Enter a ${system} size such as 32A or 30DD`);
    if (!measurements) return;
    form.underbust.value = measurements.underbust.toFixed(1);
    form.bust.value = measurements.bust.toFixed(1);
  };
  form.size.addEventListener("input", readSize);
  // Changing system keeps the body and renames its size.
  form.system.addEventListener("change", () => {
    form.size.value = sizeLabel(Number(form.underbust.value), Number(form.bust.value), form.system.value as System) ?? "";
    form.size.setCustomValidity("");
    update();
  });
  for (const field of [form.underbust, form.bust]) {
    field.addEventListener("input", () => {
      form.size.value = "";
      form.size.setCustomValidity("");
    });
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (form.reportValidity()) update();
  });
  update();
  Object.assign(window, { selesa: { view: viewer.view } });
}

start().catch(showStartError(result));
