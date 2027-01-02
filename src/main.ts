import { Vector3 } from "three";
import { startAccount } from "./account.ts";
import type { Drape } from "./model/drape.ts";
import { showStartError, startApp } from "./app.ts";
import { element } from "./dom.ts";
import { defaultShape, type Shape } from "./model/body.ts";
import { clothingCover } from "./model/clothing.ts";
import { type Detail, NEUTRAL_DETAIL, nipplesOf } from "./model/nipple.ts";
import { NEUTRAL_FORM, type Form } from "./model/breast.ts";
import { type Frame, NEUTRAL_FRAME } from "./model/frame.ts";
import { DEFAULT_POSE, gusset, POSE_NAMES, type PoseName, pose, poseDrape, type Posed, POSES, skinned, underlay } from "./model/pose.ts";
import { PRESETS } from "./model/presets.ts";
import { projection, ribcageShape } from "./model/measure.ts";
import { BANDS, buildFor, BUST_CM, clampCm, CM_PER_INCH, sizeLabel, sizeToCm, type System, UK_CUPS, UNDERBUST_CM, US_CUPS } from "./model/sizes.ts";
import { EXTENDED, solve } from "./model/solver.ts";
import { type BodySpec, decodeSpec, defaultSpec, encodeSpec, SLIDER_NAMES, SLIDERS, type Slider } from "./model/spec.ts";
import { PRINTS } from "./garment.ts";
import { BRA_COLOURS, type Cut, LOOKS, DEFAULT_STYLE, STYLE_NAMES, type StyleName, STYLES } from "./model/styles.ts";
import { createJumper } from "./jumper.ts";
import { FPS, type Motion, type Move, rider } from "./model/bounce.ts";
import type { Cup } from "./model/softbody.ts";
import { TONES } from "./model/tones.ts";
import { loopFrame } from "./model/loop.ts";
import { createWearer } from "./wearer.ts";


const form = document.querySelector<HTMLFormElement>("#controls")!;
const result = document.querySelector<HTMLOutputElement>("#result")!;
const field = <T extends HTMLElement = HTMLInputElement>(name: string) => form.elements.namedItem(name) as unknown as T;
const system = field<HTMLSelectElement>("system");
const band = field<HTMLSelectElement>("band");
const cup = field<HTMLSelectElement>("cup");
const unit = field<HTMLSelectElement>("unit");
/** The tape runs past both ends of what the model covers, so both marks stay on it. */
const TAPE_CM = [50, 170] as const;

/** A tape measure marked at the model's underbust and bust. */
function tape(underbust: number, bust: number, perCm: number) {
  const [from, to] = TAPE_CM.map((cm) => cm * perCm);
  const at = (value: number) => `${((value - from) / (to - from)) * 100}%`;
  const ruler = element("div", { className: "tape", ariaHidden: "true" });
  const step = perCm < 1 ? 10 : 20;
  ruler.style.setProperty("--tick", `${100 / (to - from) * (perCm < 1 ? 1 : 2)}%`);
  for (let n = Math.ceil((from + 2) / step) * step; n < to - 2; n += step) {
    const label = element("span", {}, String(n));
    label.style.left = at(n);
    ruler.append(label);
  }
  for (const [name, cm] of [["under", underbust], ["bust", bust]] as const) {
    const mark = element("i");
    mark.dataset.name = name;
    mark.style.left = at(cm * perCm);
    ruler.append(mark);
  }
  return ruler;
}

/** `?speed` in the address shows timings, to check a real phone. */
const timed = new URLSearchParams(location.search).has("speed");
const underbust = field("underbust");
const bust = field("bust");

/** The measurements in cm are the state; the fields only show them. */
let want = sizeToCm(34, "C");
let note = "";

let autoBuild = true; // the build follows the size until its slider is moved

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
  base.weight = autoBuild ? buildFor(want) : Number(field("build").value);
  base.height = Number(field("height").value);
  base.age = Number(field("age").value);
  for (const key of Object.keys(NEUTRAL_FORM) as (keyof Form)[]) base.form[key] = Number(field(key).value);
  base.rightCups = Number(field("rightCups").value);
  for (const key of Object.keys(NEUTRAL_FRAME) as (keyof Frame)[]) base.frame[key] = Number(field(key).value);
  return base;
}

let tone = defaultSpec().tone;
let braColour = 0;
let trimColour: number | null = null; // matches the first colour

function currentSpec(): BodySpec {
  return {
    ...want,
    system: system.value as System,
    unit: unit.value as BodySpec["unit"],
    tone,
    bra: field("bra").checked ? braColour : null,
    trim: trimColour,
    braStyle: field<HTMLSelectElement>("braStyle").value as StyleName,
    autoBuild,
    pose: field<HTMLSelectElement>("pose").value as PoseName,
    posture: Number(field("posture").value),
    sliders: Object.fromEntries(SLIDER_NAMES.map((name) => [name, name === "build" && autoBuild ? SLIDERS.build[2] : Number(field(name).value)])) as Record<Slider, number>,
  };
}

/** The sliders that make the body; the artwork's size and the posture are not. */
const shapeSliders = () => form.querySelectorAll<HTMLInputElement>("input[type=range]:not([name=artSize], .detail, .stance)");

async function start() {
  const { model, viewer, data } = await startApp();
  const unclothed = document.querySelector<HTMLInputElement>("#unclothed")!;
  const fitting = document.querySelector<HTMLElement>("#fitting")!;
  // Off until asked for, and off again each time the body is clothed (ADR-0003). It is not in links.
  const detail = document.querySelector<HTMLInputElement>("#detail")!;
  const detailRow = document.querySelector<HTMLElement>("#detail-row")!;
  detail.checked = false;
  const detailOptions = document.querySelector<HTMLElement>("#detail-options")!;
  let solvedShape: Shape | undefined;
  const poseSelect = field<HTMLSelectElement>("pose");
  const posture = field<HTMLInputElement>("posture");
  for (const name of POSE_NAMES) poseSelect.add(new Option(POSES[name], name));
  // The body as solved (and worn), before any pose, and its skeleton.
  let standing: Float32Array | undefined;
  const joints = new Float32Array(data.manifest.rig.bones.length * 3);
  let posed: Posed | null = null;
  const showDetail = () => {
    detailOptions.hidden = !detail.checked;
    const chosen = Object.fromEntries(Object.keys(NEUTRAL_DETAIL).map((key) => [key, Number(field(key).value)])) as unknown as Detail;
    const nipples = detail.checked && solvedShape ? nipplesOf(model, solvedShape, chosen) : null;
    // Which way they hang turns with the chest.
    if (nipples && posed) for (const nipple of nipples) nipple.tilt = new Vector3(...nipple.tilt).applyQuaternion(posed.chest).toArray();
    viewer.setNipples(nipples);
  };
  // These change only the detail, so the body is not solved again.
  const detailSliders = form.querySelectorAll<HTMLInputElement>("input.detail");
  for (const slider of detailSliders) slider.addEventListener("input", showDetail);
  const shorts = clothingCover(model, { top: false });
  let worn: { cover: Float32Array; style: StyleName; drape: Drape | null; cups: Cup[] } | null = null; // the bra on screen
  let shownDrape: Drape | null = null; // its fabric as posed
  // A bikini brings its own bottom: only what must look like it is painted under.
  const below = () => {
    if (!(STYLES[worn!.style] as Cut).bottom) return shorts;
    return posed || moving.value ? underlay(model, standing!, worn!.drape!) : gusset(model, standing!);
  };
  const putOn = () => {
    if (!worn) return;
    shownDrape = worn.drape && posed ? poseDrape(model, standing!, posed, worn.drape) : worn.drape;
    viewer.setBra({ ...worn, drape: shownDrape, below: below(), colour: Object.values(BRA_COLOURS)[braColour], trim: trimColour === null ? undefined : Object.values(BRA_COLOURS)[trimColour] });
  };
  // A movement is worked out once for a body and what it wears, then played round and round.
  const moving = field<HTMLSelectElement>("motion");
  const walking = () => moving.value === "walk";
  const working = document.querySelector<HTMLElement>("#working")!;
  let motion: Motion | null = null;
  let ride: ReturnType<typeof rider> | null = null;
  let playing = 0;
  let last = -1;
  // With `?speed`: how many frames are really shown each second, and how long the loop took to work out.
  const meter = timed ? document.body.appendChild(element("p", { className: "note", role: "status" })) : null;
  if (meter) Object.assign(meter.style, { position: "fixed", left: "8px", bottom: "8px", margin: "0", padding: "2px 8px", background: "#fff", border: "1px solid #888", borderRadius: "8px", zIndex: "9" });
  let shown = 0, counted = performance.now(), startedAt = 0, worked = "";
  const play = () => {
    playing = requestAnimationFrame(play);
    const frames = motion!.heights.length;
    const frame = Math.floor((performance.now() / 1000) * FPS) % frames;
    if (frame === last) return;
    last = frame;
    viewer.play(frame, () => build(frame));
    if (meter && ++shown && performance.now() - counted >= 1000) {
      meter.textContent = `${((shown * 1000) / (performance.now() - counted)).toFixed(0)} fps · ${worked}`;
      shown = 0;
      counted = performance.now();
    }
  };
  /** What one frame of the movement looks like. */
  const build = (frame: number) => loopFrame(model, standing!, joints, motion!, ride, worn?.drape ?? null, moving.value as Move, Number(posture.value), frame);
  let showing = 0; // counts the movements asked for, so that an old one gives up
  const stop = () => {
    showing++;
    cancelAnimationFrame(playing);
    motion = ride = null;
    delete result.dataset.motion;
  };
  /** Builds every frame before the first is shown, or the first time round stutters. */
  const prepareAll = async (asked: number) => {
    const frames = motion!.heights.length;
    for (let frame = 0; frame < frames; frame++) {
      await new Promise((done) => setTimeout(done));
      if (asked !== showing) return;
      viewer.prepare(frame, () => build(frame));
    }
    working.hidden = true;
    worked = `loop ready in ${((performance.now() - startedAt) / 1000).toFixed(1)} s`;
    result.dataset.motion = "playing";
    last = -1;
    play();
  };
  const jumper = createJumper(data.manifest, data.bin, async (found) => {
    const asked = ++showing;
    motion = found;
    ride = worn?.drape ? rider(model, standing!, found, worn.drape) : null;
    await prepareAll(asked);
  }, () => {
    working.textContent = "Could not work out the movement.";
  });
  /**
   * A colour or a posture changed while a movement plays: its frames are no longer
   * what is worn, so build them again, and keep the movement itself.
   */
  const rebuild = () => {
    if (!motion) return false;
    cancelAnimationFrame(playing);
    startedAt = performance.now();
    working.textContent = walking() ? "Updating the walk…" : "Updating the jump…";
    working.hidden = false;
    prepareAll(++showing);
    return true;
  };
  /** Starts on the movement of the body as it now is, if one is wanted. */
  const rehearse = () => {
    stop();
    working.hidden = !moving.value;
    poseSelect.disabled = !!moving.value;
    if (!moving.value) return jumper.cancel();
    working.textContent = walking() ? "Working out the walk…" : "Working out the jump…";
    startedAt = performance.now();
    jumper.ask(solvedShape!, worn?.cups ?? null, moving.value as Move, worn ? STYLES[worn.style].hold : 0);
  };
  /** Shows the body in the chosen pose, with what it is wearing. */
  const draw = () => {
    posed = pose(model, standing!, joints, poseSelect.value as PoseName, Number(posture.value));
    viewer.show(posed ? skinned(model, standing!, posed) : standing!);
    showDetail();
    putOn();
    result.dataset.pose = poseSelect.value;
    result.dataset.posture = posture.value;
  };
  const wearer = createWearer(data.manifest, data.bin, ({ positions, cover, style, drape, cups }) => {
    worn = { cover, style, drape, cups };
    standing = positions;
    draw();
    rehearse();
    fitting.hidden = true;
    result.dataset.worn = style;
  }, () => {
    fitting.textContent = "Could not fit the bra.";
  });
  const view = field<HTMLSelectElement>("view");
  const frame = () => (view.value === "full" ? viewer.view(0, 0, 3.9) : viewer.view(Math.PI / 6, 0.3, 2));
  view.addEventListener("change", frame);
  frame();

  const update = () => {
    const began = performance.now();
    // Whatever is changing, the movement on screen is no longer of this body.
    stop();
    jumper.cancel();
    if (autoBuild) field("build").value = String(buildFor(want));
    document.querySelector<HTMLElement>("#build-auto")!.hidden = !autoBuild;
    const solved = solve(model, want, EXTENDED, shape());
    const { girths, positions } = solved;
    const out = projection(model, positions, model.blend(ribcageShape(solved.shape)));
    delete result.dataset.worn;
    detailRow.hidden = !unclothed.checked;
    if (!unclothed.checked) detail.checked = false;
    solvedShape = solved.shape;
    model.blend(solved.shape, undefined, joints);
    // A bra is clothing: the unclothed view is of the body alone.
    if (field("bra").checked && !unclothed.checked) {
      // The body on screen stays until the fitted one arrives.
      showDetail();
      fitting.textContent = "Fitting the bra…";
      fitting.hidden = false;
      wearer.ask(solved.shape, field<HTMLSelectElement>("braStyle").value as StyleName);
    } else {
      wearer.cancel();
      fitting.hidden = true;
      worn = null;
      viewer.setBra(null);
      standing = positions;
      draw();
      rehearse();
    }
    let low = Infinity, high = -Infinity;
    for (let v = 0; v < model.manifest.bodyVertexCount; v++) {
      low = Math.min(low, positions[v * 3 + 1]);
      high = Math.max(high, positions[v * 3 + 1]);
    }
    const size = sizeLabel(want.underbust, want.bust, system.value as System);
    const show = (cm: number) => `${(cm * perCm()).toFixed(1)} ${unit.value}`;
    const volume = solved.rightVolume === solved.volume
      ? `${solved.volume.got.toFixed(0)} ml each`
      : `left ${solved.volume.got.toFixed(0)} ml, right ${solved.rightVolume.got.toFixed(0)} ml`;
    const reading = [
      ["Model underbust", show(girths.underbust)],
      ["Model bust", show(girths.bust)],
      ["Projection", show(out)],
      ["Height", show((high - low) * 100)],
      ["Volume", volume],
    ].map(([term, value]) => element("div", {}, element("dt", {}, term), element("dd", {}, value)));
    result.replaceChildren(
      ...[note, solved.reached ? "" : "This combination is out of reach. Showing the closest shape."]
        .filter(Boolean)
        .map((text) => element("p", { className: "warning" }, text)),
      size
        ? element("p", { className: "size" }, element("span", { className: "sr-only" }, "Size "),
          element("strong", {}, size), " ", element("span", { className: "system" }, `(${system.value})`))
        : element("p", { className: "size between" }, element("strong", {}, "Between or beyond listed sizes")),
      tape(girths.underbust, girths.bust, perCm()),
      element("dl", {}, ...reading),
      ...(timed ? [element("p", { className: "note" }, `Updated in ${(performance.now() - began).toFixed(0)} ms`)] : []),
    );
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
  const preset = field<HTMLSelectElement>("preset");
  for (const name of Object.keys(PRESETS)) preset.add(new Option(name));
  preset.addEventListener("change", () => {
    if (!preset.value) return;
    for (const [key, value] of Object.entries(PRESETS[preset.value])) field(key).value = String(value);
    update();
  });
  for (const slider of shapeSliders()) {
    slider.addEventListener("input", () => {
      preset.value = ""; // the shape is no longer the named one
      if (slider.name === "build") autoBuild = false;
      soon();
    });
  }
  document.querySelector("#reset")!.addEventListener("click", () => {
    for (const slider of shapeSliders()) slider.value = slider.defaultValue;
    autoBuild = true;
    poseSelect.value = DEFAULT_POSE;
    posture.value = posture.defaultValue;
    moving.value = "";
    poseSelect.disabled = false;
    preset.value = "";
    detail.checked = false;
    for (const slider of detailSliders) slider.value = slider.defaultValue;
    update();
  });

  const tones = document.querySelector("#tones")!;
  TONES.forEach((tone, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.style.background = tone;
    button.setAttribute("aria-label", `Skin tone ${i + 1}`);
    button.setAttribute("aria-pressed", String(i === 2));
    button.addEventListener("click", () => chooseTone(i));
    tones.append(button);
  });
  function chooseTone(index: number) {
    tone = index;
    viewer.setTone(TONES[index]);
    [...tones.children].forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  }

  const bra = field("bra");
  const colours = document.querySelector<HTMLElement>("#bra-colours")!;
  Object.entries(BRA_COLOURS).forEach(([name, colour], i) => {
    const button = element("button", { type: "button", ariaLabel: name, title: name });
    button.style.background = colour;
    button.addEventListener("click", () => {
      chooseColour(i);
      putOn();
      rebuild();
    });
    colours.append(button);
  });
  function chooseColour(index: number) {
    braColour = index;
    [...colours.children].forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  }
  chooseColour(0);
  const trims = document.querySelector<HTMLElement>("#trim-colours")!;
  const trimNames = [["Matching", null], ...Object.entries(BRA_COLOURS)] as const;
  trimNames.forEach(([name, colour], i) => {
    const button = element("button", { type: "button", ariaLabel: `${name} strings and edges`, title: name });
    button.style.background = colour ?? "linear-gradient(135deg, #888 50%, #ccc 50%)";
    button.addEventListener("click", () => {
      chooseTrim(i === 0 ? null : i - 1);
      putOn();
      rebuild();
    });
    trims.append(button);
  });
  function chooseTrim(index: number | null) {
    trimColour = index;
    [...trims.children].forEach((button, i) => button.setAttribute("aria-pressed", String(i === (index === null ? 0 : index + 1))));
  }
  chooseTrim(null);
  const style = field<HTMLSelectElement>("braStyle");
  for (const name of STYLE_NAMES) style.add(new Option(STYLES[name].label, name));
  const printRow = document.querySelector<HTMLElement>("#print-row")!;
  const printSelect = printRow.querySelector("select")!;
  PRINTS.forEach((name, i) => printSelect.add(new Option(name, String(i))));
  printSelect.addEventListener("change", () => viewer.setPrint(Number(printSelect.value)));
  // A print goes on fabric sets; a painted bra takes artwork instead.
  const offerPrint = () => {
    printRow.hidden = !bra.checked || STYLES[style.value as StyleName].kind === "bra";
    offerLooks();
  };
  // A look sets the fabric, the second colour and the print together; any of them can still be changed after.
  const lookRow = document.querySelector<HTMLElement>("#look-row")!;
  const lookSelect = lookRow.querySelector("select")!;
  const colourNames = Object.keys(BRA_COLOURS);
  function offerLooks() {
    const looks = LOOKS[style.value as StyleName] ?? [];
    lookSelect.replaceChildren(new Option("Choose a look", ""), ...looks.map((look, i) => new Option(look.name, String(i))));
    lookRow.hidden = !bra.checked || !looks.length;
  }
  lookSelect.addEventListener("change", () => {
    const look = LOOKS[style.value as StyleName]?.[Number(lookSelect.value)];
    if (!look) return;
    chooseColour(colourNames.indexOf(look.fabric));
    chooseTrim(look.trim === null ? null : colourNames.indexOf(look.trim));
    printSelect.value = String(look.print ?? 0);
    putOn();
    rebuild();
    viewer.setPrint(look.print ?? 0);
  });
  style.addEventListener("change", () => {
    offerPrint();
    update();
  });
  // The body is as it was; only the way it stands changes.
  poseSelect.addEventListener("change", () => standing && draw());
  posture.addEventListener("input", () => {
    if (!standing) return;
    draw();
    rebuild();
  });
  const styleRow = document.querySelector<HTMLElement>("#bra-style")!;
  const trimRow = document.querySelector<HTMLElement>("#trim-row")!;
  // A design goes only on its own kind of garment; "other" goes on any.
  const printedKinds = new Map<string, string>(); // by part of the garment
  const fits = (name: StyleName) => [...printedKinds.values()].every((kind) => kind === "other" || STYLES[name].kind === kind);
  function offerStyles() {
    for (const option of style.options) option.disabled = !fits(option.value as StyleName);
  }
  function wearing(on: boolean) {
    bra.checked = on;
    colours.hidden = !on;
    trimRow.hidden = !on;
    styleRow.hidden = !on;
    offerPrint();
  }
  bra.addEventListener("change", () => {
    wearing(bra.checked);
    update();
  });
  unclothed.addEventListener("change", update);
  detail.addEventListener("change", update);
  moving.addEventListener("change", () => {
    if (!standing || !result.dataset.pose) return;
    draw(); // what is painted under a bottom differs when the legs move
    rehearse();
  });

  function apply(spec: BodySpec) {
    want = { underbust: spec.underbust, bust: spec.bust };
    system.value = spec.system;
    unit.value = spec.unit;
    listCups();
    for (const name of SLIDER_NAMES) field(name).value = String(spec.sliders[name]);
    autoBuild = spec.autoBuild;
    poseSelect.value = spec.pose;
    posture.value = String(spec.posture);
    chooseTone(spec.tone);
    wearing(spec.bra !== null);
    chooseColour(spec.bra ?? 0);
    chooseTrim(spec.trim);
    style.value = spec.bra === null ? DEFAULT_STYLE : spec.braStyle;
    field<HTMLSelectElement>("preset").value = "";
  }
  function openLink() {
    const spec = decodeSpec(location.hash);
    note = spec === "unknown" ? "This link is from a different version, so the default body is shown." : "";
    if (spec !== "none") apply(spec === "unknown" ? defaultSpec() : spec);
    // A link may ask for a garment the artwork on screen does not go on: it comes off.
    if (bra.checked && !fits(style.value as StyleName)) document.querySelector<HTMLElement>("#remove-artwork")!.click();
    showFields();
    update();
  }
  addEventListener("hashchange", openLink);

  // Pictures of the look from the front, three-quarter, side and back: clothed only.
  const picturesNote = document.querySelector<HTMLElement>("#pictures-note")!;
  document.querySelector<HTMLButtonElement>("#pictures")!.addEventListener("click", () => {
    picturesNote.hidden = false;
    if (unclothed.checked) {
      picturesNote.textContent = "Pictures are of the clothed body only. Turn off Unclothed first.";
      return;
    }
    picturesNote.textContent = "";
    picturesNote.hidden = true;
    viewer.pictures([0, Math.PI / 4, Math.PI / 2, Math.PI], "Selesa · illustration only, not fitting or medical advice").toBlob((blob) => {
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob!), download: "selesa-look.png" });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    }, "image/png");
  });

  const linkRow = document.querySelector<HTMLElement>("#link")!;
  const share = document.querySelector<HTMLButtonElement>("#share")!;
  share.addEventListener("click", async () => {
    history.replaceState(null, "", `#${encodeSpec(currentSpec())}`);
    linkRow.querySelector("input")!.value = location.href;
    linkRow.hidden = false;
    try {
      await navigator.clipboard.writeText(location.href);
      share.textContent = "Link copied";
    } catch {
      linkRow.querySelector("input")!.select(); // no clipboard access: copy by hand
    }
    setTimeout(() => (share.textContent = "Copy link"), 2000);
  });

  openLink();
  void startAccount({
    current: () => encodeSpec(currentSpec()),
    async print(url, kind, part = "all") {
      if (url) printedKinds.set(part, kind ?? "other");
      else printedKinds.delete(part);
      offerStyles();
      if (url) {
        const other = !fits(style.value as StyleName);
        if (other) style.value = STYLE_NAMES.find(fits)!;
        if (other || !bra.checked) {
          wearing(true);
          update();
        }
      }
      await viewer.setArtwork(url, part);
      if (printedKinds.size) result.dataset.printed = [...printedKinds.keys()].join(" ");
      else delete result.dataset.printed;
    },
    layout: viewer.setLayout,
    open(link) {
      history.replaceState(null, "", `#${link}`);
      openLink();
    },
  });
  if (timed) measureTurning();
  // Turns the body for three seconds and counts the frames the device manages.
  function measureTurning() {
    const output = document.querySelector<HTMLOutputElement>("#speed")!;
    output.hidden = false;
    output.textContent = "Turning…";
    let began = 0, frames = 0;
    requestAnimationFrame(function turn(now) {
      began ||= now;
      const seconds = (now - began) / 1000;
      viewer.view((seconds / 3) * 2 * Math.PI, 0.3, 2);
      if (seconds < 3) {
        frames++;
        requestAnimationFrame(turn);
      } else {
        output.textContent = `Turning: ${(frames / seconds).toFixed(0)} frames per second`;
        frame();
      }
    });
  }
  Object.assign(window, { selesa: { view: viewer.view, show: viewer.show, setBra: viewer.setBra, setArtwork: viewer.setArtwork, setLayout: viewer.setLayout, setLook: viewer.setLook, setTone: viewer.setTone,
    // For the review scripts: hold the loop, then show or export a frame of it.
    hold: () => cancelAnimationFrame(playing),
    frames: () => motion?.heights.length ?? 0,
    frame: (i: number) => viewer.play(i, () => build(i)),
    snapshot: (i: number) => { viewer.prepare(i, () => build(i)); return viewer.snapshot(i); } } });
}

start().catch(showStartError(result));
