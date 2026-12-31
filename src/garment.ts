/** Fabric, cords and bows of a garment (drape.ts) as three.js meshes: shared by the body view and the gallery. */
import * as THREE from "three";
import type { Drape } from "./model/drape.ts";

/** Lace is as solid as the rest: a paler net with rings, never a window. Goes in a fragment shader after the colour is set. */
export const LACE = `if (vLace > 0.5) {
          vec2 uv = vec2(atan(vPlace.x, vPlace.z - (middle.z - 0.12)) * 0.15, vPlace.y) / 0.009;
          vec2 net = abs(fract(vec2(uv.x + uv.y, uv.x - uv.y)) - 0.5);
          float ring = abs(length(fract(uv) - 0.5) - 0.24);
          float thread = max(step(0.4, max(net.x, net.y)), 1.0 - step(0.07, ring));
          diffuseColor.rgb = mix(mix(braColour, vec3(0.62), 0.45), braColour * 0.85, thread);
        }`;

/** Prints worn by a fabric set, in the order the shader numbers them (0 is plain). */
export const PRINTS = ["Plain", "Stripe", "Gingham", "Dots", "Leopard", "Knit", "Flower"] as const;

/**
 * A print in the second colour over the fabric, laid out on the body at rest
 * (`place`, round the body's axis like artwork), and ripples for gathered fabric.
 * Needs `middle`, `vPlace`, `pattern`, `gatherBelow` and `trimColour` declared.
 */
export const PATTERN = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float blob(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 patternOn(vec3 fabric) {
    float axis = middle.z - 0.12;
    vec2 at = vec2(atan(vPlace.x, vPlace.z - axis) * 0.13, vPlace.y);
    vec3 ink = trimColour;
    if (pattern > 0.5 && pattern < 1.5) fabric = mix(fabric, ink, step(0.5, fract(at.y / 0.016)));
    else if (pattern < 2.5 && pattern > 1.5) fabric = mix(fabric, ink, 0.5 * (step(0.5, fract(at.x / 0.012)) + step(0.5, fract(at.y / 0.012))) * 0.8);
    else if (pattern < 3.5 && pattern > 2.5) {
      vec2 c = at / 0.011; c.x += 0.5 * mod(floor(c.y), 2.0);
      fabric = mix(fabric, ink, 1.0 - smoothstep(0.2, 0.26, length(fract(c) - 0.5)));
    } else if (pattern < 4.5 && pattern > 3.5) {
      float n = blob(at / 0.012);
      float rosette = 1.0 - smoothstep(0.0, 0.05, abs(n - 0.55));
      fabric = mix(mix(fabric, fabric * 0.78, step(0.55, n)), ink, rosette);
    } else if (pattern < 5.5 && pattern > 4.5) {
      vec2 c = at / 0.0035;
      float v = abs(fract(c.x) - 0.5) * 2.0;
      fabric = mix(fabric, ink, 0.55 * smoothstep(0.35, 0.65, abs(fract(c.y + v * 0.6) - 0.5) * 2.0));
    } else if (pattern > 5.5) {
      vec2 c = at / 0.03, cell = floor(c), q = fract(c) - 0.5 - 0.22 * (vec2(hash(cell), hash(cell + 7.0)) - 0.5);
      float shape = 0.2 * (0.72 + 0.28 * cos(5.0 * atan(q.y, q.x)));
      fabric = mix(fabric, ink, (1.0 - smoothstep(shape - 0.02, shape, length(q))) * step(0.35, hash(cell + 3.0)));
    }
    // Gathers: ripples across the bottom that fade towards the middle.
    if (gatherBelow > -9.0 && vPlace.y < gatherBelow) {
      float ripple = sin(vPlace.y * 700.0 + vPlace.x * 90.0);
      fabric *= 1.0 - 0.3 * (0.5 + 0.5 * ripple) * smoothstep(0.01, 0.07, abs(vPlace.x));
    }
    return fabric;
  }\n`;

export const PATTERN_UNIFORMS = "uniform float pattern;\nuniform float gatherBelow;\nuniform vec3 trimColour;\n";

const gold = new THREE.MeshStandardMaterial({ color: 0xd9ae4a, roughness: 0.3, metalness: 0.75 });

export const empty = (group: THREE.Group) => {
  for (const mesh of group.children as THREE.Mesh[]) mesh.geometry.dispose();
  group.clear();
};

/** Draws a garment into a group, in place of what was there. */
export function dress(drape: Pick<Drape, "positions" | "place" | "lace" | "indices" | "cords" | "bows"> & { rings?: Drape["rings"] } | null, into: THREE.Group, cloth: THREE.Material, cord: THREE.Material) {
  empty(into);
  if (!drape) return;
  const fabric = new THREE.Mesh(new THREE.BufferGeometry(), cloth);
  fabric.geometry.setAttribute("position", new THREE.BufferAttribute(drape.positions, 3));
  fabric.geometry.setAttribute("place", new THREE.BufferAttribute(drape.place ?? drape.positions, 3));
  fabric.geometry.setAttribute("lace", new THREE.BufferAttribute(drape.lace, 1));
  fabric.geometry.setIndex(new THREE.BufferAttribute(drape.indices, 1));
  fabric.geometry.computeVertexNormals();
  into.add(fabric);
  const add = (curve: THREE.Curve<THREE.Vector3>, segments: number, radius = 0.0022) =>
    into.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 6), cord));
  for (const line of drape.cords) {
    const points = line.map((p) => new THREE.Vector3(...p)).filter((p, i, all) => i === 0 || p.distanceTo(all[i - 1]) > 1e-5);
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]));
    add(path, Math.max(64, points.length * 2));
  }
  for (const { at, out, kind } of drape.rings ?? []) {
    if (kind) {
      // A bar lies across the string; a bead sits on it.
      const piece = new THREE.Mesh(kind === "bar" ? new THREE.CylinderGeometry(0.0018, 0.0018, 0.014, 10) : new THREE.SphereGeometry(0.0034, 10, 8), kind === "bar" ? gold : cord);
      if (kind === "bar") piece.rotation.z = Math.PI / 2;
      piece.position.set(...at).addScaledVector(new THREE.Vector3(...out), 0.003);
      into.add(piece);
      continue;
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0075, 0.0019, 8, 24), gold);
    ring.position.set(...at).addScaledVector(new THREE.Vector3(...out), 0.004);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...out));
    into.add(ring);
  }
  for (const { at, out } of drape.bows) {
    const out3 = new THREE.Vector3(...out);
    const along = new THREE.Vector3(out[2], 0, -out[0]); // level, along the skin
    const up = new THREE.Vector3(0, 1, 0);
    const knot = new THREE.Vector3(...at).addScaledVector(out3, 0.004);
    const point = (a: number, h: number, o = 0) => knot.clone().addScaledVector(along, a).addScaledVector(up, h).addScaledVector(out3, o);
    for (const s of [-1, 1]) {
      add(new THREE.CatmullRomCurve3([point(0, 0), point(s * 0.013, 0.012, 0.002), point(s * 0.028, 0.006, 0.003), point(s * 0.022, -0.008, 0.002), point(0, 0)]), 24);
      add(new THREE.CatmullRomCurve3([point(0, 0), point(s * 0.008, -0.025, 0.006), point(s * 0.011, -0.055, 0.009), point(s * 0.017, -0.09 - s * 0.008, 0.01)]), 24);
    }
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), cord);
    bead.position.copy(knot);
    into.add(bead);
  }
}

