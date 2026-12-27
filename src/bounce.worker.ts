/** Works out a jump off the main thread: it takes a few seconds. */
import { bounce, type Motion, type Move } from "./model/bounce.ts";
import { BodyModel, type Manifest, type Shape } from "./model/body.ts";
import { ribcageShape } from "./model/measure.ts";
import type { Cup } from "./model/softbody.ts";

export type Request = { manifest: Manifest; bin: ArrayBuffer } | { id: number; shape: Shape; cups: Cup[] | null; move: Move; hold: number };
export interface Reply { id: number; motion: Motion }

let model: BodyModel;
addEventListener("message", ({ data }: MessageEvent<Request>) => {
  if ("manifest" in data) {
    model = new BodyModel(data.manifest, data.bin);
    return;
  }
  const motion = bounce(model, model.blend(data.shape), model.blend(ribcageShape(data.shape)), data.cups, data.move, data.hold);
  postMessage({ id: data.id, motion } satisfies Reply);
});
