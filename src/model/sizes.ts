/**
 * UK and US sizes, anchored to the European standard (EN 13402): a 32 band is a 70 cm
 * underbust, an A cup is 13 cm more at the bust, and each UK letter adds an inch.
 * US bands are the same and so are the steps; only the letters differ above DD.
 * Brands differ, so this is one convention rather than a fact.
 */
export const UK_CUPS = ["AA", "A", "B", "C", "D", "DD", "E", "F", "FF", "G", "GG", "H", "HH", "J"];
export const US_CUPS = ["AA", "A", "B", "C", "D", "DD", "DDD", "G", "H", "I", "J", "K", "L", "M"];
export const BANDS = [28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48];
export type System = "UK" | "US";
const CUPS: Record<System, string[]> = { UK: UK_CUPS, US: US_CUPS };
// US brands also write DD as E, and DDD as F.
const US_ALIASES: Record<string, string> = { E: "DD", F: "DDD" };
const INCH = 2.54;
const A_CUP_CM = 13;

export function sizeToCm(band: number, cup: string, system: System = "UK"): { underbust: number; bust: number } {
  const step = CUPS[system].indexOf((system === "US" && US_ALIASES[cup]) || cup);
  if (step < 0) throw new Error(`unknown ${system} cup ${cup}`);
  const underbust = 70 + (band - 32) * 2.5;
  return { underbust, bust: underbust + A_CUP_CM + (step - 1) * INCH };
}

/** "32A" or "30 dd" to measurements; null if it is not a size we know. */
export function parseSize(label: string, system: System = "UK"): { underbust: number; bust: number } | null {
  const match = /^\s*(\d{2})\s*([a-m]{1,3})\s*$/i.exec(label);
  if (!match) return null;
  const band = Number(match[1]);
  let cup = match[2].toUpperCase();
  if (system === "US") cup = US_ALIASES[cup] ?? cup;
  return BANDS.includes(band) && CUPS[system].includes(cup) ? sizeToCm(band, cup, system) : null;
}

/** The nearest size, or null when the measurements fall outside the table. */
export function sizeLabel(underbust: number, bust: number, system: System = "UK"): string | null {
  const band = 2 * Math.round((underbust - 70) / 5) + 32;
  const cup = CUPS[system][1 + Math.round((bust - underbust - A_CUP_CM) / INCH)];
  return BANDS.includes(band) && cup ? `${band}${cup}` : null;
}

/**
 * How much one breast of this size should hold, in ml. A cup letter holds more on a
 * wider band, so sister sizes (30DD, 32D, 34C, 36B) share a figure. The curve is our
 * own estimate, kept within published ranges; no study we have gives it per size.
 * The small end is deliberately generous: the owner found the leaner curve before
 * it made A to DD look too small on this model.
 */
export function volumeFor({ underbust, bust }: { underbust: number; bust: number }): number {
  const step = (bust - underbust - A_CUP_CM) / INCH + 1; // AA is 0
  const band = 32 + (underbust - 70) / 2.5;
  const s = step + (band - 34) / 2;
  return s > 0 ? 230 + 100 * s + 5 * s * s : Math.max(80, 230 + 60 * s);
}

/**
 * The build that goes with a size, on the model's scale of 0 to 1 (0.5 average):
 * slighter under a small cup, fuller from DD up, a tenth for each cup from a C.
 * It moves with the measurements themselves, so there is no jump between letters,
 * and it holds only until the person sets the build. The steps are large because
 * the ribcage search, holding the underbust, takes back about half of them.
 */
export function buildFor({ underbust, bust }: { underbust: number; bust: number }): number {
  const fromC = (bust - underbust - A_CUP_CM) / INCH - 2;
  return Math.min(1, Math.max(0.2, 0.5 + 0.1 * fromC));
}

export const CM_PER_INCH = INCH;

/** Keeps a measurement inside what the model covers, and says if it had to. */
export function clampCm(value: number, [min, max]: readonly [number, number]): { value: number; clamped: boolean } {
  const inside = Math.min(max, Math.max(min, value));
  return { value: inside, clamped: inside !== value };
}
export const UNDERBUST_CM = [60, 110] as const;
export const BUST_CM = [70, 160] as const;
