// The minimap, bottom right: the frames, a bar for each block coloured by its state, the chosen blocks marked, and the part you see as a frame. A click or a drag jumps there.
import { memo } from "react";
import { bounds, hiddenIn, miniMap, miniToWorld, frameHeight } from "./geometry";
import { type Store, useStore, useView } from "./store";
import type { Zoom } from "./zoom";

const W = 140, H = 92, PAD = 6;
const FILL = { done: "fill-(--ok)", ready: "fill-(--inf)", skipped: "fill-(--line-strong)", todo: "fill-(--line-strong)" };

/** The frames and bars, in the world's own units: the scale and place of the minimap are a transform of the group, so moving the view never draws them again. */
const Shapes = memo(function Shapes({ store }: { store: Store }) {
  const { plan, d, selection } = useStore(store);
  return (
    <>
      {plan.frames.map((f) => <rect key={f.id} x={f.x} y={f.y} width={f.w} height={frameHeight(f)} rx={12} vectorEffect="non-scaling-stroke" className="fill-none stroke-(--line-strong)" strokeWidth={1} />)}
      {plan.blocks.filter((b) => !hiddenIn(d.ix, b)).map((b) => {
        const on = selection.blocks.has(b.id);
        return <rect key={b.id} x={b.x} y={b.y} width={b.w} height={b.h} rx={8} data-status={d.status.get(b.id)} data-selected={on || undefined} className={on ? "fill-(--mark)" : FILL[d.status.get(b.id) ?? "todo"]} />;
      })}
    </>
  );
});

export const Minimap = memo(function Minimap({ store, zoom, size }: { store: Store; zoom: Zoom | null; size: { w: number; h: number } }) {
  const { plan, d } = useStore(store), t = useView(store);
  const bb = bounds(plan, d.ix, { t, w: size.w, h: size.h }), m = bb && miniMap(bb, W, H, PAD);
  if (!m) return null;
  const jump = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect(), [x, y] = miniToWorld(m, e.clientX - r.left, e.clientY - r.top);
    zoom?.centreOn(x, y, 0);
  };
  return (
    <svg
      data-ctl="" data-minimap="" width={W} height={H} aria-hidden="true" className="absolute right-3 bottom-3 z-10 group-data-panel-open/canvas:right-98 touch-none cursor-pointer rounded-lg border bg-(--card) shadow-(--sh-sm) max-sm:right-2 max-sm:bottom-2"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); jump(e); }} onPointerMove={(e) => { if (e.buttons & 1) jump(e); }}
    >
      <g transform={`translate(${m.ox} ${m.oy}) scale(${m.s})`}>
        <Shapes store={store} />
        <rect data-view="" x={-t.x / t.k} y={-t.y / t.k} width={size.w / t.k} height={size.h / t.k} rx={12} vectorEffect="non-scaling-stroke" className="fill-none stroke-(--ink)" strokeWidth={1.5} />
      </g>
    </svg>
  );
});
