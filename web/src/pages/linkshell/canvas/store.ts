// What the canvas keeps, outside React (the way the Lattice's store does): the plan, what is derived from it, the selection, the history (Undo and Redo, the last 100 steps), the save
// state, and the view (pan and zoom). React draws from it. Every change of the plan goes through `edit` (one step of history, then the autosave in save.ts); a drag shows its
// moves with `preview` (no history, a cheaper `derive`) and ends with `commit`. The view is sent on its own (PUT linkshell/<id>/viewport, no new `rev`) and rides along with every graph save.
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { HISTORY } from "./edit.ts";
import { type Derived, clampK, derive, deriveMoving } from "./geometry";
import { type SaveState, createSaver } from "./save";
import type { Loaded, Plan, Project, Side, View } from "./types";

export type Selection = { blocks: ReadonlySet<string>; link: string; frame: string };
export const NOTHING: Selection = { blocks: new Set(), link: "", frame: "" };
export const isNothing = (s: Selection) => !s.blocks.size && !s.link && !s.frame;
/** A menu that is open: "Add after <title>" (from a dropped link or a click on a card, at a point), or the ⋯ menu of a card (at its button). */
export type Popup =
  | { kind: "add"; from: string; fs: Side; /** the world point the new block is centred on */ wx: number; wy: number; /** where the menu opens, on screen */ cx: number; cy: number }
  | { kind: "card"; id: string; anchor: HTMLElement }
  | null;
export type Renaming = { kind: "block" | "frame"; id: string } | null;
export type State = {
  plan: Plan; d: Derived; selection: Selection; project: Project; save: SaveState; locked: boolean; canUndo: boolean; canRedo: boolean;
  popup: Popup; renaming: Renaming; /** What the polite region says after an edit. */ said: string;
};

/** The remembered view counts only when it was moved: a project never panned or zoomed still holds the default 0, 0, 1, and is fitted instead. */
const remembered = (v: Loaded["graph"]["viewport"]): View | null => (v && (v.x || v.y || (v.k && v.k !== 1)) ? { x: v.x ?? 0, y: v.y ?? 0, k: clampK(v.k || 1) } : null);

export function createStore(data: Loaded) {
  // every saved link is read as `order`: the released canvas has one kind (the server may still hold `context` ones from older projects)
  const plan: Plan = { blocks: data.graph.blocks, frames: data.graph.frames, links: data.graph.links.map((l) => ({ ...l, kind: "order" })) };
  let state: State = { plan, d: derive(plan), selection: NOTHING, project: data.project, save: "saved", locked: false, canUndo: false, canRedo: false, popup: null, renaming: null, said: "" };
  const subs = new Set<() => void>();
  const set = (patch: Partial<State>) => { state = { ...state, ...patch }; subs.forEach((f) => f()); };
  let past: Plan[] = [], future: Plan[] = [];
  const steps = () => ({ canUndo: past.length > 0, canRedo: future.length > 0 });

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

  const saver = createSaver({
    id: data.project.id, rev: data.graph.rev, plan: () => state.plan, view: () => view, onState: (save) => set({ save }),
    onConflict: () => {   // L9-R7: the same words as today, a Reload button that stays until pressed, and a canvas that takes no more edits
      set({ locked: true, popup: null, renaming: null, said: "This project changed in another tab or window. Reload this page to keep working." });
      toast({ message: "This project changed in another tab or window. Reload this page to keep working.", kind: "failed", action: "Reload", onAction: () => location.reload(), ms: 0 });
    },
  });

  /** One step of history: `before` is what Undo goes back to. Returns false when nothing changed or the canvas is locked. */
  const commit = (before: Plan, next: Plan, said = "") => {
    if (state.locked) return false;
    if (next === before) { if (state.plan !== before) set({ plan: before, d: derive(before) }); return false; }
    past.push(before); if (past.length > HISTORY) past.shift();
    future = [];
    set({ plan: next, d: derive(next), popup: null, ...steps(), said: said || state.said });   // a menu left open is about the plan as it was
    saver.request();
    return true;
  };
  const go = (from: Plan[], to: Plan[], said: string) => {
    const next = from.pop();
    if (!next || state.locked) { if (next) from.push(next); return false; }
    to.push(state.plan);
    set({ plan: next, d: derive(next), selection: NOTHING, popup: null, renaming: null, ...steps(), said });
    saver.request();
    return true;
  };

  return {
    id: data.project.id,
    get: () => state,
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    select: (selection: Selection) => { if (selection !== state.selection) set({ selection }); },
    /** Edits: `fn` makes the next plan from the one now (or gives it back unchanged). */
    edit: (fn: (p: Plan) => Plan, said = "") => commit(state.plan, fn(state.plan), said),
    /** A drag: what is shown while the pointer moves. No history, no save; `moved` are the ids of the blocks and frames that moved. */
    preview: (next: Plan, moved: ReadonlySet<string>) => { if (!state.locked && next !== state.plan) set({ plan: next, d: deriveMoving(next, state.d, moved) }); },
    /** A drag ends: `before` is the plan when it started. */
    commit,
    undo: () => go(past, future, "Undone"),
    redo: () => go(future, past, "Redone"),
    say: (said: string) => set({ said }),
    popup: (popup: Popup) => { if (popup !== state.popup) set({ popup }); },
    rename: (renaming: Renaming) => { if (state.locked && renaming) return; set({ renaming }); },
    /** The save: `flush` resolves when what is waiting is on the server (awaited before a project is left). */
    saver,
    /** The text of the blocks as loaded (Duplicate copies it). */
    texts: data.texts ?? {},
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
    /** Sends what is waiting: the view, and the plan. `keepalive` for the moment the tab is hidden or closed. */
    flush: (keepalive: boolean) => { send(keepalive); if (keepalive) saver.beacon(); else void saver.flush(); },
  };
}
export type Store = ReturnType<typeof createStore>;

export const useStore = (s: Store) => useSyncExternalStore(s.subscribe, s.get);
export const useView = (s: Store) => useSyncExternalStore(s.view.subscribe, s.view.get);
