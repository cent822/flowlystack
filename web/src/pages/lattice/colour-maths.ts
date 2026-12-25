// The colour maths of the picker and of the "hard to see" note (step 5b, Q2): plain functions, no React and no imports, so a node-only check can load this file as it is
// (tests/lattice-colour-maths.mjs). Colours are `#rrggbb`. Today's code is ../frontend/js/lattice/colour-picker.js, kinds-dialog.js (`darkFrom`) and colours-dialog.js (`contrast`).
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const HEX = /^#[0-9a-f]{6}$/i;

/** `#rrggbb` -> [hue 0..360, saturation 0..1, value 0..1]. */
export function hexToHsv(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx];
}

/** [hue 0..360, saturation 0..1, value 0..1] -> `#rrggbb` (lower case). */
export function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + [r + m, g + m, b + m].map((u) => Math.round(clamp(u) * 255).toString(16).padStart(2, "0")).join("");
}

/** A dark-mode colour to start from when only the light one was chosen: the same hue, lighter and a little softer, so it reads on a dark surface. */
export function darkFrom(hex: string): string {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60; s = Math.min(s, 0.75);
  const L = Math.min(0.72, Math.max(l + 0.12, 0.58)), c = (1 - Math.abs(2 * L - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = L - c / 2;
  const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return "#" + [R + m, G + m, B + m].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
}

/** WCAG relative luminance of a `#rrggbb` colour. */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
}
/** WCAG contrast ratio of two `#rrggbb` colours (1 to 21). */
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The two surfaces a chip sits on, as Theme 02's `card` in light and dark (L8-R22: today's `#ffffff` and `#1a1d2e` belonged to the old theme). */
export const SURFACE = { light: "#FFFFFF", dark: "#222526" } as const;
/** Under this ratio against its surface a colour gets the "Hard to see" note (today's number). */
export const FAINT = 1.6;
export const isFaint = (hex: string, mode: "light" | "dark") => contrast(hex, SURFACE[mode]) < FAINT;
