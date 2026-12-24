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

/**
 * Bikini briefs, as the same kind of signed distance. The legs are cut higher in
 * front than behind, so that the seat stays covered.
 */
export function briefsCover(model: BodyModel): Float32Array {
  const { base, torso, manifest } = model;
  const crotch = crotchOf(model);
  const cover = new Float32Array(manifest.vertexCount).fill(-0.05);
  for (const v of new Set(torso)) {
    const x = Math.abs(base[v * 3]), y = base[v * 3 + 1], z = base[v * 3 + 2];
    // 1 in front of the body, 0 behind it.
    const front = Math.min(1, Math.max(0, (z + 0.04) / 0.12));
    const leg = crotch - 0.015 + (0.38 + 0.3 * front) * Math.max(0, x - 0.025);
    cover[v] = Math.max(-0.05, Math.min(0.05, crotch + 0.125 - y, y - leg));
  }
  return cover;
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
