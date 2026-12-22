/** UK sizes. A size means: underbust = band inches, bust = band + cup step inches. */
export const UK_CUPS = ["AA", "A", "B", "C", "D", "DD", "E", "F", "FF", "G", "GG", "H", "HH", "J"];
export const UK_BANDS = [24, 26, 28, 30, 32, 34, 36, 38, 40, 42];
export const CM_PER_INCH = 2.54;

export function ukToCm(band: number, cup: string): { underbust: number; bust: number } {
  const step = UK_CUPS.indexOf(cup);
  if (step < 0) throw new Error(`unknown UK cup ${cup}`);
  return { underbust: band * CM_PER_INCH, bust: (band + step) * CM_PER_INCH };
}

/** "32A" or "30 dd" to measurements; null if it is not a UK size we know. */
export function parseSize(label: string): { underbust: number; bust: number } | null {
  const match = /^\s*(\d{2})\s*([a-j]{1,2})\s*$/i.exec(label);
  if (!match) return null;
  const band = Number(match[1]);
  const cup = match[2].toUpperCase();
  return UK_BANDS.includes(band) && UK_CUPS.includes(cup) ? ukToCm(band, cup) : null;
}

/** The nearest UK size, or null when the measurements fall outside the table. */
export function sizeLabel(underbust: number, bust: number): string | null {
  const band = 2 * Math.round(underbust / CM_PER_INCH / 2);
  const cup = UK_CUPS[Math.round(bust / CM_PER_INCH - band)];
  return UK_BANDS.includes(band) && cup ? `${band}${cup}` : null;
}
