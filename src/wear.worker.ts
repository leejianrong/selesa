/** Puts the bra on off the main thread: it takes long enough to be felt. */
import { BodyModel, type Manifest, type Shape } from "./model/body.ts";
import { braCover } from "./model/bra.ts";
import { ribcageShape } from "./model/measure.ts";
import { wear } from "./model/softbody.ts";

export type Request = { manifest: Manifest; bin: ArrayBuffer } | { id: number; shape: Shape };
export interface Reply { id: number; positions: Float32Array; cover: Float32Array }

let model: BodyModel;
addEventListener("message", ({ data }: MessageEvent<Request>) => {
  if ("manifest" in data) {
    model = new BodyModel(data.manifest, data.bin);
    return;
  }
  const worn = wear(model, model.blend(data.shape), model.blend(ribcageShape(data.shape)));
  const reply: Reply = { id: data.id, positions: worn.positions, cover: braCover(model, worn.positions, worn.cups) };
  postMessage(reply);
});
