// The mouse and keys of the canvas that do not edit: a click selects (Shift adds), Shift with a drag draws a box, a click on empty canvas selects the frame under it,
// the keys F, Esc, Tab and ⌘A, Space with a drag, the wheel. Plain code on the stage; what it chooses goes into the store.
import { dialogOpen, menuOpen } from "@/lib/hotkeys";
import { blocksIn, frameUnder, onScreen, stepFrom } from "./geometry";
import type { Store } from "./store";
import type { Zoom } from "./zoom";

const typing = (e: Event) => { const t = e.target as HTMLElement; return /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable; };

export function createInput(stage: HTMLElement, store: Store, zoom: Zoom) {
  const off: (() => void)[] = [], on = <T extends EventTarget>(t: T, type: string, f: (e: any) => void, o?: AddEventListenerOptions) => { t.addEventListener(type, f, o); off.push(() => t.removeEventListener(type, f, o)); };
  const here = (e: { clientX: number; clientY: number }) => { const r = stage.getBoundingClientRect(), v = zoom.get(); return [(e.clientX - r.left - v.x) / v.k, (e.clientY - r.top - v.y) / v.k] as const; };
  const choose = (blocks: Iterable<string> = [], link = "", frame = "") => store.select({ blocks: new Set(blocks), link, frame });
  let boxed = false;   // a box was just drawn: the click that ends it selects nothing more

  // ---- clicking
  on(stage, "click", (e: MouseEvent) => {
    if (boxed) { boxed = false; return; }
    const target = e.target as Element;
    if (!target.isConnected || target.closest("[data-ctl]")) return;
    const hit = target.closest<HTMLElement>("[data-hit]"), block = target.closest<HTMLElement>("[data-block]");
    if (hit) return choose([], hit.dataset.id);
    if (block) {
      const id = block.dataset.block!, now = new Set(store.get().selection.blocks);
      if (!e.shiftKey) return choose([id]);
      if (now.has(id)) now.delete(id); else now.add(id);
      return choose(now);
    }
    const [x, y] = here(e), f = frameUnder(store.get().plan, x, y);   // empty canvas: the frame under the pointer (the smallest, when they overlap), else nothing
    choose([], "", f?.id);
  });

  // ---- Shift and a drag: a box
  on(stage, "mousedown", (e: MouseEvent) => {
    if (e.button || !e.shiftKey || (e.target as Element).closest("[data-ctl], [data-hit]")) return;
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

  // ---- the keys: only while the focus is on the canvas (or nowhere); Tab only on the canvas itself. Esc lets go of the focus everywhere in the app, so a keyboard user can leave the canvas with it
  on(window, "keydown", (e: KeyboardEvent) => {
    if (!stage.isConnected || e.defaultPrevented || e.isComposing || dialogOpen() || menuOpen() || typing(e)) return;
    const at = document.activeElement, onStage = !!at && stage.contains(at), free = !at || at === document.body;
    if (!onStage && !free) return;   // some other control has the focus: the keys are its
    const mod = e.metaKey || e.ctrlKey, plain = !mod && !e.altKey;
    const { selection, d, plan } = store.get();
    if (mod && !e.altKey && e.code === "KeyA") { e.preventDefault(); choose(plan.blocks.filter((b) => !d.ix.frames.get(b.frame)?.collapsed).map((b) => b.id)); }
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
    else if (e.key === "Escape" && (selection.blocks.size || selection.link || selection.frame)) { e.preventDefault(); choose(); }   // the app's own Esc has already let go of the focus (lib/hotkeys.ts)
  });
  on(window, "keyup", (e: KeyboardEvent) => { if (e.code === "Space") zoom.setSpace(false); });
  on(window, "blur", () => zoom.setSpace(false));

  return { destroy: () => off.forEach((f) => f()) };
}
