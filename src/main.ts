import { BodyModel } from "./model/body.ts";
import { parseSize, sizeLabel } from "./model/sizes.ts";
import { solve } from "./model/solver.ts";
import { createViewer } from "./viewer.ts";

const form = document.querySelector<HTMLFormElement>("#controls")!;
const result = document.querySelector<HTMLOutputElement>("#result")!;

async function fetchModel(path: string) {
  const response = await fetch(import.meta.env.BASE_URL + path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response;
}

async function start() {
  const [manifest, bin] = await Promise.all([
    fetchModel("model/manifest.json").then((r) => r.json()),
    fetchModel("model/body.bin").then((r) => r.arrayBuffer()),
  ]);
  const model = new BodyModel(manifest, bin);
  const viewer = createViewer(document.querySelector("#view")!, model.triangles, manifest.vertexCount);
  viewer.view(0, 0, 3.9);

  const update = () => {
    const want = { underbust: Number(form.underbust.value), bust: Number(form.bust.value) };
    const { girths, reached, positions } = solve(model, want);
    viewer.show(positions);
    const size = sizeLabel(want.underbust, want.bust);
    form.size.value = size ?? "";
    result.textContent =
      (size ? `Size ${size} (UK)\n` : "") +
      `Model underbust ${girths.underbust.toFixed(1)} cm\nModel bust ${girths.bust.toFixed(1)} cm` +
      (reached ? "" : "\nThis size is out of reach. Showing the closest shape.");
    result.dataset.underbust = String(girths.underbust);
    result.dataset.bust = String(girths.bust);
  };
  // A typed size fills the two measurements; editing those relabels the size on Show.
  form.size.addEventListener("input", () => {
    const measurements = parseSize(form.size.value);
    form.size.setCustomValidity(measurements || !form.size.value ? "" : "Enter a UK size such as 32A or 30DD");
    if (!measurements) return;
    form.underbust.value = measurements.underbust.toFixed(1);
    form.bust.value = measurements.bust.toFixed(1);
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

start().catch((error) => {
  console.error(error);
  result.textContent = "Could not start the 3D view. Your browser may not support WebGL.";
});
