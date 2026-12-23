import { showStartError, startApp } from "./app.ts";
import { AGE_MIN, defaultShape, type Shape } from "./model/body.ts";
import { NEUTRAL_FORM, type Form } from "./model/breast.ts";
import { projection, ribcageShape } from "./model/measure.ts";
import { BANDS, BUST_CM, clampCm, CM_PER_INCH, sizeLabel, sizeToCm, type System, UK_CUPS, UNDERBUST_CM, US_CUPS } from "./model/sizes.ts";
import { EXTENDED, solve } from "./model/solver.ts";

const TONES = ["#f1d3bd", "#e3b89b", "#c99a80", "#a8765a", "#7d5139", "#553526"];

const form = document.querySelector<HTMLFormElement>("#controls")!;
const result = document.querySelector<HTMLOutputElement>("#result")!;
const field = <T extends HTMLElement = HTMLInputElement>(name: string) => form.elements.namedItem(name) as unknown as T;
const system = field<HTMLSelectElement>("system");
const band = field<HTMLSelectElement>("band");
const cup = field<HTMLSelectElement>("cup");
const unit = field<HTMLSelectElement>("unit");
const underbust = field("underbust");
const bust = field("bust");

/** The measurements in cm are the state; the fields only show them. */
let want = sizeToCm(34, "C");
let note = "";

const perCm = () => (unit.value === "in" ? 1 / CM_PER_INCH : 1);

function showFields() {
  underbust.value = (want.underbust * perCm()).toFixed(1);
  bust.value = (want.bust * perCm()).toFixed(1);
  // Name the size in the pickers, or leave them blank when it is off the table.
  const match = /^(\d+)(\D+)$/.exec(sizeLabel(want.underbust, want.bust, system.value as System) ?? "");
  band.value = match?.[1] ?? "";
  cup.value = match?.[2] ?? "";
}

function listCups() {
  cup.replaceChildren(...(system.value === "US" ? US_CUPS : UK_CUPS).map((name) => new Option(name)));
}

function shape(): Shape {
  const base = defaultShape();
  base.weight = Number(field("build").value);
  base.height = Number(field("height").value);
  base.age = Math.max(AGE_MIN, Number(field("age").value));
  for (const key of Object.keys(NEUTRAL_FORM) as (keyof Form)[]) base.form[key] = Number(field(key).value);
  base.rightCups = Number(field("rightCups").value);
  return base;
}

async function start() {
  const { model, viewer } = await startApp();
  const view = field<HTMLSelectElement>("view");
  const frame = () => (view.value === "full" ? viewer.view(0, 0, 3.9) : viewer.view(Math.PI / 6, 0.3, 2));
  view.addEventListener("change", frame);
  frame();

  const update = () => {
    const began = performance.now();
    const solved = solve(model, want, EXTENDED, shape());
    const { girths, positions } = solved;
    const out = projection(model, positions, model.blend(ribcageShape(solved.shape)));
    viewer.show(positions);
    let low = Infinity, high = -Infinity;
    for (let v = 0; v < model.manifest.bodyVertexCount; v++) {
      low = Math.min(low, positions[v * 3 + 1]);
      high = Math.max(high, positions[v * 3 + 1]);
    }
    const size = sizeLabel(want.underbust, want.bust, system.value as System);
    const show = (cm: number) => `${(cm * perCm()).toFixed(1)} ${unit.value}`;
    result.textContent = [
      note,
      solved.reached ? "" : "This combination is out of reach. Showing the closest shape.",
      size ? `Size ${size} (${system.value})` : "Between or beyond listed sizes",
      `Model underbust ${show(girths.underbust)}`,
      `Model bust ${show(girths.bust)}`,
      solved.rightVolume === solved.volume
        ? `Volume ${solved.volume.got.toFixed(0)} ml each`
        : `Volume left ${solved.volume.got.toFixed(0)} ml, right ${solved.rightVolume.got.toFixed(0)} ml`,
      `Projection ${show(out)}`,
      `Height ${show((high - low) * 100)}`,
    ].filter(Boolean).join("\n");
    Object.assign(result.dataset, {
      underbust: String(girths.underbust),
      bust: String(girths.bust),
      volume: String(solved.volume.got),
      rightVolume: String(solved.rightVolume.got),
      height: String((high - low) * 100),
      ms: String(performance.now() - began),
    });
  };

  // Sliders fire faster than the body can be solved, so only the newest value counts.
  let queued = 0;
  const soon = () => {
    clearTimeout(queued);
    queued = window.setTimeout(update, 30);
  };

  for (const value of BANDS) band.add(new Option(String(value)));
  listCups();
  const pickSize = () => {
    want = sizeToCm(Number(band.value || 34), cup.value || "C", system.value as System);
    note = "";
    showFields();
    update();
  };
  band.addEventListener("change", pickSize);
  cup.addEventListener("change", pickSize);
  // Changing system or units keeps the body and renames it.
  system.addEventListener("change", () => {
    listCups();
    showFields();
    update();
  });
  unit.addEventListener("change", () => {
    showFields();
    update();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const under = clampCm(Number(underbust.value) / perCm(), UNDERBUST_CM);
    const over = clampCm(Number(bust.value) / perCm(), BUST_CM);
    want = { underbust: under.value, bust: over.value };
    note = under.clamped || over.clamped ? "Adjusted to the nearest measurement the model covers." : "";
    showFields();
    update();
  });
  for (const slider of form.querySelectorAll<HTMLInputElement>("input[type=range]")) {
    slider.addEventListener("input", soon);
  }
  document.querySelector("#reset")!.addEventListener("click", () => {
    for (const slider of form.querySelectorAll<HTMLInputElement>("input[type=range]")) slider.value = slider.defaultValue;
    update();
  });

  const tones = document.querySelector("#tones")!;
  TONES.forEach((tone, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.style.background = tone;
    button.setAttribute("aria-label", `Skin tone ${i + 1}`);
    button.setAttribute("aria-pressed", String(i === 2));
    button.addEventListener("click", () => {
      viewer.setTone(tone);
      for (const other of tones.children) other.setAttribute("aria-pressed", String(other === button));
    });
    tones.append(button);
  });

  showFields();
  update();
  Object.assign(window, { selesa: { view: viewer.view } });
}

start().catch(showStartError(result));
