/** What both pages share: loading the body, the viewer and the clothing switch. */
import { BodyModel } from "./model/body.ts";
import { clothingCover } from "./model/clothing.ts";
import { createViewer } from "./viewer.ts";

async function fetchModel(path: string) {
  const response = await fetch(import.meta.env.BASE_URL + path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response;
}

export async function loadBody() {
  const [manifest, bin] = await Promise.all([
    fetchModel("model/manifest.json").then((r) => r.json()),
    fetchModel("model/body.bin").then((r) => r.arrayBuffer()),
  ]);
  return { model: new BodyModel(manifest, bin), manifest, bin };
}

export async function startApp() {
  const { model, manifest, bin } = await loadBody();
  const viewer = createViewer(document.querySelector("#view")!, model.triangles, clothingCover(model), model.base, model.manifest.landmarks.nipple, model.manifest.landmarks.underbust);
  // ADR-0003: clothed on every load; removing it takes a confirmation each time.
  const unclothed = document.querySelector<HTMLInputElement>("#unclothed")!;
  unclothed.checked = false;
  unclothed.addEventListener("change", () => {
    if (unclothed.checked) unclothed.checked = confirm("Show the unclothed body? Confirm that you are 18 or older.");
    viewer.setClothed(!unclothed.checked);
  });
  return { model, viewer, data: { manifest, bin } };
}

export function showStartError(output: HTMLElement) {
  return (error: unknown) => {
    console.error(error);
    output.textContent = "Could not start the 3D view. Your browser may not support WebGL.";
  };
}
