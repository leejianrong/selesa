/** The gallery: every bikini and lingerie set, on its own (no body), turning in 3D or laid flat. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { element } from "./dom.ts";
import { dress, LACE, PATTERN, PATTERN_UNIFORMS, PRINTS } from "./garment.ts";
import { LINGERIE, type Side } from "./model/lingerie.ts";
import { BIKINI_ONE, BRIEFS_ONE, drawn, type OnePiece } from "./model/one-piece.ts";
import type { Point as Point3 } from "./model/drape.ts";
import { BIKINIS, outline, type Piece, type Point } from "./model/patterns.ts";
import { BRA_COLOURS, STYLES, type Style, type StyleName } from "./model/styles.ts";

interface Baked { name: StyleName; label: string; kind: string; vertices: number; triangles: number; middle: number; cords: Point3[][]; rings?: { at: Point3; out: Point3 }[]; bows: { at: Point3; out: Point3 }[] }
interface Drawing { label: string; pieces: (Piece & { sheer?: boolean })[]; lines: Point[][]; ties: Point[]; whole?: OnePiece }
const whole = (label: string, piece: OnePiece): Drawing => ({ label, pieces: [], lines: [], ties: [], whole: piece });

const NAMES = (Object.keys(STYLES) as StyleName[]).filter((name) => STYLES[name].kind !== "bra");
const GROUPS = [["Bikinis", "bikini"], ["Lingerie", "lingerie"]] as const;
const query = new URLSearchParams(location.search);
/** `?card` draws one garment on its own, still and on a clear ground: for the pictures in the list. */
const card = query.has("card");
document.body.classList.toggle("card", card);

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const colours = Object.entries(BRA_COLOURS);
let colour = colours[0][1];
let current: StyleName = (location.hash.slice(1) as StyleName);
if (!NAMES.includes(current)) current = NAMES[0];
let view: "worn" | "flat" = "worn";

// --- The pattern pieces, flat ------------------------------------------------

function drawings(name: StyleName): Drawing[] {
  const bikini = BIKINIS.find((b) => b.label.toLowerCase() === name);
  if (bikini) {
    const { pieces, strings, ties } = bikini.top;
    return [{ label: "Top", pieces, lines: strings, ties }, whole("Bottom", bikini.bottom ?? BIKINI_ONE)];
  }
  const set = LINGERIE.find((s) => s.label.toLowerCase() === name)!;
  const side = (label: string, { pieces, straps }: Side): Drawing => ({ label, pieces, lines: straps, ties: [] });
  return [
    side("Front", set.front), side("Back", set.back),
    whole(set.label === "Bodysuit" ? "Briefs (the foot)" : "Briefs", BRIEFS_ONE),
  ];
}

const shade = (hex: string, by: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * by).toString(16).padStart(2, "0")).join("")}`;
const PX = 7; // a centimetre, in pixels

/** A bow with two ends, hanging from a knot. */
const tie = ([x, y]: Point) => `<path d="M ${x} ${y} c -2.6 -2.4 -3.6 1.6 0 0 c 2.6 -2.4 3.6 1.6 0 0 M ${x} ${y} q -0.3 2 -1.3 4.5 M ${x} ${y} q 0.4 2.2 1.1 5"/><circle cx="${x}" cy="${y}" r="0.45"/>`;

function figure({ label, pieces, lines, ties, whole }: Drawing, id: string) {
  const trim = shade(colour, 0.68);
  const points = [...pieces.flatMap((p) => p.corners), ...(whole ? [...whole.edge, ...whole.edge.map(([x, y]): Point => [-x, y]), ...whole.strings.flat()] : []), ...lines.flat(), ...ties.map(([x, y]) => [x, y + 5] as Point)];
  const [x0, x1] = [Math.min(...points.map((p) => p[0])) - 2, Math.max(...points.map((p) => p[0])) + 2];
  const [y0, y1] = [Math.min(...points.map((p) => p[1])) - 2, Math.max(...points.map((p) => p[1])) + 2];
  const svg = `<svg viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" width="${(x1 - x0) * PX}" height="${(y1 - y0) * PX}" role="img" aria-label="${label}">
    <defs><pattern id="${id}" width="2" height="2" patternUnits="userSpaceOnUse">
      <rect width="2" height="2" fill="${trim}" opacity="0.22"/><path d="M0 0 L2 2 M2 0 L0 2" stroke="${trim}" stroke-width="0.12" fill="none"/>
      <circle cx="1" cy="1" r="0.45" fill="none" stroke="${trim}" stroke-width="0.18"/></pattern></defs>
    <g stroke="${trim}" stroke-width="0.45" fill="none" stroke-linecap="round" stroke-linejoin="round">
      ${lines.map((line) => `<path d="M ${line.join(" L ")}"/>`).join("")}
      ${pieces.map((piece) => `<path d="${outline(piece)}" fill="${piece.sheer ? `url(#${id})` : colour}"/>`).join("")}
      ${ties.map(tie).join("")}
    </g>${whole ? drawn(whole, colour, trim, `${id}-one`) : ""}</svg>`;
  const made = element("figure");
  made.innerHTML = svg; // drawn from our own numbers and colours only
  made.append(element("figcaption", {}, label));
  return made;
}

/** A tape laid along the pieces: ten centimetres, to the scale they are drawn at. */
const ruler = () => {
  const ticks = Array.from({ length: 11 }, (_, i) => `<path d="M ${i * PX} 0 v ${i % 5 ? 6 : 10}"/>`).join("");
  const made = element("div", { className: "tape-rule" });
  made.innerHTML = `<svg viewBox="0 0 ${10 * PX} 30" width="${10 * PX}" height="30" aria-hidden="true"><rect width="${10 * PX}" height="30" rx="3" fill="var(--color-tape)"/>
    <g stroke="var(--color-on-tape)" stroke-width="1">${ticks}</g></svg><span>10 cm</span>`;
  return made;
};

function drawFlat() {
  const flat = $("#flat");
  flat.replaceChildren(...drawings(current).map((d, i) => figure(d, `lace-${i}`)), ruler());
}

// --- The garment, in 3D ------------------------------------------------------

const canvas = $<HTMLCanvasElement>("#stage");
let renderer: THREE.WebGLRenderer | null = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: card, preserveDrawingBuffer: card });
} catch {
  renderer = null;
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
const garment = new THREE.Group();
const cord = new THREE.MeshStandardMaterial({ roughness: 0.85 });
const braColour = { value: new THREE.Color() };
const middle = { value: new THREE.Vector3() };
const trimColour = { value: new THREE.Color() };
const pattern = { value: 0 };
const gatherBelow = { value: -10 };
const cloth = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
cloth.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, { middle, braColour, trimColour, pattern, gatherBelow });
  shader.vertexShader = "attribute float lace;\nattribute vec3 place;\nvarying float vLace;\nvarying vec3 vPlace;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vPlace = place;\n vLace = lace;");
  shader.fragmentShader = "uniform vec3 braColour;\nuniform vec3 middle;\nvarying float vLace;\nvarying vec3 vPlace;\n" + PATTERN_UNIFORMS + PATTERN +
    shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n diffuseColor.rgb = patternOn(braColour);\n ${LACE}`);
};
scene.add(garment, new THREE.HemisphereLight(0xffffff, 0x6b625c, 1.25));
const sun = new THREE.DirectionalLight(0xffffff, 1.9);
sun.position.set(1.8, 1.8, 1.3);
scene.add(sun);
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true;
orbit.enablePan = false;
const still = card || matchMedia("(prefers-reduced-motion: reduce)").matches;
orbit.autoRotate = !still;
orbit.autoRotateSpeed = 1.4;
orbit.addEventListener("start", () => (orbit.autoRotate = false));

const stage = () => (card ? null : new THREE.Color(getComputedStyle(canvas).getPropertyValue("--color-stage").trim()));
const render = () => renderer && renderer.render(scene, camera);
const resize = () => {
  if (!renderer) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
};
addEventListener("resize", resize);

const cache = new Map<StyleName, Promise<{ baked: Baked; drape: Parameters<typeof dress>[0] }>>();
function load(name: StyleName) {
  if (!cache.has(name)) {
    cache.set(name, (async () => {
      const [baked, bin] = await Promise.all([
        fetch(`/gallery/${name}.json`).then((r) => r.json() as Promise<Baked>),
        fetch(`/gallery/${name}.bin`).then((r) => r.arrayBuffer()),
      ]);
      const [n, t] = [baked.vertices, baked.triangles];
      const positions = new Float32Array(bin, 0, n * 3);
      const indices = Uint32Array.from(new Uint16Array(bin, n * 12, t * 3));
      const lace = Float32Array.from(new Uint8Array(bin, n * 12 + t * 6, n));
      return { baked, drape: { positions, indices, lace, cords: baked.cords, rings: baked.rings, bows: baked.bows } };
    })());
  }
  return cache.get(name)!;
}

let showing = 0;
async function showWorn() {
  const asked = ++showing;
  const { baked, drape } = await load(current);
  if (asked !== showing || !renderer) return;
  braColour.value.set(colour);
  cord.color.set(shade(colour, 0.68));
  trimColour.value.set(shade(colour, 0.68));
  middle.value.set(0, 0, baked.middle);
  dress(drape, garment, cloth, cord);
  const box = new THREE.Box3().setFromObject(garment);
  const centre = box.getCenter(new THREE.Vector3());
  gatherBelow.value = (STYLES[current] as Style).ruched ? centre.y : -10;
  const size = box.getSize(new THREE.Vector3());
  garment.position.set(-centre.x, -centre.y, -centre.z);
  const far = Math.max(size.y, size.x * 0.9) / 2 / Math.tan(THREE.MathUtils.degToRad(15)) * 1.3;
  orbit.minDistance = far * 0.5;
  orbit.maxDistance = far * 2;
  const angle = card ? Math.PI / 5 : orbit.getAzimuthalAngle();
  camera.position.set(Math.sin(angle) * far, size.y * 0.12, Math.cos(angle) * far);
  orbit.target.set(0, 0, 0);
  orbit.update();
  canvas.dataset.ready = current;
  render();
}

// --- The page ------------------------------------------------------------------

const list = $("#designs");
const buttons = new Map<StyleName, HTMLButtonElement>();
for (const [heading, kind] of GROUPS) {
  const group = element("div", { className: "group" }, element("h3", {}, heading));
  const grid = element("div", { className: "cards" });
  for (const name of NAMES.filter((n) => STYLES[n].kind === kind)) {
    const picture = element("img", { src: `/gallery/${name}.png`, alt: "", width: 160, height: 160, loading: "lazy" });
    const button = element("button", { type: "button", className: "design" }, picture, element("span", {}, STYLES[name].label));
    button.addEventListener("click", () => choose(name));
    buttons.set(name, button);
    grid.append(button);
  }
  group.append(grid);
  list.append(group);
}

const prints = $("#prints") as HTMLSelectElement;
PRINTS.forEach((name, i) => prints.add(new Option(name, String(i))));
prints.addEventListener("change", () => {
  pattern.value = Number(prints.value);
  refresh();
});
const swatches = $("#colours");
colours.forEach(([name, value], i) => {
  const swatch = element("button", { type: "button", title: name, ariaLabel: name });
  swatch.style.background = value;
  swatch.setAttribute("aria-pressed", String(i === 0));
  swatch.addEventListener("click", () => {
    colour = value;
    for (const other of swatches.children) other.setAttribute("aria-pressed", String(other === swatch));
    refresh();
  });
  swatches.append(swatch);
});

function setView(next: "worn" | "flat") {
  view = next;
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-view]")) button.setAttribute("aria-pressed", String(button.dataset.view === next));
  $("#flat").hidden = next !== "flat" ;
  canvas.hidden = next === "flat";
  refresh();
}
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-view]")) button.addEventListener("click", () => setView(button.dataset.view as "worn" | "flat"));

function refresh() {
  $("#name").textContent = STYLES[current].label;
  for (const [name, button] of buttons) button.setAttribute("aria-pressed", String(name === current));
  if (view === "flat") drawFlat();
  else showWorn();
}
function choose(name: StyleName) {
  current = name;
  history.replaceState(null, "", `#${name}`);
  refresh();
}

if (!renderer) {
  // Without WebGL the pictures and the flat drawings still work.
  const problem = $("#problem");
  problem.textContent = "3D needs WebGL, which this browser does not have. The flat view still works.";
  problem.hidden = false;
  view = "flat";
  $("#flat").hidden = false;
  canvas.hidden = true;
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-view]")) button.setAttribute("aria-pressed", String(button.dataset.view === "flat"));
} else {
  resize();
  scene.background = stage();
  const frame = () => {
    requestAnimationFrame(frame);
    orbit.update();
    if (orbit.autoRotate || orbit.enableDamping) render();
  };
  if (!card) frame();
}
if (card) {
  // One garment on its own, for the pictures: `?card&name=triangle&colour=0`.
  current = (query.get("name") as StyleName) ?? current;
  colour = colours[Number(query.get("colour") ?? 0)][1];
  pattern.value = Number(query.get("print") ?? 0);
}
refresh();
