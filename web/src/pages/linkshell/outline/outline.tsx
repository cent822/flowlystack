// The Outline view: the plan as an indented list you can type into. The Brief, then each phase with its steps (a Spec or Reference one level under the Prompt it feeds), then "No phase". It owns no data:
// every change goes through the store's `edit` (one step of history, the canvas autosave), so Undo works and the project saves like on the canvas. What the pure rules decide (rows, where a new block
// goes, moving into a phase, Clear plan, choosing) is in outline-edit.ts; this file is the keys, the focus and the words. Nothing here sends text anywhere.
import { PlusIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { go } from "@/lib/leave";
import { toast } from "@/lib/toast";
import { type Question, useConfirm } from "@/shared/confirm";
import { statuses } from "../canvas/geometry";
import { removeBlocks, removeFrame, toggleDone } from "../canvas/edit.ts";
import { type Store, useStore } from "../canvas/store";
import { hrefOf } from "../data";
import { Bar } from "./bar";
import { type AddKind, type Choice, addAt, addPhase, afterRemove, anchorOf, clearPlan, fieldIds, indentRow, isEmpty, movePick, outlineRows, pick, pickable, retitle } from "./outline-edit.ts";
import { BlockRowView, PhaseRowView } from "./row";

const undoable = (store: Store, message: string) => toast({ message, action: "Undo", onAction: () => { store.undo(); }, ms: 4000 });
const NO_CHOICE: Choice = { picked: [], anchor: "", cursor: "" };

export function Outline({ store }: { store: Store }) {
  const { plan, locked } = useStore(store), rows = useMemo(() => outlineRows(plan), [plan]), st = useMemo(() => statuses(plan), [plan]);
  const [picked, setPicked] = useState<string[]>([]), [said, setSaid] = useState(""), [, redraw] = useState(0), [ask, question] = useConfirm();
  const list = useRef<HTMLUListElement>(null), choice = useRef<Choice>(NO_CHOICE), pend = useRef<{ id: string; v: string } | null>(null), timer = useRef(0), want = useRef<{ id: string; select: boolean } | null>(null);
  const empty = isEmpty(plan);

  // ---- a title being typed: one step of history when it is finished (Enter, leaving the field, or 350 ms after the last key), never one per key
  const commit = () => {
    clearTimeout(timer.current); timer.current = 0;
    const q = pend.current;
    pend.current = null;
    if (!q) return;
    const kind = store.get().plan.frames.some((f) => f.id === q.id) ? "frame" : "block";
    store.edit((p) => retitle(p, kind, q.id, q.v), "Renamed");
  };
  const typed = (id: string, v: string) => { pend.current = { id, v }; clearTimeout(timer.current); timer.current = window.setTimeout(commit, 350); };
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") commit(); };
    addEventListener("pagehide", commit); document.addEventListener("visibilitychange", hide);
    return () => { removeEventListener("pagehide", commit); document.removeEventListener("visibilitychange", hide); commit(); };   // the tab changes or the project closes: what is typed goes in
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the focus: after a change the row is where it should be, with the cursor in its title
  const focusLater = (id: string, select: boolean) => { want.current = { id, select }; redraw((n) => n + 1); };
  useLayoutEffect(() => {
    const w = want.current;
    if (!w) return;
    want.current = null;
    const i = list.current?.querySelector<HTMLInputElement>(`[data-row="${CSS.escape(w.id)}"] input[data-title]`);
    if (!i) return;
    i.focus();
    if (w.select) i.select(); else i.setSelectionRange(i.value.length, i.value.length);
    i.scrollIntoView({ block: "nearest" });
  });
  useEffect(() => {   // a row that is gone (an Undo, a delete elsewhere) leaves the choice
    const ids = new Set(plan.blocks.map((b) => b.id));
    if (choice.current.picked.some((i) => !ids.has(i))) { choice.current = { ...choice.current, picked: choice.current.picked.filter((i) => ids.has(i)) }; setPicked(choice.current.picked); }
  }, [plan]);
  const fields = () => [...(list.current?.querySelectorAll<HTMLInputElement>("input[data-title]") ?? [])];
  const idOf = (el: Element | null) => el?.closest<HTMLElement>("[data-row]")?.dataset.row ?? "";
  const goTo = (i: HTMLInputElement | undefined) => { if (!i) return; i.focus(); i.setSelectionRange(i.value.length, i.value.length); i.scrollIntoView({ block: "nearest" }); };

  // ---- actions
  const say = (s: string) => setSaid(s);
  function add(kind: AddKind | "phase", from?: string) {
    if (store.get().locked) return;
    commit();
    const p = store.get().plan;
    if (kind === "phase") { const r = addPhase(p); if (store.edit(() => r.plan, "Phase added")) { say("Phase added"); focusLater(r.id, true); } return; }
    const r = addAt(p, kind, anchorOf(p, from ?? store.outline.last));
    if (store.edit(() => r.plan, "Block added")) { say("Block added"); focusLater(r.id, true); }
  }
  function indent(id: string, out: boolean) {
    commit();
    const m = indentRow(store.get().plan, id, out);
    if ("why" in m) { if (m.why) toast({ message: m.why, kind: "info", ms: 3000 }); return; }
    if (store.edit(() => m.plan, m.said)) say(m.said);
    focusLater(id, false);
  }
  /** Delete: the Brief never goes; text typed into a block and not saved asks first (the Undo toast brings the block back, not that text). */
  function removeIds(ids: string[], then?: () => void) {
    commit();
    const plan0 = store.get().plan, { removed } = removeBlocks(plan0, new Set(ids)), gone = ids.filter((i) => plan0.blocks.find((b) => b.id === i)?.type !== "start");
    if (!removed) return void toast({ message: "The Brief block cannot be removed.", kind: "info", ms: 3000 });
    const said = removed > 1 ? `${removed} blocks removed` : "Block removed";
    const run = () => { store.edit((p) => removeBlocks(p, new Set(gone)).plan, said); store.dropDrafts(gone); say(removed > 1 ? said : "Block removed"); undoable(store, said); then?.(); };
    if (gone.some((i) => store.dirty(i))) {
      const q: Question = { title: removed > 1 ? "Remove blocks" : "Remove block", message: removed > 1 ? "A block has text that is not saved. Remove them anyway?" : "This block has text that is not saved. Remove it anyway?", confirm: "Remove", run: async () => { run(); } };
      return ask(q);
    }
    run();
  }
  function remove(id: string) {
    const prev = afterRemove(fieldIds(rows), id), back = () => { if (prev) focusLater(prev, false); };
    if (plan.frames.some((f) => f.id === id)) {
      commit();
      if (store.edit((p) => removeFrame(p, id), "Phase removed")) { say("Phase removed"); undoable(store, "Phase removed"); back(); }
      return;
    }
    removeIds([id], back);
  }
  function deletePicked() {
    const ids = choice.current.picked;
    choice.current = NO_CHOICE; setPicked([]);
    if (ids.length) removeIds(ids);
  }
  function unpick() { if (choice.current.picked.length) { choice.current = NO_CHOICE; setPicked([]); } }
  function clear() {
    commit();
    const c = clearPlan(store.get().plan);
    if (!c.blocks && !c.frames) return;
    const lost = c.ids.some((i) => store.dirty(i));
    ask({
      title: "Clear the whole plan?",
      message: `This removes ${c.blocks} block${c.blocks === 1 ? "" : "s"}${c.frames ? ` and ${c.frames} phase${c.frames === 1 ? "" : "s"}` : ""} and every link, here and on the canvas. The Brief stays. You can Undo it right after.${lost ? " Text typed into a block and not saved is lost too." : ""}`,
      confirm: "Clear plan",
      run: async () => {
        const n = clearPlan(store.get().plan);
        choice.current = NO_CHOICE; setPicked([]);
        if (!store.edit(() => n.plan, "Plan cleared")) return;
        store.dropDrafts(n.ids); say("Plan cleared");
        undoable(store, `Plan cleared (${n.blocks} block${n.blocks === 1 ? "" : "s"}${n.frames ? `, ${n.frames} phase${n.frames === 1 ? "" : "s"}` : ""})`);
      },
    });
  }
  const choose = (id: string, how: "one" | "range") => {
    commit();
    choice.current = pick(pickable(rows), choice.current, id, how); setPicked(choice.current.picked);
    list.current?.focus({ preventScroll: true });
  };
  function movePicked(down: boolean, extend: boolean) {
    choice.current = movePick(pickable(rows), choice.current, down, extend); setPicked(choice.current.picked);
    list.current?.focus({ preventScroll: true });
    list.current?.querySelector(`[data-row="${CSS.escape(choice.current.cursor)}"]`)?.scrollIntoView({ block: "nearest" });
  }
  function open(id: string) { store.select({ blocks: new Set([id]), link: "", frame: "" }); store.reveal.current = id; void go(hrefOf(store.id)); }

  // ---- keys in a title, keys with rows chosen
  function onKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    const t = e.target as HTMLElement;
    if (e.nativeEvent.isComposing) return;
    if (t instanceof HTMLInputElement && t.hasAttribute("data-title")) {
      const id = idOf(t), phase = !!t.closest("[data-phase]");
      if (e.key === "Enter" && !e.shiftKey && !e.altKey) {   // Enter finishes the title; Cmd/Ctrl+Enter adds the next step
        e.preventDefault(); commit();
        if (e.metaKey || e.ctrlKey) { store.outline.last = id; add("prompt", id); } else t.blur();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const all = fields(), n = all.indexOf(t) + (e.key === "ArrowDown" ? 1 : -1);
        if (all[n]) { e.preventDefault(); goTo(all[n]); }
      } else if (e.key === "Tab") {
        if (phase) return;   // a phase heading is not indented: Tab leaves the field as usual
        e.preventDefault(); if (!locked) indent(id, e.shiftKey);
      } else if (e.key === "Backspace" && !t.value && !locked && plan.blocks.find((b) => b.id === id)?.type !== "start") {
        e.preventDefault(); remove(id);
      } else if (e.key === "Escape") t.blur();
      return;
    }
    if (!choice.current.picked.length) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); if (!locked) deletePicked(); }
    else if (e.key === "Escape") { e.preventDefault(); unpick(); }
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); movePicked(e.key === "ArrowDown", e.shiftKey); }
  }
  // After Enter finishes a title (or a click on empty space) no field has the focus: ↑ and ↓ go on from the row that had it last
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
      if (choice.current.picked.length || document.querySelector("[role=dialog][data-open],[role=alertdialog][data-open]")) return;
      if (e.target !== document.body && e.target !== list.current) return;
      const all = fields();
      if (!all.length) return;
      const at = all.findIndex((x) => idOf(x) === store.outline.last), down = e.key === "ArrowDown";
      e.preventDefault();
      goTo(all[at < 0 ? (down ? 0 : all.length - 1) : Math.max(0, Math.min(all.length - 1, at + (down ? 1 : -1)))]);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  // Cmd/Ctrl+click or Shift+click on a row chooses it instead of focusing its title
  function onMouseDown(e: React.MouseEvent<HTMLElement>) {
    const r = (e.target as HTMLElement).closest<HTMLElement>("[data-row]");
    if (!r || !(e.metaKey || e.ctrlKey || e.shiftKey) || (e.target as HTMLElement).closest("button") || r.dataset.type === "start" || r.hasAttribute("data-phase")) return;
    e.preventDefault(); choose(r.dataset.row!, e.shiftKey ? "range" : "one");
  }
  function onClick(e: React.MouseEvent<HTMLElement>) {
    const t = e.target as HTMLElement, add_ = t.closest<HTMLElement>("[data-add]"), act = t.closest<HTMLElement>("[data-act]");
    if (add_) return add(add_.dataset.add as AddKind | "phase");
    if (!act) return;
    const id = idOf(act);
    switch (act.dataset.act) {
      case "clear": return clear();
      case "delpicked": return deletePicked();
      case "unpick": return unpick();
      case "open": return open(id);
      case "delete": case "delphase": return remove(id);
      case "addin": store.outline.last = id; return add("prompt", id);
      case "status": if (store.edit((p) => toggleDone(p, id), "Status changed")) say("Status changed");
    }
  }

  return (
    <div data-outline="" className="flex min-h-0 flex-1 flex-col" onClick={onClick} onKeyDown={onKeyDown} onMouseDown={onMouseDown} onFocus={(e) => { const id = idOf(e.target as Element); if (id) store.outline.last = id; }}>
      <Bar picked={picked.length} locked={locked} empty={empty} />
      {locked && <p role="status" data-outline-locked="" className="mx-4 mt-3 rounded-md border bg-(--warn-bg) px-3 py-2 font-medium text-(--warn) text-sm max-sm:mx-3">This project changed in another tab or window. Reload this page to keep working. Nothing here can be changed until then.</p>}
      <div className="min-h-0 flex-1 overflow-y-auto" data-outline-scroll="">
        <ul ref={list} role="list" aria-label="Outline" tabIndex={-1} className="mx-auto grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-0.5 p-4 outline-none max-sm:p-2">
          {rows.map((r) => r.kind === "block"
            ? <BlockRowView key={r.b.id} r={r} status={st.get(r.b.id) ?? "todo"} picked={picked.includes(r.b.id)} locked={locked} onType={typed} />
            : r.kind === "phase" ? <PhaseRowView key={r.f.id} r={r} locked={locked} onType={typed} />
              : <li key="none" data-none="" className="mt-2 px-2 pt-1"><h3 className="font-semibold text-(--soft) text-[13px]">No phase</h3></li>)}
          {empty && (
            <li className="grid justify-items-center gap-3 px-4 py-8 text-center" data-empty="">
              <p className="hint max-w-md">No prompts yet. Add the first one, then press Ctrl+Enter in a title to add the next.</p>
              <Button type="button" size="sm" data-add="prompt" disabled={locked}><PlusIcon /><span>Add a prompt</span></Button>
            </li>
          )}
        </ul>
      </div>
      <p className="sr-only" role="status" aria-live="polite" data-outline-said="">{said}</p>
      {question}
    </div>
  );
}
