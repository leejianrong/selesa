/** Tape-measure girth: slice the torso horizontally and take the convex hull's perimeter. */
type Point = [number, number];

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
 * Girth of the torso at height y. The cross-section is split into connected loops
 * so that arms are left out; the loop with the largest perimeter around x=0 wins.
 */
export function girthAt(positions: Float32Array, triangles: Uint32Array, y: number): number {
  const points = new Map<number, Point>(); // keyed by mesh edge
  const parent = new Map<number, number>();
  const find = (k: number): number => {
    let root = k;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(k, root);
    return root;
  };
  const vertices = positions.length / 3;
  const crossing = (a: number, b: number): number => {
    const key = a < b ? a * vertices + b : b * vertices + a;
    if (!points.has(key)) {
      const [i, j] = a < b ? [a * 3, b * 3] : [b * 3, a * 3];
      const t = (y - positions[i + 1]) / (positions[j + 1] - positions[i + 1]);
      points.set(key, [positions[i] + t * (positions[j] - positions[i]), positions[i + 2] + t * (positions[j + 2] - positions[i + 2])]);
      parent.set(key, key);
    }
    return key;
  };
  const cut: number[] = [];
  for (let f = 0; f < triangles.length; f += 3) {
    cut.length = 0;
    for (let e = 0; e < 3; e++) {
      const a = triangles[f + e];
      const b = triangles[f + ((e + 1) % 3)];
      if (positions[a * 3 + 1] >= y !== positions[b * 3 + 1] >= y) cut.push(crossing(a, b));
    }
    if (cut.length === 2) parent.set(find(cut[0]), find(cut[1]));
  }
  const loops = new Map<number, Point[]>();
  for (const [key, point] of points) {
    const root = find(key);
    if (!loops.has(root)) loops.set(root, []);
    loops.get(root)!.push(point);
  }
  let best = 0;
  for (const loop of loops.values()) {
    if (loop.some((p) => p[0] < 0) && loop.some((p) => p[0] > 0)) best = Math.max(best, hullPerimeter(loop));
  }
  return best;
}
