// What the user chose on the Gallery: the filters. They cross the slides and outlive the page (as the Dashboard's sorting does), but are
// never in the address and are forgotten by a reload, as in the released app. A selection holds row numbers of ONE snapshot: `snap` says which.
import { useSyncExternalStore } from "react";

/** `sel`: a free selection (a box on the map, a phrase, ...), which later steps make. `ids` are row numbers. */
export type Sel = { label: string; ids: number[]; src: string; key?: number };
export type Filters = { agents: string[]; range: [number, number] | null; word: string | null; cluster: number | null; sel: Sel | null; snap: number };

const NONE: Filters = { agents: [], range: null, word: null, cluster: null, sel: null, snap: 0 };
let now = NONE;
const listeners = new Set<() => void>();
const set = (next: Partial<Filters>) => { now = { ...now, ...next }; listeners.forEach((f) => f()); };

export const useFilters = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => now);
export const filtered = (f: Filters) => !!(f.agents.length || f.range || f.word || f.cluster != null || f.sel);

export const toggleAgent = (a: string) => set({ agents: now.agents.includes(a) ? now.agents.filter((x) => x !== a) : [...now.agents, a] });
export const setRange = (a: number, b: number) => set({ range: [a, b] });
export const setCluster = (k: number | null) => set({ cluster: k });
export const setWord = (w: string | null) => set({ word: w });
export const setSel = (s: Sel | null) => set({ sel: s });
export const clearFilter = (what: "range" | "word" | "cluster" | "sel") => set({ [what]: null });
export const clearAll = () => set({ ...NONE, snap: now.snap });

/** A new snapshot: row numbers mean something else now, and a word or group may be gone. */
export function adopt(snap: number, words: Set<string>, groups: number) {
  if (now.snap === snap) return;
  set({ snap, sel: null, word: now.word && words.has(now.word) ? now.word : null, cluster: now.cluster != null && now.cluster < groups ? now.cluster : null });
}
/** The filters as they apply to the snapshot in use: a selection made on another one is not used. */
export const forSnapshot = (f: Filters, snap: number): Filters => (f.sel && f.snap !== snap ? { ...f, sel: null } : f);
