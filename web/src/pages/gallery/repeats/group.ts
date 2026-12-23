// Choosing a group of near-identical prompts: by an arc, a dot, or the card's Select button. Choosing the chosen one again clears it.
import type { Snapshot } from "../data";
import type { Words } from "../mode";
import { type Filters, setSel } from "../store";

/** The group the free selection holds, if it is one. */
export const chosenGroup = (f: Filters) => (f.sel?.src === "group" ? (f.sel.key as number) : null);

export function toggleGroup(snap: Snapshot, filters: Filters, gi: number, words: Words) {
  const g = snap.repeats[gi];
  setSel(chosenGroup(filters) === gi ? null : { label: `${g.n} similar ${words.noun}s`, ids: g.ids, src: "group", key: gi });
}
