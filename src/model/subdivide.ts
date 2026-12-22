/**
 * One round of Loop subdivision, to draw the coarse mesh as a smooth surface.
 * Display only: measurements and topology stay on the original mesh.
 */
export function subdivider(triangles: Uint32Array, vertexCount: number) {
  const edges = new Map<number, { a: number; b: number; wings: number[]; index: number }>();
  const neighbours = Array.from({ length: vertexCount }, () => new Set<number>());
  const edge = (a: number, b: number) => {
    const key = Math.min(a, b) * vertexCount + Math.max(a, b);
    let found = edges.get(key);
    if (!found) edges.set(key, (found = { a, b, wings: [], index: vertexCount + edges.size }));
    return found;
  };
  const out = new Uint32Array(triangles.length * 4);
  for (let f = 0; f < triangles.length; f += 3) {
    const corner = [triangles[f], triangles[f + 1], triangles[f + 2]];
    const mid = corner.map((a, k) => {
      const b = corner[(k + 1) % 3];
      neighbours[a].add(b);
      neighbours[b].add(a);
      const e = edge(a, b);
      e.wings.push(corner[(k + 2) % 3]);
      return e.index;
    });
    out.set([corner[0], mid[0], mid[2], mid[0], corner[1], mid[1], mid[2], mid[1], corner[2], mid[0], mid[1], mid[2]], f * 4);
  }
  const list = [...edges.values()];
  const rings = neighbours.map((set) => [...set]);
  const count = vertexCount + list.length;

  return {
    triangles: out,
    count,
    /** Refines any per-vertex data with `size` numbers per vertex. */
    apply(data: Float32Array, size: number, target: Float32Array = new Float32Array(count * size)) {
      for (let v = 0; v < vertexCount; v++) {
        const ring = rings[v];
        const beta = ring.length > 3 ? 3 / (8 * ring.length) : 3 / 16;
        for (let k = 0; k < size; k++) {
          let sum = 0;
          for (const n of ring) sum += data[n * size + k];
          target[v * size + k] = ring.length ? (1 - ring.length * beta) * data[v * size + k] + beta * sum : data[v * size + k];
        }
      }
      for (const { a, b, wings, index } of list) {
        for (let k = 0; k < size; k++) {
          const ends = data[a * size + k] + data[b * size + k];
          target[index * size + k] = wings.length === 2
            ? (3 * ends + data[wings[0] * size + k] + data[wings[1] * size + k]) / 8
            : ends / 2;
        }
      }
      return target;
    },
  };
}
