import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { girthAt } from "../src/model/girth.ts";
import { loadModel } from "../src/model/load-node.ts";
import { parseSize, sizeLabel, ukToCm, UK_BANDS, UK_CUPS } from "../src/model/sizes.ts";
import { solve } from "../src/model/solver.ts";

test("girth of a cylinder is its circumference", () => {
  const sides = 360;
  const radius = 0.1;
  const positions = new Float32Array(sides * 6);
  const triangles = new Uint32Array(sides * 6);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * 2 * Math.PI;
    positions.set([radius * Math.cos(a), 0, radius * Math.sin(a), radius * Math.cos(a), 1, radius * Math.sin(a)], i * 6);
    const j = (i + 1) % sides;
    triangles.set([i * 2, j * 2, i * 2 + 1, j * 2, j * 2 + 1, i * 2 + 1], i * 6);
  }
  expect(girthAt(positions, triangles, 0.5)).toBeCloseTo(2 * Math.PI * radius, 4);
});

test("UK sizes convert to measurements and back", () => {
  expect(ukToCm(34, "DD")).toEqual({ underbust: 34 * 2.54, bust: 39 * 2.54 });
  expect(parseSize(" 30 d ")).toEqual(ukToCm(30, "D"));
  for (const label of ["32Z", "33A", "A32", ""]) expect(parseSize(label)).toBeNull();
  for (const band of UK_BANDS) {
    for (const cup of UK_CUPS) {
      const { underbust, bust } = ukToCm(band, cup);
      expect(sizeLabel(underbust, bust)).toBe(`${band}${cup}`);
    }
  }
  expect(sizeLabel(75, 60)).toBeNull();
});

test("shipped assets contain no child or baby shapes (ADR-0003)", () => {
  const manifest = readFileSync(new URL("../public/model/manifest.json", import.meta.url), "utf8");
  const names: string[] = JSON.parse(manifest).targets.map((t: { name: string }) => t.name);
  expect(names.filter((n) => /baby|child|newborn/.test(n))).toEqual([]);
});

test("a size out of reach is reported, not faked", () => {
  const { reached, girths } = solve(loadModel(), { underbust: 75, bust: 250 });
  expect(reached).toBe(false);
  expect(girths.bust).toBeLessThan(250);
});
