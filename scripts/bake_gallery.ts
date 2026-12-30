/**
 * Bakes each bikini and lingerie set, fitted once to a 34C body, into
 * public/gallery for the gallery page (gallery.html), which shows them without
 * a body: `<style>.json` describes the garment, `<style>.bin` holds its mesh
 * (float32 positions, uint16 triangle indices padded to 4 bytes, uint8 lace).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { defaultShape } from "../src/model/body.ts";
import { drape } from "../src/model/drape.ts";
import { loadModel } from "../src/model/load-node.ts";
import { ribcageShape } from "../src/model/measure.ts";
import { buildFor, sizeToCm } from "../src/model/sizes.ts";
import { solve } from "../src/model/solver.ts";
import { wear } from "../src/model/softbody.ts";
import { STYLES, type StyleName } from "../src/model/styles.ts";

const out = process.argv[2] ?? "public/gallery";
mkdirSync(out, { recursive: true });
const model = loadModel();
const base = defaultShape();
base.weight = buildFor(sizeToCm(34, "C"));
const { shape, positions } = solve(model, sizeToCm(34, "C"), undefined, base);
const flat = model.blend(ribcageShape(shape));

const names = (Object.keys(STYLES) as StyleName[]).filter((name) => STYLES[name].kind !== "bra");
for (const name of names) {
  const worn = wear(model, positions, flat, STYLES[name]);
  const made = drape(model, worn.positions, worn.cups, name)!;
  const count = made.positions.length / 3;
  if (count > 65535) throw new Error(`${name}: too many vertices for 16-bit indices`);
  const indices = Uint16Array.from(made.indices);
  const lace = Uint8Array.from(made.lace, (v) => Math.round(v));
  const pad = (4 - ((indices.byteLength + lace.byteLength) % 4)) % 4;
  const bin = Buffer.concat([Buffer.from(made.positions.buffer, made.positions.byteOffset, made.positions.byteLength), Buffer.from(indices.buffer), Buffer.from(lace.buffer), Buffer.alloc(pad)]);
  const nipple = model.manifest.landmarks.nipple;
  writeFileSync(`${out}/${name}.bin`, bin);
  const round = (p: number[]) => p.map((v) => Math.round(v * 1e5) / 1e5);
  writeFileSync(`${out}/${name}.json`, JSON.stringify({
    name, label: STYLES[name].label, kind: STYLES[name].kind, vertices: count, triangles: indices.length / 3,
    middle: worn.positions[nipple * 3 + 2],
    cords: made.cords.map((line) => line.map(round)),
    bows: made.bows.map(({ at, out }) => ({ at: round(at), out: round(out) })),
    rings: (made.rings ?? []).map(({ at, out }) => ({ at: round(at), out: round(out) })),
  }));
  console.log(name, count, "vertices", (bin.length / 1024).toFixed(0), "KB");
}
