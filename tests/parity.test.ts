import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { defaultShape } from "../src/model/body.ts";
import { loadModel } from "../src/model/load-node.ts";

const fixture = JSON.parse(readFileSync(new URL("fixtures/parity.json", import.meta.url), "utf8"));
const model = loadModel();

test("blended vertices match Anny within 0.1 mm", () => {
  let worst = 0;
  for (const { shape, vertices } of fixture.cases) {
    const out = model.blend({ ...defaultShape(), ...shape });
    for (let i = 0; i < vertices.length / 3; i++) {
      // Anny is Z up and faces -Y; this app is Y up and faces +Z.
      const [x, y, z] = vertices.slice(i * 3, i * 3 + 3);
      const v = i * fixture.stride * 3;
      worst = Math.max(worst, Math.hypot(out[v] - x, out[v + 1] - z, out[v + 2] + y));
    }
  }
  expect(worst).toBeLessThan(0.0001);
});
