// What the Lattice keeps for the visit, outside the page: the places of the nodes, the zoom, the chosen node and Full view. They outlive the page (a visit away and back finds the
// picture as it was) and are forgotten by a reload, as in the released app. Full view is never saved. The filters live here too (never in the address).
import { useSyncExternalStore } from "react";
import type { LayoutName } from "./engine/layouts";
import { DEFAULT_FILTERS, type Filters, type Focus } from "./subset";

type View = { x: number; y: number; k: number };
export const kept = { pos: new Map<string, { x: number; y: number }>(), view: null as View | null };

function make<T>(start: T) {
  let now = start;
  const listeners = new Set<() => void>();
  return {
    get: () => now,
    set: (v: T) => { if (v === now) return; now = v; listeners.forEach((f) => f()); },
    use: () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => now),
  };
}
const chosen = make<string | null>(null), fullView = make(false), pausedView = make(false);
export const useChosen = chosen.use, chosenNow = chosen.get, choose = chosen.set;
export const useFull = fullView.use, fullNow = fullView.get, setFull = fullView.set;
/** The Pause button: kept for the visit (a visit away and back finds it as it was), never saved. */
export const pausedNow = pausedView.get, setPaused = pausedView.set;

/** The filters (step 2): one object, replaced as a whole by the controls; kept for the visit, forgotten by a reload. */
const filters = make<Filters>(DEFAULT_FILTERS);
export const useFilters = filters.use, filtersNow = filters.get;
export const editFilters = (f: (now: Filters) => Filters) => filters.set(f(filters.get()));
/** Focus (step 3): the chosen item and the steps around it; kept for the visit like the filters, forgotten by a reload, never in the address. */
const focus = make<Focus | null>(null);
export const useFocus = focus.use, focusNow = focus.get, setFocus = focus.set;
/** The layout (step 4): kept for the visit like the filters, forgotten by a reload, never in the address. */
const layout = make<LayoutName>("organic");
export const useLayout = layout.use, layoutNow = layout.get, setLayout = layout.set;
/** The Tree layout's root (the engine's `root()`), for the note under the Layout row. Set by the frame after the engine has placed or re-rooted. */
const root = make<string | null>(null);
export const useRoot = root.use, setRoot = root.set;
/** What is typed in the Search box: lights the matches in the picture. Not kept across a visit (the page clears it when it closes). */
const searchText = make("");
export const useSearch = searchText.use, searchNow = searchText.get, setSearch = searchText.set;
/** What the page asks of the picture. The frame fills these in while it is open. `pending`: an item to choose and bring into view as soon as the picture has been made again with the filters it needed (`pick.ts`). */
export const engine = { relayout: () => {}, recenter: () => {}, select: (_id: string | null) => {}, show: (_id: string) => {}, pending: null as string | null };
