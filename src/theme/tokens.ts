/**
 * Colour tokens for TS/JS code (charts, inline styles, MUI).
 *
 * Single source of truth: ./tokens.json. tailwind.config.cjs requires the same
 * file, and the CSS variables at the top of src/index.css mirror it. Change a
 * value in tokens.json (and its --var in index.css), never here.
 */
import raw from "./tokens.json";

export const color = raw.color;
export const chart = raw.chart;

/** Ink at an alpha, for scrims and overlays (never pure black). */
export function inkAlpha(alpha: number) {
  return `rgb(29 28 25 / ${alpha})`;
}
