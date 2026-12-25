// What the canvas keeps, outside React (the way the Lattice's store does): the plan as loaded, what is derived from it, the selection, and the view (pan and zoom).
// React draws from it; nothing here writes the plan in this step. The one write is the view, 800 ms after the last move and when the tab is hidden
// (PUT linkshell/<id>/viewport: no new `rev`).
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { type Derived, clampK, derive } from "./geometry";
import type { Loaded, Plan, Project, View } from "./types";

export type Selection = { blocks: ReadonlySet<string>; link: string; frame: string };
export const NOTHING: Selection = { blocks: new Set(), link: "", frame: "" };
export const isNothing = (s: Selection) => !s.blocks.size && !s.link && !s.frame;
export type State = { plan: Plan; d: Derived; selection: Selection; project: Project };

/** The remembered view counts only when it was moved: a project never panned or zoomed still holds the default 0, 0, 1, and is fitted instead. */
const remembered = (v: Loaded["graph"]["viewport"]): View | null => (v && (v.x || v.y || (v.k && v.k !== 1)) ? { x: v.x ?? 0, y: v.y ?? 0, k: clampK(v.k || 1) } : null);

export function createStore(data: Loaded) {
  // every saved link is read as `order`: the released canvas has one kind (the server may still hold `context` ones from older projects)
  const plan: Plan = { blocks: data.graph.blocks, frames: data.graph.frames, links: data.graph.links.map((l) => ({ ...l, kind: "order" })) };
  let state: State = { plan, d: derive(plan), selection: NOTHING, project: data.project };
  const subs = new Set<() => void>();
  const set = (patch: Partial<State>) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };

  let view: View = { x: 0, y: 0, k: 1 }, placed = false, quiet = false, dirty = false, timer = 0;
  const viewSubs = new Set<() => void>();
  let frame = 0;
  const tell = () => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; viewSubs.forEach((f) => f()); }); };   // at most once a frame: React hears of a move, the picture itself is moved at once
  const id = encodeURIComponent(data.project.id), body = () => JSON.stringify({ x: view.x, y: view.y, k: view.k });
  const send = (keepalive: boolean) => {
    if (!dirty) return;
    dirty = false;
    clearTimeout(timer);
    if (keepalive) fetch(`/api/linkshell/${id}/viewport`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: body(), keepalive: true }).catch(() => {});
    else api(`linkshell/${id}/viewport`, { method: "PUT", body: JSON.parse(body()) }).catch(() => {});
  };
  return {
    id: data.project.id,
    get: () => state,
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    select: (selection: Selection) => { if (selection !== state.selection) set({ selection }); },
    /** Where the canvas starts: the remembered view, or null for "fit". */
    start: remembered(data.graph.viewport),
    view: {
      get: () => view,
      subscribe: (f: () => void) => { viewSubs.add(f); return () => { viewSubs.delete(f); }; },
      /** A move by the user or a glide. From the first placement on, it is remembered. */
      set: (v: View) => { view = v; tell(); if (!placed || quiet) return; dirty = true; clearTimeout(timer); timer = window.setTimeout(() => send(false), 800); },
      /** Puts the view where it belongs without remembering it (the first placement, a visit that comes back). */
      place: (apply: () => void) => { quiet = true; try { apply(); } finally { quiet = false; placed = true; } },
      placed: () => placed,
    },
    /** Sends a view that is waiting. `keepalive` for the moment the tab is hidden or closed. */
    flush: send,
  };
}
export type Store = ReturnType<typeof createStore>;

export const useStore = (s: Store) => useSyncExternalStore(s.subscribe, s.get);
export const useView = (s: Store) => useSyncExternalStore(s.view.subscribe, s.view.get);
