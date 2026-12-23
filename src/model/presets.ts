/**
 * Named starting points over the shape sliders (docs/shape-notes.md). A preset
 * sets every shape control; anything it leaves out is neutral. No pointed or
 * conical shape: the owner wants them round and soft.
 */
import { type Form, NEUTRAL_FORM } from "./breast.ts";

const CHANGES: Record<string, Partial<Form>> = {
  Round: { fullness: 0.6, firmness: 0.3 },
  Teardrop: { fullness: -0.5, sag: 0.2 },
  Bell: { fullness: -0.7, sag: 0.4, width: 0.5 },
  Shallow: { width: 1, projection: -0.4 },
  Narrow: { width: -0.4, projection: 0.3 },
  "Wide set": { spacing: 1 },
  "Close set": { spacing: -0.7 },
  Relaxed: { sag: 0.6, firmness: -0.8, fullness: -0.4 },
};
export const PRESETS: Record<string, Form> = Object.fromEntries(
  Object.entries(CHANGES).map(([name, change]) => [name, { ...NEUTRAL_FORM, ...change }]),
);
