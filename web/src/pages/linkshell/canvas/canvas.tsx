// The picture of a plan: a stage with a dotted grid, one layer that pan and zoom move (the frames, the links, the cards), and the controls that float over it.
// The plan is edited here through input.ts (the mouse and keys), actions.ts (what each thing does) and the store (history and autosave).
import { useEffect, useRef, useState } from "react";
import { useConfirm } from "@/shared/confirm";
import { type Actions, createActions } from "./actions";
import { AddBar } from "./add-bar";
import { Cards } from "./cards";
import { Frames } from "./frames";
import { createInput } from "./input";
import { Legend } from "./legend";
import { Links } from "./links";
import { Minimap } from "./minimap";
import { Panel } from "./panel/panel";
import { StudioPicker } from "./panel/studio-picker";
import { Popups } from "./popups";
import { onScreen } from "./geometry";
import { type Store, useStore } from "./store";
import { type Zoom, createZoom } from "./zoom";
import { ZoomBar } from "./zoom-bar";

const GRID_DOTS = "radial-gradient(circle, var(--line-strong) 1px, transparent 1.3px)";

/** What the polite region says after a choice. */
function chosen({ plan, selection }: ReturnType<Store["get"]>) {
  const n = selection.blocks.size;
  if (n === 1) { const b = plan.blocks.find((x) => selection.blocks.has(x.id))!; return `Chosen: ${b.title}`; }
  if (n) return `Chosen: ${n} blocks`;
  if (selection.link) return "Chosen: a link";
  if (selection.frame) return `Chosen: frame ${plan.frames.find((f) => f.id === selection.frame)?.title ?? ""}`;
  return "";
}

export function Canvas({ store }: { store: Store }) {
  const state = useStore(store), { plan, d, selection } = state;
  const stage = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), live = useRef<SVGPathElement>(null), [zoom, setZoom] = useState<Zoom | null>(null), [actions, setActions] = useState<Actions | null>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stage.current!, z = createZoom(el, world.current!, { onView: (v) => store.view.set(v), bounds: () => store.get().d.bounds }), act = createActions(store, el, z), input = createInput(el, store, z, act, () => live.current);
    // first placement, once the stage has a size (a hidden or tiny one has none): the remembered view, else fit; a visit that comes back finds the view it left
    const place = () => store.view.place(() => { const v = store.view.placed() ? store.view.get() : store.start; if (v) z.to(v, 0); else z.fit(0); reveal(); });
    const reveal = () => {   // "Show on canvas" in Follow: the block is chosen already; bring it into view when it is off screen
      const id = store.reveal.current, b = id ? store.get().plan.blocks.find((x) => x.id === id) : undefined;
      store.reveal.current = "";
      if (b && !onScreen(b, z.get(), el.clientWidth, el.clientHeight)) z.centreOn(b.x + b.w / 2, b.y + b.h / 2, 0);
    };
    let placed = false;
    const watch = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
      if (!placed && el.clientWidth > 200) { placed = true; place(); }
    });
    watch.observe(el);
    setZoom(z); setActions(act);
    return () => { watch.disconnect(); input.destroy(); z.destroy(); setZoom(null); setActions(null); };
  }, [store]);
  const [ask, question] = useConfirm();
  useEffect(() => { store.asker.current = ask; return () => { store.asker.current = null; }; });
  const onRenamed = (text: string | null) => actions?.renamed(text);
  const label = `Linkshell canvas, ${plan.blocks.length.toLocaleString("en-US")} blocks, ${plan.links.length.toLocaleString("en-US")} links. Keys: Tab and Shift+Tab walk the steps in run order, F fits the plan, Escape clears the choice, Command or Control A chooses every block, Space with a drag pans.`;
  return (
    <div className="group/canvas relative min-h-0 flex-1 overflow-hidden" data-canvas="" data-panel-open={state.panel ? "" : undefined}>
      <Legend />
      <AddBar actions={actions} />
      <div
        ref={stage} data-stage="" tabIndex={0} role="group" aria-label={label}
        className="absolute inset-0 touch-none overflow-hidden bg-(--page) outline-none focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--focus) data-dragging:cursor-grabbing data-panning:cursor-grabbing data-middle:cursor-grabbing data-space:cursor-grab"
        style={{ backgroundImage: GRID_DOTS, backgroundSize: "18px 18px" }}
      >
        <div ref={world} data-world="" className="absolute top-0 left-0 origin-top-left">
          <Frames plan={plan} d={d} selected={selection.frame} renaming={state.renaming?.kind === "frame" ? state.renaming.id : ""} onRenamed={onRenamed} />
          <Links paths={d.paths} selected={selection.link} />
          <svg width="1" height="1" aria-hidden="true" className="pointer-events-none absolute top-0 left-0 overflow-visible"><path ref={live} data-live="" d="" fill="none" className="stroke-(--soft)" strokeWidth={1.5} strokeLinecap="round" /></svg>
          <Cards plan={plan} d={d} selected={selection.blocks} renaming={state.renaming?.kind === "block" ? state.renaming.id : ""} onRenamed={onRenamed} />
        </div>
      </div>
      {/* after the canvas in the page's order: Tab on the canvas walks the steps, Esc lets go of it, and the next Tab reaches the zoom buttons */}
      <ZoomBar store={store} zoom={zoom} actions={actions} />
      <Minimap store={store} zoom={zoom} size={size} />
      <Popups store={store} actions={actions} />
      <Panel store={store} actions={actions} />
      <StudioPicker store={store} actions={actions} />
      {question}
      <p className="sr-only" role="status" aria-live="polite" data-chosen="">{chosen(state)}</p>
      <p className="sr-only" role="status" aria-live="polite" data-said="">{state.said}</p>
    </div>
  );
}
