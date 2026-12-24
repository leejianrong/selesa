/** Puts the bra on off the main thread: it takes long enough to be felt. */
import { BodyModel, type Manifest, type Shape } from "./model/body.ts";
import { braCover, halterStrings, type Point } from "./model/bra.ts";
import { ribcageShape } from "./model/measure.ts";
import { wear } from "./model/softbody.ts";
import { type StyleName, STYLES } from "./model/styles.ts";

export type Request = { manifest: Manifest; bin: ArrayBuffer } | { id: number; shape: Shape; style: StyleName };
export interface Reply { id: number; style: StyleName; positions: Float32Array; cover: Float32Array; strings: Point[][] }

let model: BodyModel;
addEventListener("message", ({ data }: MessageEvent<Request>) => {
  if ("manifest" in data) {
    model = new BodyModel(data.manifest, data.bin);
    return;
  }
  const worn = wear(model, model.blend(data.shape), model.blend(ribcageShape(data.shape)), STYLES[data.style]);
  const reply: Reply = { id: data.id, style: data.style, positions: worn.positions, cover: braCover(model, worn.positions, worn.cups, STYLES[data.style]), strings: halterStrings(model, worn.positions, worn.cups, STYLES[data.style]) };
  postMessage(reply);
});
