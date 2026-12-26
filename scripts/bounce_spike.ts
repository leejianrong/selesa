/**
 * The M2 spike: can the soft-body solve keep up frame by frame? A jump on the
 * spot, without a bra and in one, timed. `node scripts/bounce_spike.ts` prints
 * the times; with a folder, it also writes each frame's mesh there.
 */
import { writeFileSync } from "node:fs";
import { defaultShape } from "../src/model/body.ts";
import { braCover } from "../src/model/bra.ts";
import { breastTriangles, selfIntersections } from "../src/model/checks.ts";
import { loadModel } from "../src/model/load-node.ts";
import { ribcageShape } from "../src/model/measure.ts";
import { buildFor, sizeToCm } from "../src/model/sizes.ts";
import { softBody, stepper, TISSUE, unload, wear, withSkin } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";
import { STYLES } from "../src/model/styles.ts";

const model = loadModel();
const triangles = breastTriangles(model);
const out = process.argv[2];

/** A jump every 0.62 s: half in the air, half landing and pushing off. */
const PERIOD = 0.62, FLIGHT = 0.31, G = 9.81;
const SPEED = (G * FLIGHT) / 2; // at take-off
const PUSH = (2 * SPEED) / (PERIOD - FLIGHT); // upwards, on the ground
/** The chest's height and what is felt as gravity, at a time. Starts at take-off. */
function jump(time: number) {
  const t = time % PERIOD;
  if (t < FLIGHT) return { height: SPEED * t - (G * t * t) / 2, gravity: 0 };
  const g = t - FLIGHT;
  return { height: -SPEED * g + (PUSH * g * g) / 2, gravity: G + PUSH };
}
/** The share of its speed the tissue loses in a second. */
const DAMPING = 8;

const FPS = 30;
const cases = [[34, "C"], [34, "DD"], [38, "G"], [48, "J"]] as const;
const ms = (from: number) => performance.now() - from;

for (const [band, cup] of cases) {
  const base = defaultShape();
  const want = sizeToCm(band, cup);
  base.weight = buildFor(want);
  const { shape, positions } = solve(model, want, undefined, base);
  const flat = model.blend(ribcageShape(shape));
  for (const bra of [false, true]) {
    const worn = bra ? wear(model, positions, flat, STYLES.soft) : null;
    const still = worn ? worn.positions : positions;
    const ready = performance.now();
    const body = softBody(model, positions, flat);
    const rest = unload(body, TISSUE);
    const cups = worn ? worn.cups.filter((c) => c.particles.length) : [];
    for (const substeps of [20, 10, 6]) {
      const dt = 1 / FPS / substeps;
      const { x, step } = stepper(body, rest, TISSUE, body.shape, cups);
      // At rest before the first jump.
      for (let n = 0; n < 600; n++) step(1 / 600, G, Math.min(1, n / 240), 0.97);
      const settled = x.slice();
      const startup = ms(ready);
      const times: number[] = [];
      let most = 0, crossed = 0, blown = false;
      const nipple = body.skin.get(model.manifest.landmarks.nipple)!;
      const frames: number[][] = [];
      for (let frame = 0; frame < Math.round(FPS * PERIOD * 4); frame++) {
        const from = performance.now();
        for (let n = 0; n < substeps; n++) step(dt, jump(frame / FPS + n * dt).gravity, 1, Math.exp(-DAMPING * dt));
        const moved = withSkin(body, still, x.map((v, k) => v - settled[k]));
        // Skin vertices hold their movement: add it to the body as it stands.
        const mesh = still.slice();
        for (const [v] of body.skin) for (let d = 0; d < 3; d++) mesh[v * 3 + d] += moved[v * 3 + d];
        times.push(ms(from));
        const off = x[nipple * 3 + 1] - settled[nipple * 3 + 1];
        most = Math.max(most, Math.abs(off));
        if (!Number.isFinite(off) || Math.abs(off) > 0.3) blown = true;
        if (frame % 3 === 0) crossed = Math.max(crossed, selfIntersections(mesh, triangles));
        if (out && substeps === 20 && frame < Math.round(FPS * PERIOD * 2)) {
          const height = jump((frame + 1) / FPS).height;
          frames.push(Array.from(mesh, (v, k) => (k % 3 === 1 ? v + height : v)));
        }
      }
      times.sort((a, b) => a - b);
      const median = times[times.length >> 1], slow = times[Math.floor(times.length * 0.95)];
      console.log(`${band}${cup} ${bra ? "in the soft bra" : "without a bra "} ${substeps} steps a frame: ` +
        `median ${median.toFixed(1)} ms, 95th ${slow.toFixed(1)} ms; nipple moves ${(most * 100).toFixed(1)} cm; ` +
        `crossing ${crossed}${blown ? "; BLEW UP" : ""}; ${(body.tets.length / 4)} tetrahedra; start ${startup.toFixed(0)} ms`);
      if (frames.length) {
        const cover = worn ? Array.from(braCover(model, still, worn.cups, STYLES.soft)) : null;
        writeFileSync(`${out}/${band}${cup}-${bra ? "bra" : "bare"}.json`, JSON.stringify({ frames, cover }));
      }
    }
  }
}
