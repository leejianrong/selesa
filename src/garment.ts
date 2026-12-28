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

export const empty = (group: THREE.Group) => {
  for (const mesh of group.children as THREE.Mesh[]) mesh.geometry.dispose();
  group.clear();
};

/** Draws a garment into a group, in place of what was there. */
export function dress(drape: Pick<Drape, "positions" | "place" | "lace" | "indices" | "cords" | "bows"> | null, into: THREE.Group, cloth: THREE.Material, cord: THREE.Material) {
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

