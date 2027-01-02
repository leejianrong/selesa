import { expect, test } from "vitest";
import { sizeToCm } from "../src/model/sizes.ts";
import { type BodySpec, decodeSpec, defaultSpec, encodeSpec, SLIDER_NAMES, SLIDERS } from "../src/model/spec.ts";

test("a body survives the trip through a link", () => {
  const spec = { ...defaultSpec(), ...sizeToCm(38, "F", "US"), system: "US" as const, unit: "in" as const, tone: 9, bra: 3, braStyle: "plunge" as const, trim: 1, autoBuild: false };
  for (const name of SLIDER_NAMES) spec.sliders[name] = SLIDERS[name][1];
  expect(decodeSpec(`#${encodeSpec(spec)}`)).toEqual(spec);
  expect(decodeSpec(encodeSpec(defaultSpec()))).toEqual(defaultSpec());
  expect(decodeSpec("v=1&bra=99")).toMatchObject({ bra: 13 });
  expect(decodeSpec("v=1&bra=none")).toMatchObject({ bra: null });
  // A link from before there were styles is a soft cup, as is a style we lack.
  expect(encodeSpec(decodeSpec("v=1&bra=1") as BodySpec)).not.toContain("style");
  expect(decodeSpec("v=1&bra=1")).toMatchObject({ bra: 1, braStyle: "soft" });
  expect(decodeSpec("v=1&bra=1&style=corset")).toMatchObject({ braStyle: "soft" });
  expect(decodeSpec("v=1&bra=1&trim=99")).toMatchObject({ trim: 13 });
  expect(decodeSpec("v=1&bra=1&trim=x")).toMatchObject({ trim: null });
  expect(decodeSpec("v=1&bra=1&style=sports")).toMatchObject({ braStyle: "sports" });
});

test("a link cannot undress the body or go outside what the model allows", () => {
  const spec = decodeSpec("v=1&age=12&sag=9&underbust=5&bust=abc&tone=99&unclothed=1");
  if (typeof spec === "string") throw new Error(spec);
  expect(spec.sliders.age).toBe(25);
  expect(spec.sliders.sag).toBe(SLIDERS.sag[1]);
  expect(spec.underbust).toBe(60);
  expect(spec.bust).toBe(defaultSpec().bust);
  expect(spec.tone).toBe(8); // `tone` is the old six-tone scale, clamped to its deepest
  expect(decodeSpec("v=1&skin=99")).toMatchObject({ tone: 9 });
  // An old link's tone opens the nearest of the ten: its default (2) is today's default.
  expect(decodeSpec("v=1&tone=2")).toMatchObject({ tone: defaultSpec().tone });
  expect(decodeSpec("v=1&tone=0")).toMatchObject({ tone: 0 });
  expect(Object.keys(spec)).toEqual(Object.keys(defaultSpec()));
});

test("a build that follows the size says so, and older links keep the average", () => {
  expect(defaultSpec().autoBuild).toBe(true);
  expect(encodeSpec(defaultSpec())).toContain("build=auto");
  // Before builds followed the size, a link left the average build out.
  expect(decodeSpec("v=1&underbust=75&bust=100")).toMatchObject({ autoBuild: false, sliders: { build: 0.5 } });
  expect(decodeSpec("v=1&build=0.8")).toMatchObject({ autoBuild: false, sliders: { build: 0.8 } });
  // One set by hand to the average stays there.
  const set = { ...defaultSpec(), autoBuild: false };
  expect(encodeSpec(set)).not.toContain("build");
  expect(decodeSpec(encodeSpec(set))).toEqual(set);
});

test("the frame is saved in a link, and a link without it is neutral", () => {
  const spec = defaultSpec();
  Object.assign(spec.sliders, { ribWidth: 0.4, ribDepth: -0.6, shoulders: 1, slope: -0.3 });
  expect((decodeSpec(encodeSpec(spec)) as BodySpec).sliders).toEqual(spec.sliders);
  expect(encodeSpec(defaultSpec())).not.toMatch(/rib|shoulders|slope/);
  const old = decodeSpec("v=1&underbust=75&bust=93") as BodySpec;
  expect([old.sliders.ribWidth, old.sliders.ribDepth, old.sliders.shoulders, old.sliders.slope]).toEqual([0, 0, 0, 0]);
});

test("the pose is saved in a link, and a link without one stands", () => {
  const spec = { ...defaultSpec(), pose: "sway" as const };
  expect(encodeSpec(spec)).toContain("pose=sway");
  expect(decodeSpec(encodeSpec(spec))).toEqual(spec);
  expect(encodeSpec(defaultSpec())).not.toContain("pose");
  expect(decodeSpec("v=1&underbust=75&bust=93")).toMatchObject({ pose: "standing" });
  expect(decodeSpec("v=1&pose=handstand")).toMatchObject({ pose: "standing" });
  expect(decodeSpec(encodeSpec({ ...spec, posture: 0.6 }))).toEqual({ ...spec, posture: 0.6 });
  expect(encodeSpec(defaultSpec())).not.toContain("posture");
  expect(decodeSpec("v=1&posture=9")).toMatchObject({ posture: 1 });
  expect(decodeSpec("v=1&underbust=75&bust=93")).toMatchObject({ posture: 0 });
});

test("a link from another version is not guessed at", () => {
  expect(decodeSpec("#v=2&bust=90")).toBe("unknown");
  expect(decodeSpec("#anything")).toBe("none");
  expect(decodeSpec("")).toBe("none");
});
