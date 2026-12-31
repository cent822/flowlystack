// What the buttons, keys, menus and drops do to the plan: the one place that knows the words, the toasts and what is chosen afterwards. Each action is a change made through the store
// (one step of history, then the autosave). The pure parts are in edit.ts and layout.ts.
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { type Question } from "@/shared/confirm";
import { type AddType, addBlock, addFrame, addLink, duplicate, nudge, refusal, removeBlocks, removeFrame, removeLink, setTitle, toggleDone, toggleFrame } from "./edit.ts";
import { tidy } from "./layout.ts";
import { setDerived } from "./panel-edit.ts";
import type { Popup, Store } from "./store";
import type { Side } from "./types";
import type { Zoom } from "./zoom";

export const ADD_LABEL: Record<AddType, string> = { prompt: "Prompt", spec: "Spec", reference: "Reference", note: "Sticky note" };
export function createActions(store: Store, stage: HTMLElement, zoom: Zoom) {
  const undoable = (message: string) => toast({ message, action: "Undo", onAction: () => { store.undo(); }, ms: 4000 });
  const focus = () => stage.focus({ preventScroll: true });
  const locked = () => store.get().locked;   // after a refusal by another window's save the canvas takes no more edits
  const choose = (blocks: Iterable<string> = [], link = "", frame = "") => store.select({ blocks: new Set(blocks), link, frame });
  /** The middle of what is on screen, as a world point. */
  const centre = () => { const v = zoom.get(); return [(stage.clientWidth / 2 - v.x) / v.k, (stage.clientHeight / 2 - v.y) / v.k] as const; };

  const a = {
    focus, choose, centre,
    /** A new block in the middle of the view, chosen. */
    add(type: AddType) {
      if (locked()) return;
      const [x, y] = centre(), r = addBlock(store.get().plan, type, x, y);
      if (store.edit(() => r.plan, `${ADD_LABEL[type]} added`)) choose([r.id]);
    },
    addFrame() {
      if (locked()) return;
      const [x, y] = centre(), r = addFrame(store.get().plan, x, y);
      store.edit(() => r.plan, "Frame added");
    },
    /** The "Add after…" menu: the block lands at the drop, linked to the block or frame the link came from. */
    addAfter(type: AddType, p: Extract<NonNullable<Popup>, { kind: "add" }>) {
      if (locked()) return;
      const plan = store.get().plan, from = plan.blocks.find((b) => b.id === p.from) ?? plan.frames.find((f) => f.id === p.from);
      if (!from) return;
      const r = addBlock(plan, type, p.wx, p.wy, { id: from.id, x: from.x, w: from.w }, p.fs);
      if (store.edit(() => r.plan, `${ADD_LABEL[type]} added after ${from.title}`)) choose([r.id]);
    },
    /** A link made by dragging from a port: refused with the reason, or made. */
    link(from: string, to: string, fs: Side, ts: Side) {
      if (locked()) return false;
      const why = refusal(store.get().plan, from, to);
      if (why) { toast({ message: why, kind: "info", ms: 3000 }); return false; }
      const p = store.get().plan, t = (id: string) => p.blocks.find((b) => b.id === id)?.title ?? p.frames.find((f) => f.id === id)?.title ?? "";
      return store.edit((q) => addLink(q, from, to, fs, ts), `Linked ${t(from)} to ${t(to)}`);
    },
    /** Delete: the chosen link, frame (its blocks stay) or blocks (the Brief stays). */
    remove() {
      if (locked()) return;
      const { selection, plan } = store.get();
      if (selection.link) { store.edit((p) => removeLink(p, selection.link), "Link removed"); choose(); return undoable("Link removed"); }
      if (selection.frame) { store.edit((p) => removeFrame(p, selection.frame), "Frame removed"); choose(); return undoable("Frame removed"); }
      if (!selection.blocks.size) return;
      const { removed } = removeBlocks(plan, selection.blocks);
      if (!removed) return toast({ message: "The Brief block cannot be removed.", kind: "info", ms: 3000 });
      const said = removed > 1 ? `${removed} blocks removed` : "Block removed", ids = [...selection.blocks].filter((id) => plan.blocks.find((b) => b.id === id)?.type !== "start");
      const go = () => { store.edit((p) => removeBlocks(p, selection.blocks).plan, said); store.dropDrafts(ids); choose(); undoable(said); };
      // L9-R11: the Undo toast brings a block back but not the text typed into it, so a block with text that is not saved asks first
      if (ids.some((id) => store.dirty(id)) && store.asker.current) {
        const q: Question = { title: removed > 1 ? "Remove blocks" : "Remove block", message: removed > 1 ? "A block has text that is not saved. Remove them anyway?" : "This block has text that is not saved. Remove it anyway?", confirm: "Remove", run: async () => { go(); } };
        return store.asker.current(q);
      }
      go();
    },
    /** The arrow keys. */
    nudge(dx: number, dy: number) {
      if (locked()) return;
      const { selection } = store.get();
      store.edit((p) => nudge(p, selection.blocks, selection.frame, dx, dy), "Moved");
    },
    /** The panel for one block (Enter, the ⋯ menu): the block is chosen too. `focus` puts the cursor in it. */
    openPanel(id: string, focus = false) { store.openPanel(id, focus); },
    /** From Studio in "Add after…": a new Prompt block titled like the Studio prompt, linked, with its text, which is saved after the graph that holds the block. */
    async addFromStudio(p: Extract<NonNullable<Popup>, { kind: "add" }> | { from: string; fs: Side; wx: number; wy: number }, pick: { id: string; title: string; text: string }) {
      if (locked()) return;
      const plan = store.get().plan, from = plan.blocks.find((b) => b.id === p.from) ?? plan.frames.find((f) => f.id === p.from);
      if (!from) return;
      const r = addBlock(plan, "prompt", p.wx, p.wy, { id: from.id, x: from.x, w: from.w }, p.fs, pick.title), next = setDerived(r.plan, r.id, { store: "studio", id: pick.id });
      if (!store.edit(() => next, `Prompt added after ${from.title}`)) return;
      choose([r.id]);
      if (!pick.text.trim()) return;
      await store.saver.flush();
      try { await api(`linkshell/${encodeURIComponent(store.id)}/blocks/${r.id}/text`, { method: "PUT", body: { text: pick.text, message: "" } }); store.setText(r.id, pick.text); }
      catch (e) { toast({ message: "Could not load the text: " + (e instanceof Error ? e.message : "the server did not answer."), kind: "failed", ms: 4000 }); }
    },
    /** From Studio in the panel: the text becomes an unsaved draft and the block remembers where it came from. */
    loadFromStudio(id: string, pick: { id: string; text: string }) {
      store.setDraft(id, pick.text, true);
      store.edit((p) => setDerived(p, id, { store: "studio", id: pick.id }), "Loaded from Studio");
      store.panelSay("Loaded from Studio. Review it, then press Save.");
    },
    toggleDone(id: string) { store.edit((p) => toggleDone(p, id), "Status changed"); },
    toggleFrame(id: string) { store.edit((p) => toggleFrame(p, id), "Frame opened or closed"); },
    /** Duplicate: the copy is saved with the graph first, then its text follows (the text route needs the block to be on the server). */
    async duplicate(id: string) {
      if (locked()) return;
      const r = duplicate(store.get().plan, id);
      if (!r || !store.edit(() => r.plan, "Block duplicated")) return;
      choose([r.id]);
      const text = store.texts[id], o = store.get().plan.blocks.find((b) => b.id === r.id);
      if (!text || !o || o.type === "note") return;
      store.texts[r.id] = text;
      await store.saver.flush();
      try { await api(`linkshell/${encodeURIComponent(store.id)}/blocks/${r.id}/text`, { method: "PUT", body: { text, message: "" } }); }
      catch (e) { toast({ message: "Could not copy the text: " + (e instanceof Error ? e.message : "the server did not answer."), kind: "failed", ms: 4000 }); }
    },
    /** A name was typed (or Esc: null). An empty or unchanged name changes nothing. */
    renamed(text: string | null) {
      const r = store.get().renaming, name = text?.trim() ?? "";
      store.rename(null);
      if (r && name) store.edit((p) => setTitle(p, r.kind, r.id, name), "Renamed");
      focus();
    },
    tidy() {
      if (locked()) return;
      if (store.get().plan.blocks.length < 2) return toast({ message: "Nothing to tidy yet.", kind: "info", ms: 2500 });
      if (!store.edit((p) => tidy(p), "Blocks arranged")) return;
      zoom.fit();
      undoable("Blocks arranged");
    },
    undo() { store.undo(); },
    redo() { store.redo(); },
  };
  return a;
}
export type Actions = ReturnType<typeof createActions>;
