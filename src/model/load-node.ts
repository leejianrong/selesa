import { readFileSync } from "node:fs";
import { BodyModel } from "./body.ts";

export function loadModel(dir = new URL("../../public/model/", import.meta.url)): BodyModel {
  const manifest = JSON.parse(readFileSync(new URL("manifest.json", dir), "utf8"));
  const bytes = readFileSync(new URL("body.bin", dir));
  return new BodyModel(manifest, new Uint8Array(bytes).buffer);
}
