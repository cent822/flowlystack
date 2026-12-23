// What the user chose on the Gallery: the filters. They cross the slides and outlive the page (as the Dashboard's sorting does), but are
// never in the address and are forgotten by a reload, as in the released app. A selection holds row numbers of ONE snapshot: `snap` says which.
import { useSyncExternalStore } from "react";

/** `sel`: a free selection (a box on the map, a dot, a phrase, ...). `ids` are row numbers. `key` says which phrase or group it is; `box` is the map's
 *  box as fractions of the map's size (so it survives a resize), drawn while the selection is the map's; `bars` are the style chart's brushes, the same way. */
export type Sel = { label: string; ids: number[]; src: string; key?: number | string; box?: [number, number, number, number];
  /** The style chart's brushes: for each measurement, where along its axis (0 at the top, 1 at the bottom) the range starts and ends. */
  bars?: Record<string, [number, number]> };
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

/** What the map's dots are coloured by. Not a filter: it outlives "Clear all" and a new snapshot, as in the released app. */
export type MapColour = "cluster" | "agent";
let colour: MapColour = "cluster";
const colourListeners = new Set<() => void>();
export const useMapColour = () => useSyncExternalStore((f) => { colourListeners.add(f); return () => { colourListeners.delete(f); }; }, () => colour);
export const setMapColour = (c: MapColour) => { colour = c; colourListeners.forEach((f) => f()); };
