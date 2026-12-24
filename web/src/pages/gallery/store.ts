// What the user chose on the Gallery: the filters. They cross the slides and outlive the page (as the Dashboard's sorting does), but are
// never in the address and are forgotten by a reload, as in the released app. A selection holds row numbers of ONE snapshot: `snap` says which.
import { useSyncExternalStore } from "react";
import type { Source } from "./data";

/** `sel`: a free selection (a box on the map, a dot, a phrase, ...). `ids` are row numbers. `key` says which phrase or group it is; `box` is the map's
 *  box as fractions of the map's size (so it survives a resize), drawn while the selection is the map's; `bars` are the style chart's brushes, the same way. */
export type Sel = { label: string; ids: number[]; src: string; key?: number | string; box?: [number, number, number, number];
  /** The style chart's brushes: for each measurement, where along its axis (0 at the top, 1 at the bottom) the range starts and ends. */
  bars?: Record<string, [number, number]> };
/** `agents`: the agents, or the file types in Documents mode. `cols`: collection ids (Documents mode). `source`: the mode these were made in; `snap`: the snapshot of that mode. */
export type Filters = { agents: string[]; cols: string[]; range: [number, number] | null; word: string | null; cluster: number | null; sel: Sel | null; snap: number; source: Source };

const NONE: Filters = { agents: [], cols: [], range: null, word: null, cluster: null, sel: null, snap: 0, source: "prompts" };
let now = NONE;
const listeners = new Set<() => void>();
const set = (next: Partial<Filters>) => { now = { ...now, ...next }; listeners.forEach((f) => f()); };

export const useFilters = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => now);
export const filtered = (f: Filters) => !!(f.agents.length || f.cols.length || f.range || f.word || f.cluster != null || f.sel);

export const toggleAgent = (a: string) => set({ agents: now.agents.includes(a) ? now.agents.filter((x) => x !== a) : [...now.agents, a] });
export const toggleCol = (c: string) => set({ cols: now.cols.includes(c) ? now.cols.filter((x) => x !== c) : [...now.cols, c] });
export const setRange = (a: number, b: number) => set({ range: [a, b] });
export const setCluster = (k: number | null) => set({ cluster: k });
export const setWord = (w: string | null) => set({ word: w });
export const setSel = (s: Sel | null) => set({ sel: s });
export const clearFilter = (what: "range" | "word" | "cluster" | "sel") => set({ [what]: null });
export const clearAll = () => set({ ...NONE, source: now.source, snap: now.snap });

/** Another mode: nothing of the old one means anything in the new one (the filters, the selection, the colour of the map). One place for it. */
export function setSource(source: Source) {
  if (now.source === source) return;
  now = { ...NONE, source };
  colour = "cluster";
  view = "docs";
  listeners.forEach((f) => f());
  colourListeners.forEach((f) => f());
  viewListeners.forEach((f) => f());
}

/** A new snapshot: row numbers mean something else now, a word or group may be gone, and so may a collection. */
export function adopt(source: Source, snap: number, words: Set<string>, groups: number, collections: string[] = []) {
  if (now.source !== source) { setSource(source); }
  if (now.snap === snap) return;
  set({ snap, sel: null, word: now.word && words.has(now.word) ? now.word : null, cluster: now.cluster != null && now.cluster < groups ? now.cluster : null, cols: now.cols.filter((c) => collections.includes(c)) });
}
/** The filters as they apply to the snapshot in use: nothing from another mode, and a selection made on another snapshot is not used. */
export const forSnapshot = (f: Filters, source: Source, snap: number): Filters => (f.source !== source ? { ...NONE, source } : f.sel && f.snap !== snap ? { ...f, sel: null } : f);

/** What the map shows in Documents mode: a dot for each document, or for each passage. Not a filter either; a switch of mode puts it back. */
export type MapView = "docs" | "passages";
let view: MapView = "docs";
const viewListeners = new Set<() => void>();
export const useMapView = () => useSyncExternalStore((f) => { viewListeners.add(f); return () => { viewListeners.delete(f); }; }, () => view);
/** Another set of dots: the box on the map and a selection made from it no longer apply. */
export function setMapView(v: MapView) {
  if (view === v) return;
  view = v;
  if (now.sel?.src === "map") now = { ...now, sel: null };
  viewListeners.forEach((f) => f());
  listeners.forEach((f) => f());
}

/** What the map's dots are coloured by. Not a filter: it outlives "Clear all" and a new snapshot, as in the released app. */
export type MapColour = "cluster" | "agent";
let colour: MapColour = "cluster";
const colourListeners = new Set<() => void>();
export const useMapColour = () => useSyncExternalStore((f) => { colourListeners.add(f); return () => { colourListeners.delete(f); }; }, () => colour);
export const setMapColour = (c: MapColour) => { colour = c; colourListeners.forEach((f) => f()); };
