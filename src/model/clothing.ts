/**
 * A sports top and shorts painted onto the skin. Each vertex gets a signed distance
 * in metres from the garment edge, positive inside, taken from the base mesh so
 * that the clothing follows every shape and has smooth hems.
 */
import type { BodyModel } from "./body.ts";

/** The lowest point on the midline, where the legs part. */
function crotchOf({ base, torso }: BodyModel): number {
  let crotch = Infinity;
  for (const v of torso) if (Math.abs(base[v * 3]) < 0.001 && base[v * 3 + 1] < crotch) crotch = base[v * 3 + 1];
  return crotch;
}

/** The height of a bikini's hip strings, on the unshaped body: higher at the sides. */
const stringAt = (crotch: number, x: number) => crotch + 0.102 + 0.2 * Math.max(0, Math.abs(x) - 0.08);

/**
 * Tie-side string bikini briefs: a narrow V in front and a wider one behind, hung
 * from a string round the hips. `panel` is a signed distance like the clothes';
 * `string` is each vertex's height above the string's middle.
 */
export function briefsCover(model: BodyModel): { panel: Float32Array; string: Float32Array; crotch: number } {
  const { base, torso, manifest } = model;
  const crotch = crotchOf(model);
  const panel = new Float32Array(manifest.vertexCount).fill(-0.05);
  const string = new Float32Array(manifest.vertexCount).fill(1);
  for (const v of new Set(torso)) {
    const x = base[v * 3], y = base[v * 3 + 1], z = base[v * 3 + 2];
    const waist = stringAt(crotch, x);
    const t = Math.min(1, Math.max(0, (y - crotch) / (waist - crotch)));
    // 1 in front of the body, 0 behind it.
    const front = Math.min(1, Math.max(0, (z + 0.02) / 0.05));
    const half = front * (0.023 + 0.062 * t ** 1.4) + (1 - front) * (0.036 + 0.09 * t);
    panel[v] = Math.max(-0.05, Math.min(0.05, half - Math.abs(x), waist - y, y - (crotch - 0.035)));
    string[v] = y - waist;
  }
  return { panel, string, crotch };
}

/**
 * Where the strings tie, on each hip towards the front, as worn: the point and the
 * way it faces, left (positive x) then right.
 */
export function hipTies(model: BodyModel, positions: Float32Array): { at: [number, number, number]; out: [number, number, number] }[] {
  const { base, torsoVertices } = model;
  const crotch = crotchOf(model);
  return [1, -1].map((side) => {
    const out: [number, number, number] = [side * 0.84, 0, 0.54];
    const reach = (v: number) => positions[v * 3] * out[0] + positions[v * 3 + 2] * out[2];
    let best = -1;
    for (const v of torsoVertices) {
      if (base[v * 3] * side <= 0 || Math.abs(base[v * 3 + 1] - stringAt(crotch, base[v * 3])) > 0.012) continue;
      if (best < 0 || reach(v) > reach(best)) best = v;
    }
    return { at: [positions[best * 3], positions[best * 3 + 1], positions[best * 3 + 2]], out };
  });
}

/** `top: false` leaves the shorts alone, for when a bra is worn instead. */
export function clothingCover(model: BodyModel, { top: withTop = true } = {}): Float32Array {
  const { base, torso, manifest } = model;
  const nippleX = base[manifest.landmarks.nipple * 3];
  const nippleY = base[manifest.landmarks.nipple * 3 + 1];
  const onTorso = new Set(torso);
  const crotch = crotchOf(model);

  const cover = new Float32Array(manifest.vertexCount).fill(-0.01);
  for (const v of onTorso) {
    const x = Math.abs(base[v * 3]);
    const y = base[v * 3 + 1];
    // The hem sits low because large cups draw skin down from well below the nipple.
    const top = Math.min(y - (nippleY - 0.18), nippleY + 0.135 - y);
    const strap = Math.min(0.022 - Math.abs(x - nippleX), y - nippleY, nippleY + 0.2 - y);
    const shorts = Math.min(y - (crotch - 0.05), crotch + 0.14 - y);
    cover[v] = withTop ? Math.max(top, strap, shorts) : shorts;
  }
  return cover;
}
