/**
 * The runway (R3): several bodies walking in turn, each in a chosen design. Every
 * walk is worked out once, as in the body view (a loop of frames), and played back.
 * Clothed bodies only, and fabric garments only: painted bras are not shown here.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadBody } from "./app.ts";
import { createJumper } from "./jumper.ts";
import { dress, empty, LACE } from "./garment.ts";
import { element } from "./dom.ts";
import { createWearer } from "./wearer.ts";
import { defaultShape } from "./model/body.ts";
import { FPS, type Motion, rider } from "./model/bounce.ts";
import { clothingCover } from "./model/clothing.ts";
import { DOWN, STRIDE } from "./model/gait.ts";
import { loopFrame } from "./model/loop.ts";
import { underlay } from "./model/pose.ts";
import { buildFor, BANDS, sizeToCm, UK_CUPS } from "./model/sizes.ts";
import { EXTENDED, solve } from "./model/solver.ts";
import { BRA_COLOURS, STYLES, type StyleName } from "./model/styles.ts";
import { subdivider } from "./model/subdivide.ts";
import { TONES } from "./model/tones.ts";
import { STUDIO } from "./viewer.ts";
import type { Drape } from "./model/drape.ts";
import type { Cup } from "./model/softbody.ts";
import type { Reply } from "./wear.worker.ts";

interface Cast { band: number; cup: string; tone: number; style: StyleName; colour: keyof typeof BRA_COLOURS }
const CAST: Cast[] = [
  { band: 30, cup: "A", tone: 1, style: "triangle", colour: "Blush" },
  { band: 34, cup: "C", tone: 4, style: "bralette", colour: "Plum" },
  { band: 36, cup: "DD", tone: 7, style: "bandeau", colour: "Red" },
  { band: 32, cup: "F", tone: 2, style: "camisole", colour: "Black" },
  { band: 38, cup: "F", tone: 9, style: "bodysuit", colour: "White" },
];
const DESIGNS = (Object.keys(STYLES) as StyleName[]).filter((name) => STYLES[name].kind !== "bra");
const LOOP = 32; // frames in two steps (bounce.ts)
/** A foot is down for this much of a step, and travels STRIDE: the ground speed at which it does not slide. */
const SPEED = STRIDE / (DOWN * (LOOP / FPS));
const LENGTH = 11; // metres walked, from the back of the stage to the front
const GAP = 1.2; // seconds the stage is empty between one walker and the next

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const status = document.querySelector<HTMLOutputElement>("#status")!;
const timed = new URLSearchParams(location.search).has("speed");
const { model, manifest, bin } = await loadBody();
const fine = subdivider(model.triangles, clothingCover(model).length);
const middle = new THREE.Vector3().fromArray(model.base, model.manifest.landmarks.nipple * 3);

// --- The stage --------------------------------------------------------------

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(getComputedStyle(canvas).getPropertyValue("--color-stage").trim() || "#e6e4ee");
scene.fog = new THREE.Fog(scene.background, 14, 44);
scene.add(new THREE.HemisphereLight(STUDIO.sky, STUDIO.ground, STUDIO.fill));
const key = new THREE.DirectionalLight(STUDIO.keyColour, STUDIO.key);
key.position.set(3, 6, 5);
key.target.position.set(0, 0, 0);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -8, near: 1, far: 20 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(STUDIO.rimColour, STUDIO.rim);
rim.position.set(-3, 3, -6);
scene.add(rim);

const runway = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, LENGTH + 5), new THREE.MeshStandardMaterial({ color: 0x3b3547, roughness: 0.6 }));
runway.position.set(0, -0.07, -LENGTH / 2 + 3.4);
runway.receiveShadow = true;
scene.add(runway);
for (const x of [-1.04, 1.04]) {
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.005, LENGTH + 4.8), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.5, emissive: 0xf4efe6, emissiveIntensity: 0.35 }));
  edge.position.set(x, 0.002, runway.position.z);
  scene.add(edge);
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0xc9cad8, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.14;
floor.receiveShadow = true;
scene.add(floor);

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
camera.position.set(2.9, 1.55, 8.2);
const orbit = new OrbitControls(camera, canvas);
orbit.target.set(0, 0.95, -1.6);
orbit.maxPolarAngle = Math.PI * 0.49;
orbit.update();
const resize = () => {
  const { clientWidth: w, clientHeight: h } = canvas;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // The panel covers the left of a wide screen: shift the picture into the space beside it.
  if (w > 800) camera.setViewOffset(w, h, -160, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
};
addEventListener("resize", resize);
resize();

// --- A walker ---------------------------------------------------------------

class Performer {
  readonly root = new THREE.Group();
  private frames: { position: Float32Array; normal: Float32Array; fabric: THREE.Group }[] = [];
  private readonly geometry = new THREE.BufferGeometry();
  private readonly skin = new THREE.MeshStandardMaterial({ roughness: STUDIO.roughness });
  private readonly cloth = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  private readonly cord = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  private readonly garment = { value: new THREE.Color() };
  private readonly position = new THREE.BufferAttribute(new Float32Array(fine.count * 3), 3);
  private readonly normal = new THREE.BufferAttribute(new Float32Array(fine.count * 3), 3);
  private readonly covered = new THREE.BufferAttribute(new Float32Array(fine.count), 1);
  private latest = 0;
  private wearing?: (reply: Reply) => void;
  private moving?: (motion: Motion) => void;
  private failed?: () => void;
  private readonly wearer = createWearer(manifest, bin, (reply) => this.wearing?.(reply), () => this.failed?.());
  private readonly jumper = createJumper(manifest, bin, (motion) => this.moving?.(motion), () => this.failed?.());
  cast: Cast;
  ready = false;
  height = 1.7;
  prepared = 0; // ms the last loop took to work out

  constructor(cast: Cast) {
    this.cast = cast;
    this.geometry.setAttribute("position", this.position);
    this.geometry.setAttribute("normal", this.normal);
    this.geometry.setAttribute("cover", this.covered);
    this.geometry.setIndex(new THREE.BufferAttribute(fine.triangles, 1));
    this.skin.onBeforeCompile = (shader) => {
      shader.uniforms.garment = this.garment;
      shader.vertexShader = "attribute float cover;\nvarying float vCover;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vCover = cover;");
      // What the fabric hides is painted its colour, so a gap in the fabric never shows skin.
      shader.fragmentShader = "uniform vec3 garment;\nvarying float vCover;\n" + shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n if (vCover > 0.0) diffuseColor.rgb = garment;");
    };
    this.cloth.onBeforeCompile = (shader) => {
      shader.uniforms.middle = { value: middle };
      shader.uniforms.braColour = this.garment;
      shader.vertexShader = "attribute float lace;\nattribute vec3 place;\nvarying float vLace;\nvarying vec3 vPlace;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vPlace = place;\n vLace = lace;");
      shader.fragmentShader = "uniform vec3 braColour;\nuniform vec3 middle;\nvarying float vLace;\nvarying vec3 vPlace;\n" +
        shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n diffuseColor.rgb = braColour;\n ${LACE}`);
    };
    const body = new THREE.Mesh(this.geometry, this.skin);
    body.frustumCulled = false;
    body.castShadow = true;
    this.root.add(body);
    this.root.visible = false;
  }

  /** Works out this walker's loop. A newer call makes an older one give up. */
  async prepare(cast: Cast, progress: (text: string) => void) {
    const asked = ++this.latest;
    this.ready = false;
    this.root.visible = false;
    this.cast = cast;
    const began = performance.now();
    const stale = () => asked !== this.latest;
    const want = sizeToCm(cast.band, cast.cup);
    const base = defaultShape();
    base.weight = buildFor(want);
    const solved = solve(model, want, EXTENDED, base);
    const joints = new Float32Array(manifest.rig.bones.length * 3);
    model.blend(solved.shape, undefined, joints);
    progress("fitting");
    const worn = await new Promise<Reply>((done, fail) => {
      this.wearing = done;
      this.failed = fail;
      this.wearer.ask(solved.shape, cast.style);
    });
    if (stale()) return;
    progress("working out the walk");
    const motion = await new Promise<Motion>((done, fail) => {
      this.moving = done;
      this.failed = fail;
      this.jumper.ask(solved.shape, worn.cups as Cup[], "walk", STYLES[cast.style].hold);
    });
    if (stale()) return;
    progress("building the frames");
    const standing = worn.positions;
    const ride = worn.drape ? rider(model, standing, motion, worn.drape) : null;
    this.covered.copyArray(fine.apply(worn.drape ? underlay(model, standing, worn.drape) : new Float32Array(fine.count), 1));
    this.covered.needsUpdate = true;
    const colour = new THREE.Color(BRA_COLOURS[cast.colour]);
    this.garment.value.copy(colour);
    this.skin.color.set(TONES[cast.tone]);
    this.cord.color.copy(colour).multiplyScalar(0.68);
    for (const frame of this.frames) {
      empty(frame.fabric);
      this.root.remove(frame.fabric);
    }
    this.frames = [];
    let low = Infinity, high = -Infinity;
    for (let v = 0; v < model.manifest.bodyVertexCount; v++) {
      low = Math.min(low, standing[v * 3 + 1]);
      high = Math.max(high, standing[v * 3 + 1]);
    }
    this.height = high - low;
    this.root.userData.floor = -low;
    for (let f = 0; f < LOOP; f++) {
      await new Promise((done) => setTimeout(done));
      if (stale()) return;
      const { positions, drape } = loopFrame(model, standing, joints, motion, ride, worn.drape, "walk", 0, f);
      fine.apply(positions, 3, this.position.array as Float32Array);
      this.geometry.computeVertexNormals();
      const fabric = new THREE.Group();
      dress(drape as Drape | null, fabric, this.cloth, this.cord);
      fabric.traverse((o) => (o.castShadow = true));
      fabric.visible = false;
      this.root.add(fabric);
      this.frames.push({ position: (this.position.array as Float32Array).slice(), normal: (this.normal.array as Float32Array).slice(), fabric });
    }
    this.prepared = performance.now() - began;
    this.ready = true;
    this.show(0);
  }

  /** Puts the loop's frame on screen. */
  show(index: number) {
    const frame = this.frames[index];
    (this.position.array as Float32Array).set(frame.position);
    (this.normal.array as Float32Array).set(frame.normal);
    this.position.needsUpdate = this.normal.needsUpdate = true;
    for (const other of this.frames) other.fabric.visible = other === frame;
  }
}

/** `?walkers=2` shows the first two only: a quick look, and a lighter page for tests. */
const count = Math.min(CAST.length, Math.max(1, Number(new URLSearchParams(location.search).get("walkers")) || CAST.length));
const performers = CAST.slice(0, count).map((cast) => new Performer(cast));
for (const p of performers) scene.add(p.root);

// --- Playing ----------------------------------------------------------------

const cycle = LENGTH / SPEED + GAP;
let clock = 0;
let playing = true;
let rate = 1;
const place = (time: number) => {
  performers.forEach((p, i) => {
    if (!p.ready) return;
    const local = (((time - (i * cycle) / performers.length) % cycle) + cycle) % cycle;
    const walking = local < LENGTH / SPEED;
    p.root.visible = walking;
    if (!walking) return;
    const step = Math.floor(local * FPS); // the pose changes at the loop's frame rate, and the feet stay put on the floor
    p.show(step % LOOP);
    p.root.position.set(0, p.root.userData.floor, -LENGTH + 3.4 + SPEED * (step / FPS));
  });
};
let last = performance.now(), shown = 0, counted = last;
const meter = timed ? document.body.appendChild(element("p", { className: "note" })) : null;
if (meter) Object.assign(meter.style, { position: "fixed", right: "8px", bottom: "8px", margin: "0", padding: "2px 8px", background: "#fff", color: "#000", border: "1px solid #888", borderRadius: "8px", zIndex: "9" });
const frame = (now: number) => {
  requestAnimationFrame(frame);
  if (playing) clock += Math.min(0.1, (now - last) / 1000) * rate;
  last = now;
  place(clock);
  orbit.update();
  renderer.render(scene, camera);
  if (meter && ++shown && now - counted >= 1000) {
    meter.textContent = `${((shown * 1000) / (now - counted)).toFixed(0)} fps · ${performers.filter((p) => p.ready).length} walkers · loops ${performers.map((p) => (p.prepared / 1000).toFixed(1)).join(", ")} s`;
    shown = 0;
    counted = now;
  }
};
requestAnimationFrame(frame);
// For the review scripts: show the stage at a given time, held there.
Object.assign(window, { runway: { at: (time: number) => { setPlaying(false); clock = time; }, cycle, camera, orbit } });

// --- The cast panel ---------------------------------------------------------

const play = document.querySelector<HTMLButtonElement>("#play")!;
const setPlaying = (on: boolean) => {
  playing = on;
  play.setAttribute("aria-pressed", String(on));
  play.textContent = on ? "Pause" : "Play";
};
play.addEventListener("click", () => setPlaying(!playing));
document.querySelector<HTMLInputElement>("#rate")!.addEventListener("input", (e) => (rate = Number((e.target as HTMLInputElement).value)));
const select = (label: string, options: string[][], value: string, change: (value: string) => void) => {
  const made = document.createElement("select");
  for (const [v, text] of options) made.add(new Option(text, v));
  made.value = value;
  made.addEventListener("change", () => change(made.value));
  const wrapper = document.createElement("label");
  wrapper.append(label, made);
  return wrapper;
};
let waiting = performers.length;
const rows = performers.map((p, i) => {
  const state = element("span", {}, "waiting");
  const run = async () => {
    state.textContent = "fitting";
    try {
      await p.prepare({ ...p.cast }, (text) => (state.textContent = text));
      state.textContent = p.ready ? "ready" : state.textContent;
    } catch {
      state.textContent = "could not be fitted";
    }
    if (p.ready && waiting > 0 && --waiting === 0) status.dataset.ready = "true";
    status.textContent = p.ready || waiting ? `Walkers ready: ${performers.filter((q) => q.ready).length} of ${performers.length}` : status.textContent;
  };
  const change = (patch: Partial<Cast>) => {
    p.cast = { ...p.cast, ...patch };
    run();
  };
  const row = element("div", { className: "performer" },
    element("h3", {}, `Walker ${i + 1}`, state),
    select("Band", BANDS.map((b) => [String(b), String(b)]), String(p.cast.band), (v) => change({ band: Number(v) })),
    select("Cup", UK_CUPS.map((c) => [c, c]), p.cast.cup, (v) => change({ cup: v })),
    select("Skin", TONES.map((_, t) => [String(t), `Tone ${t + 1}`]), String(p.cast.tone), (v) => change({ tone: Number(v) })),
    select("Design", DESIGNS.map((d) => [d, STYLES[d].label]), p.cast.style, (v) => change({ style: v as StyleName })),
    select("Colour", Object.keys(BRA_COLOURS).map((c) => [c, c]), p.cast.colour, (v) => change({ colour: v as Cast["colour"] })));
  return { row, run };
});
document.querySelector("#performers")!.append(...rows.map(({ row }) => row));
status.textContent = "Getting the walkers ready…";
// One after another would take a minute: each has its own workers, so start them all.
void Promise.all(rows.map(({ run }) => run()));
