// What the canvas keeps, outside React (the way the Lattice's store does): the plan, what is derived from it, the selection, the history (Undo and Redo, the last 100 steps), the save
// state, and the view (pan and zoom). React draws from it. Every change of the plan goes through `edit` (one step of history, then the autosave in save.ts); a drag shows its
// moves with `preview` (no history, a cheaper `derive`) and ends with `commit`. The view is sent on its own (PUT linkshell/<id>/viewport, no new `rev`) and rides along with every graph save.
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { HISTORY } from "./edit.ts";
import { type Derived, clampK, derive, deriveMoving } from "./geometry";
import { setFields } from "./panel-edit.ts";
import { type SaveState, createSaver } from "./save";
import type { Question } from "@/shared/confirm";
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
/** The Studio picker: for a new Prompt block after `from` (the "Add after…" menu), or for the text of the block that is open in the panel. */
export type Picker = { kind: "add"; from: string; fs: Side; wx: number; wy: number } | { kind: "block"; id: string } | null;
export type State = {
  plan: Plan; d: Derived; selection: Selection; project: Project; save: SaveState; locked: boolean; canUndo: boolean; canRedo: boolean;
  popup: Popup; renaming: Renaming; /** What the polite region says after an edit. */ said: string;
  /** The block whose panel is open ("" for none). The panel follows the choice: one block chosen shows it, anything else closes it. */ panel: string;
  /** The panel was opened with the keyboard: the cursor goes to its title (or to the note's text). */ focus: boolean;
  /** The line at the foot of the panel ("Saved as a new version", "Copied"): kept until another block opens or something is typed. */ panelSaid: string;
  picker: Picker; /** Counters that change when a saved text or a draft is set from outside the text field (Save, From Studio, an older version). */ textsRev: number; draftsRev: number;
};

/** The remembered view counts only when it was moved: a project never panned or zoomed still holds the default 0, 0, 1, and is fitted instead. */
const remembered = (v: Loaded["graph"]["viewport"]): View | null => (v && (v.x || v.y || (v.k && v.k !== 1)) ? { x: v.x ?? 0, y: v.y ?? 0, k: clampK(v.k || 1) } : null);

export function createStore(data: Loaded) {
  // every saved link is read as `order`: the released canvas has one kind (the server may still hold `context` ones from older projects)
  const plan: Plan = { blocks: data.graph.blocks, frames: data.graph.frames, links: data.graph.links.map((l) => ({ ...l, kind: "order" })) };
  let state: State = { plan, d: derive(plan), selection: NOTHING, project: { ...data.project, assets_dir: data.assets_dir ?? data.project.assets_dir }, save: "saved", locked: false, canUndo: false, canRedo: false, popup: null, renaming: null, said: "", panel: "", focus: false, panelSaid: "", picker: null, textsRev: 0, draftsRev: 0 };
  const subs = new Set<() => void>();
  /** Every change goes through here. A new choice moves the open panel with it: exactly one block shows it, anything else (several, a link, a frame, nothing) closes it. */
  const set = (patch: Partial<State>) => {
    if (patch.selection && state.panel && patch.panel === undefined) { const s = patch.selection; patch = { ...patch, panel: s.blocks.size === 1 && !s.link && !s.frame ? [...s.blocks][0] : "", focus: false }; }
    if (patch.panel !== undefined && patch.panel !== state.panel) patch = { ...patch, panelSaid: "" };
    state = { ...state, ...patch };
    subs.forEach((f) => f());
  };
  const texts: Record<string, string> = data.texts ?? {}, drafts: Record<string, string> = {};   // the saved text of every block; the unsaved text typed into the panel, kept per block while the panel moves
  const unsaved = (id: string) => id in drafts && drafts[id] !== (texts[id] ?? "");
  let past: Plan[] = [], future: Plan[] = [];
  const steps = () => ({ canUndo: past.length > 0, canRedo: future.length > 0 });

  // the view starts as the saved one (not 0, 0, 1): a project opened on Follow never places the canvas, and every graph save carries the current view (L9-R14)
  let view: View = remembered(data.graph.viewport) ?? { x: 0, y: 0, k: 1 }, placed = false, quiet = false, dirty = false, timer = 0;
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
    /** A change that is not a step of history: the prompt note of Follow. The plan changes and autosaves, and the same change is made in every plan of the history, so an Undo (or Redo) never takes the note away. Only `note` of a block. */
    touch: (id: string, patch: { note: string }) => {
      if (state.locked) return false;
      const put = (p: Plan) => setFields(p, id, patch), next = put(state.plan);
      if (next === state.plan) return false;
      past = past.map(put); future = future.map(put);
      set({ plan: next, d: derive(next) });
      saver.request();
      return true;
    },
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
    /** The text of the blocks as saved (Duplicate copies it; the panel shows it). */
    texts,
    /** The panel: open for one block (it is chosen too). `focus`: with the keyboard, so the cursor goes in. Closing it is choosing nothing. */
    openPanel: (id: string, focus = false) => { if (state.plan.blocks.some((b) => b.id === id)) set({ selection: { blocks: new Set([id]), link: "", frame: "" }, panel: id, focus, popup: null }); },
    panelSay: (panelSaid: string) => { if (panelSaid !== state.panelSaid) set({ panelSaid }); },
    focused: () => { if (state.focus) set({ focus: false }); },
    /** The text of a block was saved. */
    setText: (id: string, text: string) => { texts[id] = text; if (drafts[id] === text) delete drafts[id]; set({ textsRev: state.textsRev + 1 }); },
    /** The unsaved text of a block. Typing stores it silently; a load from outside (`notify`) tells the panel to show it. */
    drafts, dirty: unsaved,
    setDraft: (id: string, text: string | undefined, notify = false) => { if (text === undefined) delete drafts[id]; else drafts[id] = text; if (notify) set({ draftsRev: state.draftsRev + 1 }); },
    /** Is there a block that still exists whose text is not saved? */
    anyDirty: () => Object.keys(drafts).some((id) => unsaved(id) && state.plan.blocks.some((b) => b.id === id)),
    dropDrafts: (ids: Iterable<string>) => { for (const id of ids) delete drafts[id]; },
    clearDrafts: () => { for (const id of Object.keys(drafts)) delete drafts[id]; },
    picker: (picker: Picker) => set({ picker, popup: null }),
    /** A project's own fields changed (Project settings). */
    setProject: (project: Project) => set({ project }),
    /** Follow's own memory while the project is open: the step shown ("" none yet, a block id, or "done"), so a visit to the canvas and back finds it. */
    follow: { cur: "" },
    /** The Outline's own memory while the project is open: the row that had the focus last (where the add buttons put a new block). */
    outline: { last: "" },
    /** "Show on canvas": the block the canvas is to bring into view when it opens (the canvas empties it). */
    reveal: { current: "" },
    /** The question the canvas asks before something is lost (set by the canvas, which draws it). */
    asker: { current: null as null | ((q: Question) => void) },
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
