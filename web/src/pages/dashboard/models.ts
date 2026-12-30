// Which model gets which colour in Tokens per day: the six with the most tokens in the loaded 90 days, colours given in name order; every
// other model is one grey "Other". The same in every range.
import type { Daily } from "./data";

export const OTHER = "var(--line-strong)";

export function modelColours(rows: Daily["rows"]) {
  const total = new Map<string, number>();
  for (const r of rows) total.set(r.model, (total.get(r.model) ?? 0) + r.t);
  const all = [...total.keys()].sort();
  const six = [...all].sort((a, b) => total.get(b)! - total.get(a)!).slice(0, 6);
  const shown = all.filter((m) => six.includes(m));   // name order
  return { all, shown, other: all.filter((m) => !six.includes(m)), colour: (m: string) => (shown.includes(m) ? `var(--chart-${shown.indexOf(m) + 1})` : OTHER) };
}
