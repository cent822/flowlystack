// What the Lattice keeps for the visit, outside the page: the places of the nodes, the zoom, the chosen node and Full view. They outlive the page (a visit away and back finds the
// picture as it was) and are forgotten by a reload, as in the released app. Full view is never saved. From step 2 the filters live here too.
import { useSyncExternalStore } from "react";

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
export const useFull = fullView.use, setFull = fullView.set;
/** The Pause button: kept for the visit (a visit away and back finds it as it was), never saved. */
export const pausedNow = pausedView.get, setPaused = pausedView.set;
