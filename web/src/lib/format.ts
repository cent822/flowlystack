// Numbers as the Dashboard writes them: the same results as ../frontend/js/util.js (tests/dashboard.mjs compares the two).

/** 1384 → "1,384" */
export const count = (v: number) => v.toLocaleString("en-US");
/** 597202 → "597k", 5560112 → "5.56M" */
export function compact(v: number) {
  if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.?0+$/, "") + "B";
  if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, "") + "M";
  if (v >= 1e3) return (v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "k";
  return String(Math.round(v));
}
/** A share of 1: 0.092 → "9.2%", 0.24 → "24%" */
export const pct = (v: number) => (v * 100).toFixed(v < 0.1 ? 1 : 0) + "%";
export const usd = (v: number) => "$" + v.toFixed(v < 10 ? 2 : 0);
/** "claude-opus-5-5" → "Opus 5.5" */
export const shortModel = (m: string | null) => (m || "unknown").replace(/^claude-/, "").replace(/-(\d+)-(\d+)$/, " $1.$2").replace(/^./, (c) => c.toUpperCase());
/** "just now", "10h ago": the short form; lib/time.ts has the long one. `ts` is in seconds. */
export function shortAge(ts: number) {
  const s = Date.now() / 1000 - ts;
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
}
