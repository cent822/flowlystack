// Shape 3 (Documents mode): how big the documents are (today's chart, ../frontend/js/gallery/charts/lengths.js). Columns count documents by length in words on a log scale (most
// collections have a few huge files next to many small ones); the pale columns are all documents, the dark ones those that pass the filters. Click a column to select the documents in
// that range; again to clear. Under the chart: the shortest, the median and the longest. Words are counted from the passages, so they are about right, not exact.
// S7-R20: that line is one line; a long file name is cut with "…" and the numbers stay.
import { bin, format, max, median, scaleLinear } from "d3";
import { Svg, useTip, useWidth } from "../chart-parts";
import { setSel } from "../store";
import { plural } from "../text";
import { useDocView as useView } from "../view";

const HEIGHT = 190, AXIS = 22, LEFT = 30;
const words = (v: number) => format(",.0f")(10 ** v);

export function Lengths() {
  return useView().snap.rows.length >= 2 ? <Columns /> : <p className="hint py-6 text-center">Not enough documents to compare their length.</p>;
}

function Columns() {
  const { snap, filters, kept } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), h = HEIGHT, R = snap.rows;
  const lw = (r: { w: number }) => Math.log10(Math.max(1, r.w)), lo = Math.min(...R.map(lw)), hi = Math.max(...R.map(lw)), dom: [number, number] = hi - lo < 0.3 ? [lo - 0.15, hi + 0.15] : [lo, hi];
  const x = scaleLinear(dom, [LEFT, w - 8]), make = bin<(typeof R)[number], number>().domain(dom).thresholds(16).value(lw);
  const all = make(R), part = make(kept), y = scaleLinear([0, max(all, (b) => b.length) || 1], [h - 26, 8]);
  const mine = (b: { x0?: number }) => filters.sel?.src === "len" && filters.sel.key === b.x0;
  const by = [...R].sort((p, q) => p.w - q.w), med = median(R, (r) => r.w) ?? 0, short = by[0], long = by[by.length - 1];
  const ticks = x.ticks(Math.max(3, Math.floor(w / 90)));
  const col = (b: { x0?: number; x1?: number }) => ({ x: x(b.x0!) + 1, width: Math.max(1, x(b.x1!) - x(b.x0!) - 2) });
  return (
    <div ref={ref} className="min-w-0">
      {w > 0 && (
        <Svg width={w} height={h} onPointerLeave={tip.hide}>
          <g>{all.map((b, i) => <rect key={i} {...col(b)} y={y(b.length)} height={y(0) - y(b.length)} style={{ fill: "var(--line-strong)", opacity: 0.7 }} />)}</g>
          <g pointerEvents="none">{part.map((b, i) => <rect key={i} {...col(b)} y={y(b.length)} height={y(0) - y(b.length)} style={{ fill: "var(--ink)", opacity: mine(all[i]) ? 1 : 0.75 }} />)}</g>
          <g>
            {all.map((b, i) => (
              <rect key={i} data-mark="" data-point={i} x={x(b.x0!)} width={Math.max(1, x(b.x1!) - x(b.x0!))} y={0} height={h - AXIS} className="cursor-pointer" style={{ fill: "transparent" }}
                onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [plural(b.length, "document"), `${words(b.x0!)} to ${words(b.x1!)} words · click to select`]); }}
                onClick={() => setSel(mine(b) || !b.length ? null : { label: `${plural(b.length, "document")} of ${words(b.x0!)} to ${words(b.x1!)} words`, ids: b.map((r) => r.i), src: "len", key: b.x0 })} />
            ))}
          </g>
          <g transform={`translate(0,${h - AXIS})`}>
            <line x1={LEFT} x2={w} stroke="var(--line-strong)" />
            {ticks.map((t) => <text key={t} x={x(t)} y={16} textAnchor={x(t) < LEFT + 14 ? "start" : x(t) > w - 20 ? "end" : "middle"}>{format(".2~s")(10 ** t)}</text>)}
          </g>
          <g>{y.ticks(3).filter(Number.isInteger).map((t) => <text key={t} x={LEFT - 6} y={y(t)} textAnchor="end" dominantBaseline="central">{t}</text>)}</g>
        </Svg>
      )}
      <p data-extremes="" className="small mt-2 flex min-w-0 flex-wrap gap-x-3">
        <span className="flex min-w-0 max-w-full whitespace-nowrap"><span>Shortest:&nbsp;</span><span className="min-w-0 truncate" title={short.title}>{short.title}</span><span>&nbsp;({short.w.toLocaleString("en-US")} words)</span></span>
        <span className="whitespace-nowrap">median {Math.round(med).toLocaleString("en-US")} words</span>
        <span className="flex min-w-0 max-w-full whitespace-nowrap"><span>longest:&nbsp;</span><span className="min-w-0 truncate" title={long.title}>{long.title}</span><span>&nbsp;({long.w.toLocaleString("en-US")} words)</span></span>
      </p>
    </div>
  );
}
