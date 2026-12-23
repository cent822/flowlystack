// The linking rules (../frontend/js/gallery/state.js): a prompt shows only when it passes EVERY active filter. A chart that is itself a
// control skips its own filter, so it keeps the whole picture with the choice marked on it. `skip` holds letters:
// a agent, t time range, w word, c topic group, s free selection.
import type { Row, Snapshot } from "./data";
import type { Filters } from "./store";

/** Word → the row numbers that use it, made once for a snapshot. */
export const wordRows = (snap: Snapshot) => new Map(snap.terms.map((t) => [t.w, new Set(t.ids)]));

export function passer(f: Filters, words: Map<string, Set<number>>, selected = f.sel ? new Set(f.sel.ids) : null) {
  const agents = new Set(f.agents), word = f.word ? words.get(f.word) : undefined;
  return (r: Row, skip = "") => {
    if (!skip.includes("a") && agents.size && !agents.has(r.a)) return false;
    if (!skip.includes("t") && f.range && (r.t < f.range[0] || r.t > f.range[1])) return false;
    if (!skip.includes("w") && f.word && !word?.has(r.i)) return false;
    if (!skip.includes("c") && f.cluster != null && r.c !== f.cluster) return false;
    if (!skip.includes("s") && selected && !selected.has(r.i)) return false;
    return true;
  };
}
export type Pass = ReturnType<typeof passer>;
