/** Cross-sections of the mesh, and tape-measure girth from them. */
export type Point = [number, number];

export function hullPerimeter(points: Point[]): number {
  if (points.length < 2) return 0;
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Point[]) => {
    const hull: Point[] = [];
    for (const p of list) {
      while (hull.length > 1 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
      hull.push(p);
    }
    hull.pop();
    return hull;
  };
  const hull = [...half(sorted), ...half([...sorted].reverse())];
  return hull.reduce((sum, p, i) => {
    const q = hull[(i + 1) % hull.length];
    return sum + Math.hypot(q[0] - p[0], q[1] - p[1]);
  }, 0);
}

/**
 * Cuts the mesh with the plane `position[axis] = at`. Each point keeps the other
 * two coordinates in x, y, z order; segments are pairs of point keys.
 */
export function crossSection(positions: Float32Array, triangles: Uint32Array, axis: 0 | 1, at: number) {
  const [u, v] = axis === 0 ? [1, 2] : [0, 2];
  const points = new Map<number, Point>(); // keyed by mesh edge
  const segments: [number, number][] = [];
  const vertices = positions.length / 3;
  const crossing = (a: number, b: number): number => {
    const key = a < b ? a * vertices + b : b * vertices + a;
    if (!points.has(key)) {
      const [i, j] = a < b ? [a * 3, b * 3] : [b * 3, a * 3];
      const t = (at - positions[i + axis]) / (positions[j + axis] - positions[i + axis]);
      const lerp = (k: number) => positions[i + k] + t * (positions[j + k] - positions[i + k]);
      points.set(key, [lerp(u), lerp(v)]);
    }
    return key;
  };
  const cut: number[] = [];
  for (let f = 0; f < triangles.length; f += 3) {
    cut.length = 0;
    for (let e = 0; e < 3; e++) {
      const a = triangles[f + e];
      const b = triangles[f + ((e + 1) % 3)];
      if (positions[a * 3 + axis] >= at !== positions[b * 3 + axis] >= at) cut.push(crossing(a, b));
    }
    if (cut.length === 2) segments.push([cut[0], cut[1]]);
  }
  return { points, segments };
}

/**
 * Girth of the torso at height y. The cross-section is split into connected loops
 * so that arms are left out: the tape goes round the largest loop crossing x=0, and
 * round any loop within its width, such as a breast hanging below where it joins.
 */
export function girthAt(positions: Float32Array, triangles: Uint32Array, y: number): number {
  const { points, segments } = crossSection(positions, triangles, 1, y);
  const parent = new Map([...points.keys()].map((k) => [k, k]));
  const find = (k: number): number => {
    let root = k;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(k, root);
    return root;
  };
  for (const [a, b] of segments) parent.set(find(a), find(b));
  const loops = new Map<number, Point[]>();
  for (const [key, point] of points) {
    const root = find(key);
    if (!loops.has(root)) loops.set(root, []);
    loops.get(root)!.push(point);
  }
  let torso: Point[] = [];
  let best = 0;
  for (const loop of loops.values()) {
    if (!loop.some((p) => p[0] < 0) || !loop.some((p) => p[0] > 0)) continue;
    const length = hullPerimeter(loop);
    if (length > best) [torso, best] = [loop, length];
  }
  if (!best) return 0;
  const left = Math.min(...torso.map((p) => p[0]));
  const right = Math.max(...torso.map((p) => p[0]));
  const inFront = [...loops.values()].filter((loop) => loop !== torso && loop.every((p) => p[0] > left && p[0] < right));
  return hullPerimeter(torso.concat(...inFront));
}
