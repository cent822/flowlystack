// The picture of a plan: a stage with a dotted grid, one layer that pan and zoom move (the frames, the links, the cards), and the controls that float over it.
// Reading and moving only: the plan itself is never changed here.
import { useEffect, useRef, useState } from "react";
import { Cards } from "./cards";
import { Frames } from "./frames";
import { createInput } from "./input";
import { Legend } from "./legend";
import { Links } from "./links";
import { Minimap } from "./minimap";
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
  const stage = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), [zoom, setZoom] = useState<Zoom | null>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stage.current!, z = createZoom(el, world.current!, { onView: (v) => store.view.set(v), bounds: () => store.get().d.bounds }), input = createInput(el, store, z);
    // first placement, once the stage has a size (a hidden or tiny one has none): the remembered view, else fit; a visit that comes back finds the view it left
    const place = () => store.view.place(() => { const v = store.view.placed() ? store.view.get() : store.start; if (v) z.to(v, 0); else z.fit(0); });
    let placed = false;
    const watch = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
      if (!placed && el.clientWidth > 200) { placed = true; place(); }
    });
    watch.observe(el);
    setZoom(z);
    return () => { watch.disconnect(); input.destroy(); z.destroy(); setZoom(null); };
  }, [store]);
  const label = `Linkshell canvas, ${plan.blocks.length.toLocaleString("en-US")} blocks, ${plan.links.length.toLocaleString("en-US")} links. Keys: Tab and Shift+Tab walk the steps in run order, F fits the plan, Escape clears the choice, Command or Control A chooses every block, Space with a drag pans.`;
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden" data-canvas="">
      <Legend />
      <div
        ref={stage} data-stage="" tabIndex={0} role="group" aria-label={label}
        className="absolute inset-0 touch-none overflow-hidden bg-(--page) outline-none focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--focus) data-panning:cursor-grabbing data-middle:cursor-grabbing data-space:cursor-grab"
        style={{ backgroundImage: GRID_DOTS, backgroundSize: "18px 18px" }}
      >
        <div ref={world} data-world="" className="absolute top-0 left-0 origin-top-left">
          <Frames plan={plan} d={d} selected={selection.frame} />
          <Links paths={d.paths} selected={selection.link} />
          <Cards plan={plan} d={d} selected={selection.blocks} />
        </div>
      </div>
      {/* after the canvas in the page's order: Tab on the canvas walks the steps, Esc lets go of it, and the next Tab reaches the zoom buttons */}
      <ZoomBar store={store} zoom={zoom} />
      <Minimap store={store} zoom={zoom} size={size} />
      <p className="sr-only" role="status" aria-live="polite" data-chosen="">{chosen(state)}</p>
    </div>
  );
}
