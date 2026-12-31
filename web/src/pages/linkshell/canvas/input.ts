// The mouse and keys of the canvas. Choosing: a click (Shift adds), Shift with a drag draws a box, a click on empty canvas chooses the frame under it, F, Esc, Tab and ⌘A, Space with a drag, the
// wheel. Editing: a drag moves a block (the whole choice goes along) or a frame (its blocks too) on the 10px grid, the corner resizes a frame, a drag from a port makes a link, the badge, the
// ⋯, the chevron and a plain click on a block do what they say, a double click renames, and the keys Delete, the arrows, ⌘Z, ⌘⇧Z and the five Linkshell keys. Plain code on the stage;
// what it changes goes through the store (history, autosave), what it chooses goes into the store too.
import { drag, select } from "d3";
import { dialogOpen, matches, menuOpen } from "@/lib/hotkeys";
import type { Actions } from "./actions";
import { MIN_FRAME, adoptFree, endOf, moveBlocks, moveFrame, nearestSide, refusal, resizeFrame, settle, snap } from "./edit.ts";
import { anchor, blocksIn, curve, frameUnder, onScreen, stepFrom } from "./geometry";
import { closed } from "./popups";
import type { Store } from "./store";
import type { Plan, Side } from "./types";
import type { Zoom } from "./zoom";

const typing = (e: Event) => { const t = e.target as HTMLElement; return /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable; };
/** The controls and the text fields that a press on is theirs, not the canvas's. */
const OWN = "[data-ctl], [data-hit], [data-port], [data-status-btn], [data-more], [data-tog], textarea, input, [data-popup-menu]";

type Gesture =
  | { kind: "card"; before: Plan; ids: ReadonlySet<string>; lead: string; rx: number; ry: number; moved: boolean }
  | { kind: "frame"; before: Plan; id: string; rx: number; ry: number; moved: boolean }
  | { kind: "resize"; before: Plan; id: string; rw: number; rh: number; moved: boolean };

export function createInput(stage: HTMLElement, store: Store, zoom: Zoom, actions: Actions, live: () => SVGPathElement | null) {
  const off: (() => void)[] = [], on = <T extends EventTarget>(t: T, type: string, f: (e: any) => void, o?: AddEventListenerOptions) => { t.addEventListener(type, f, o); off.push(() => t.removeEventListener(type, f, o)); };
  const here = (e: { clientX: number; clientY: number }) => { const r = stage.getBoundingClientRect(), v = zoom.get(); return [(e.clientX - r.left - v.x) / v.k, (e.clientY - r.top - v.y) / v.k] as const; };
  const { choose } = actions;
  const locked = () => store.get().locked;
  let boxed = false;   // a box was just drawn: the click that ends it selects nothing more
  let linked = false;   // a link was just dragged from a port: the click that ends it is not a click on the block

  // ---- what a press would take hold of
  /** A press on a block, a frame (anywhere in it that is not another block), its corner: a drag moves or resizes. */
  const grab = (e: MouseEvent): "card" | "frame" | "resize" | null => {
    if (locked()) return null;
    const t = e.target as Element;
    if (!t.isConnected || t.closest(OWN)) return null;
    if (t.closest("[data-resize]")) return "resize";
    if (t.closest("[data-block]")) return "card";
    const [x, y] = here(e);
    return !e.shiftKey && frameUnder(store.get().plan, x, y) ? "frame" : null;
  };
  // a drag that starts on a thing the canvas edits is not a pan (Space makes it one)
  zoom.setGrab((e) => !locked() && (!!(e.target as Element).closest("[data-block], [data-resize], [data-port], [data-tog], [data-frame-title]") || !!frameUnder(store.get().plan, ...here(e))));

  // ---- dragging: blocks, frames, the corner
  let g: Gesture | null = null;
  const dragger = drag<HTMLElement, unknown>().container(stage).clickDistance(3)
    .filter((e: MouseEvent) => !e.button && !e.ctrlKey && !zoom.isSpace() && !!grab(e))
    .on("start", (e) => {
      const src = e.sourceEvent as MouseEvent, kind = grab(src)!, plan = store.get().plan;
      store.popup(null);   // d3-drag swallows the mousedown, so a menu left open by another card is closed here
      if (kind === "card") {
        const id = (src.target as Element).closest<HTMLElement>("[data-block]")!.dataset.block!, sel = store.get().selection.blocks;
        if (!sel.has(id) && !src.shiftKey) choose([id]);
        const ids = store.get().selection.blocks.has(id) ? store.get().selection.blocks : new Set([id]), b = plan.blocks.find((x) => x.id === id)!;   // a block inside the choice drags the whole choice
        g = { kind, before: plan, ids, lead: id, rx: b.x, ry: b.y, moved: false };
      } else if (kind === "frame") {
        const [x, y] = here(src), f = frameUnder(plan, x, y)!;
        choose([], "", f.id);
        g = { kind, before: plan, id: f.id, rx: f.x, ry: f.y, moved: false };
      } else {
        const f = plan.frames.find((x) => x.id === (src.target as Element).closest<HTMLElement>("[data-frame]")!.dataset.frame)!;
        g = { kind, before: plan, id: f.id, rw: f.w, rh: f.h, moved: false };
      }
      stage.dataset.dragging = "";
    })
    .on("drag", (e) => {
      const cur = g;
      if (!cur) return;
      const k = zoom.get().k, plan = store.get().plan;
      if (cur.kind === "card") {
        cur.rx += e.dx / k; cur.ry += e.dy / k;
        const lead = plan.blocks.find((b) => b.id === cur.lead)!, dx = snap(cur.rx) - lead.x, dy = snap(cur.ry) - lead.y;
        if (!dx && !dy) return;
        cur.moved = true; store.preview(moveBlocks(plan, cur.ids, dx, dy), cur.ids);
      } else if (cur.kind === "frame") {
        cur.rx += e.dx / k; cur.ry += e.dy / k;
        const f = plan.frames.find((x) => x.id === cur.id)!, dx = snap(cur.rx) - f.x, dy = snap(cur.ry) - f.y;
        if (!dx && !dy) return;
        cur.moved = true; store.preview(moveFrame(plan, f.id, dx, dy), new Set([f.id, ...plan.blocks.filter((b) => b.frame === f.id).map((b) => b.id)]));
      } else {
        cur.rw += e.dx / k; cur.rh += e.dy / k;
        const next = resizeFrame(plan, cur.id, Math.max(MIN_FRAME.w, snap(cur.rw)), Math.max(MIN_FRAME.h, snap(cur.rh)));
        if (next === plan) return;
        cur.moved = true; store.preview(next, new Set([cur.id]));
      }
    })
    .on("end", () => {
      const done = g; g = null; delete stage.dataset.dragging;
      if (!done?.moved) return;
      const plan = store.get().plan, n = done.kind === "card" ? done.ids.size : 1;
      if (done.kind === "card") store.commit(done.before, settle(plan, done.ids), n > 1 ? `${n} blocks moved` : "Block moved");
      else if (done.kind === "frame") store.commit(done.before, plan, "Frame moved");
      else store.commit(done.before, adoptFree(plan), "Frame resized");
    });
  select(stage).call(dragger);
  off.push(() => select(stage).on(".drag", null));

  // ---- clicking
  on(stage, "click", (e: MouseEvent) => {
    if (boxed) { boxed = false; return; }
    if (linked) { linked = false; return; }
    const target = e.target as Element;
    if (!target.isConnected || target.closest("[data-ctl], textarea, [data-popup-menu]")) return;
    const blockEl = target.closest<HTMLElement>("[data-block]"), id = blockEl?.dataset.block ?? "";
    if (target.closest("[data-status-btn]")) return actions.toggleDone(id);
    if (target.closest("[data-port]")) return;
    const more = target.closest<HTMLElement>("[data-more]");
    if (more) { if (!store.get().selection.blocks.has(id)) choose([id]); if (!locked()) store.popup({ kind: "card", id, anchor: more }); return; }
    const tog = target.closest<HTMLElement>("[data-tog]");
    if (tog) return actions.toggleFrame(tog.closest<HTMLElement>("[data-frame]")!.dataset.frame!);
    const hit = target.closest<HTMLElement>("[data-hit]");
    if (hit) return choose([], hit.dataset.id);
    if (blockEl) {
      const now = new Set(store.get().selection.blocks);
      if (e.shiftKey) { if (now.has(id)) now.delete(id); else now.add(id); return choose(now); }
      const many = now.size > 1;   // a plain click opens "Add after…" beside the block (not on a note, not while several are chosen, not again at once after the menu was closed by this click)
      choose([id]);
      const b = store.get().plan.blocks.find((x) => x.id === id);
      if (!b || b.type === "note" || many || locked() || (closed.id === id && Date.now() - closed.at < 400)) return;
      const r = blockEl.getBoundingClientRect(), [wx, wy] = here({ clientX: r.right + 8, clientY: r.top });
      return store.popup({ kind: "add", from: id, fs: "r", wx, wy, cx: r.right + 8, cy: r.top });
    }
    const [x, y] = here(e), f = frameUnder(store.get().plan, x, y);   // empty canvas: the frame under the pointer (the smallest, when they overlap), else nothing
    choose([], "", f?.id);
  });
  on(stage, "dblclick", (e: MouseEvent) => {
    const t = e.target as Element, block = t.closest<HTMLElement>("[data-block]");
    if (t.closest("[data-title]") && block) store.rename({ kind: "block", id: block.dataset.block! });
    else if (t.closest("[data-frame-title]")) { const f = frameUnder(store.get().plan, ...here(e)); if (f) store.rename({ kind: "frame", id: f.id }); }
  });

  // ---- Shift and a drag: a box
  on(stage, "mousedown", (e: MouseEvent) => {
    if (e.button || !e.shiftKey || (e.target as Element).closest(OWN + ", [data-block], [data-frame-title], [data-resize]")) return;
    e.preventDefault();
    const r0 = stage.getBoundingClientRect(), box = document.createElement("div");
    box.setAttribute("aria-hidden", "true");
    box.style.cssText = "position:absolute;z-index:5;pointer-events:none;border:1px solid var(--ink);background:color-mix(in srgb,var(--ink) 10%,transparent);border-radius:2px";
    stage.append(box);
    const rect = (ev: MouseEvent) => ({ x: Math.min(e.clientX, ev.clientX) - r0.left, y: Math.min(e.clientY, ev.clientY) - r0.top, w: Math.abs(ev.clientX - e.clientX), h: Math.abs(ev.clientY - e.clientY) });
    const move = (ev: MouseEvent) => { const q = rect(ev); Object.assign(box.style, { left: q.x + "px", top: q.y + "px", width: q.w + "px", height: q.h + "px" }); };
    const up = (ev: MouseEvent) => {
      removeEventListener("mousemove", move); removeEventListener("mouseup", up); box.remove();
      const q = rect(ev);
      if (q.w < 4 && q.h < 4) return;   // a click: the click handler takes it
      boxed = true; setTimeout(() => { boxed = false; }, 0);
      const v = zoom.get(), x0 = (q.x - v.x) / v.k, y0 = (q.y - v.y) / v.k, { plan, d } = store.get();
      choose(blocksIn(plan, d.ix, x0, y0, x0 + q.w / v.k, y0 + q.h / v.k).map((b) => b.id));
    };
    addEventListener("mousemove", move); addEventListener("mouseup", up);
    off.push(() => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); box.remove(); });
  });

  // ---- a drag from a port: a link
  on(stage, "mousedown", (e: MouseEvent) => {
    const port = (e.target as Element).closest<HTMLElement>("[data-port]");
    if (!port || e.button || locked()) return;
    e.preventDefault(); store.popup(null);
    const holder = port.closest<HTMLElement>("[data-block], [data-frame]")!, fromId = holder.dataset.block ?? holder.dataset.frame!, fs = port.dataset.port as Side;
    const from = endOf(store.get().plan, fromId)!, [x1, y1] = anchor(from, fs), path = live();
    const dropAt = (ev: MouseEvent) => {   // a block under the pointer, a frame's port, or a collapsed frame anywhere on its row
      const hit = document.elementFromPoint(ev.clientX, ev.clientY), el = hit?.closest<HTMLElement>("[data-block]"), fp = hit?.closest("[data-frame] [data-port]");
      const id = el ? el.dataset.block! : fp ? fp.closest<HTMLElement>("[data-frame]")!.dataset.frame! : (() => { const f = frameUnder(store.get().plan, ...here(ev)); return f?.collapsed ? f.id : ""; })();
      return id && id !== fromId ? id : "";
    };
    const sideAt = (ev: MouseEvent, id: string): Side => {   // the port under the pointer, else the side of the box nearest to it
      const p = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-port]");
      return p?.dataset.port ? (p.dataset.port as Side) : nearestSide(endOf(store.get().plan, id)!, ...here(ev));
    };
    const clear = () => stage.querySelectorAll("[data-drop], [data-near]").forEach((n) => { n.removeAttribute("data-drop"); n.removeAttribute("data-near"); });
    port.setAttribute("data-near", "");
    const move = (ev: MouseEvent) => {
      const [x, y] = here(ev), id = dropAt(ev);
      path?.setAttribute("d", curve(x1, y1, fs, x, y, null, null));
      clear(); port.setAttribute("data-near", "");
      if (id && !refusal(store.get().plan, fromId, id)) {   // the block under the line shows its four points; the one the link would take is lit, and the line snaps to it
        const el = stage.querySelector(`[data-block="${id}"], [data-frame="${id}"]`), sd = sideAt(ev, id), to = endOf(store.get().plan, id)!;
        el?.setAttribute("data-drop", ""); el?.querySelector(`[data-port=${sd}]`)?.setAttribute("data-near", "");
        const [x2, y2] = anchor(to, sd);
        path?.setAttribute("d", curve(x1, y1, fs, x2, y2, sd, null));
      }
    };
    const up = (ev: MouseEvent) => {
      removeEventListener("mousemove", move); removeEventListener("mouseup", up);
      path?.setAttribute("d", ""); clear();
      linked = true; setTimeout(() => { linked = false; }, 0);
      const id = dropAt(ev);
      if (id) return void actions.link(fromId, id, fs, sideAt(ev, id));
      const over = document.elementFromPoint(ev.clientX, ev.clientY);
      if (over?.closest("[data-ctl], [data-popup-menu]")) return;
      const [wx, wy] = here(ev);
      store.popup({ kind: "add", from: fromId, fs, wx, wy, cx: ev.clientX, cy: ev.clientY });   // a drop on empty canvas: "Add after…"
    };
    addEventListener("mousemove", move); addEventListener("mouseup", up);
    off.push(() => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); clear(); });
  });

  // ---- the wheel: a plain scroll pans (Ctrl or ⌘ zooms: d3-zoom); with the middle button held it zooms round the pointer
  on(stage, "wheel", (e: WheelEvent) => {
    if ((e.target as Element).closest("[data-ctl]")) return;
    const lines = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    if (e.buttons & 4) { e.preventDefault(); e.stopImmediatePropagation(); const r = stage.getBoundingClientRect(); zoom.zoomAt(Math.exp(-e.deltaY * lines * 0.002), [e.clientX - r.left, e.clientY - r.top]); return; }
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    zoom.pan(e.deltaX * lines, e.deltaY * lines);
  }, { passive: false, capture: true });
  on(stage, "mousedown", (e: MouseEvent) => { if (e.button === 1) { e.preventDefault(); stage.toggleAttribute("data-middle", true); } });
  on(window, "mouseup", (e: MouseEvent) => { if (e.button === 1) stage.toggleAttribute("data-middle", false); });

  // ---- the keys. The five Linkshell keys work wherever the focus is (but not in a field, a dialog or a menu); the others only while the focus is on the canvas (or nowhere); Tab only on the canvas
  // itself. Esc lets go of the focus everywhere in the app, so a keyboard user can leave the canvas with it
  on(window, "keydown", (e: KeyboardEvent) => {
    const ours = document.querySelector("[data-popup-menu]");   // the "Add after…" menu does not take the keys while the focus is on the canvas: the arrows and Delete still work
    if (!stage.isConnected || e.defaultPrevented || e.isComposing || dialogOpen() || (menuOpen() && !(ours && !ours.contains(document.activeElement))) || typing(e)) return;
    if (matches(e, "lsadd")) { e.preventDefault(); return actions.add("prompt"); }
    if (matches(e, "lsref")) { e.preventDefault(); return actions.add("reference"); }
    if (matches(e, "lsnote")) { e.preventDefault(); return actions.add("note"); }
    if (matches(e, "lsframe")) { e.preventDefault(); return actions.addFrame(); }
    if (matches(e, "lstidy")) { e.preventDefault(); return actions.tidy(); }
    const at = document.activeElement, onStage = !!at && stage.contains(at), free = !at || at === document.body;
    if (!onStage && !free) return;   // some other control has the focus: the keys are its
    const mod = e.metaKey || e.ctrlKey, plain = !mod && !e.altKey;
    const { selection, d, plan } = store.get(), something = selection.blocks.size || selection.link || selection.frame;
    if (mod && !e.altKey && e.code === "KeyZ") { e.preventDefault(); if (e.shiftKey) actions.redo(); else actions.undo(); }
    else if (mod && !e.altKey && e.code === "KeyA") { e.preventDefault(); choose(plan.blocks.filter((b) => !d.ix.frames.get(b.frame)?.collapsed).map((b) => b.id)); }
    else if (plain && (e.key === "Delete" || e.key === "Backspace") && something) { e.preventDefault(); actions.remove(); }
    else if (plain && e.key.startsWith("Arrow") && (selection.blocks.size || selection.frame)) {
      e.preventDefault();
      const n = e.shiftKey ? 50 : 10;
      actions.nudge(e.key === "ArrowLeft" ? -n : e.key === "ArrowRight" ? n : 0, e.key === "ArrowUp" ? -n : e.key === "ArrowDown" ? n : 0);
    }
    else if (plain && e.key === "Enter" && selection.blocks.size === 1 && !selection.link && !selection.frame) { e.preventDefault(); actions.openPanel([...selection.blocks][0], true); }
    else if (plain && e.key.toLowerCase() === "f") { e.preventDefault(); zoom.fit(); }
    else if (plain && e.key === "Tab" && onStage) {
      const next = stepFrom(d.steps, selection.blocks, e.shiftKey ? -1 : 1);
      if (!next) return;
      e.preventDefault();
      choose([next.id]);
      const v = zoom.get();
      if (!onScreen(next, v, stage.clientWidth, stage.clientHeight)) zoom.centreOn(next.x + next.w / 2, next.y + next.h / 2, 250);
    }
    else if (plain && e.code === "Space") { e.preventDefault(); zoom.setSpace(true); }
    else if (e.key === "Escape" && something) { e.preventDefault(); choose(); }   // the app's own Esc has already let go of the focus (lib/hotkeys.ts)
  });
  on(window, "keyup", (e: KeyboardEvent) => { if (e.code === "Space") zoom.setSpace(false); });
  on(window, "blur", () => zoom.setSpace(false));

  return { destroy: () => off.forEach((f) => f()) };
}
