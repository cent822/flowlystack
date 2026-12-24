// Shape 1 (Documents mode): when you added them (today's chart, ../frontend/js/gallery/charts/added.js). Stacked columns, one colour for each topic group; one column a day when the
// whole history fits in about two months, else one a month, and at least eight columns wide so a lone column is not a wall (a bulk import is one tall column, which is the truth).
// "Added" is the day the file was imported, not when it was written. Drag across time to pick a range (the shared time filter, import time); click a colour to focus a group.
import { max, scaleLinear, scaleTime, stack, timeDay, timeMonth } from "d3";
import { useMemo } from "react";
import { Chosen, Svg, groupColour, useBrush, useTip, useWidth } from "../chart-parts";
import { clearFilter, setCluster, setRange } from "../store";
import { day, month } from "../text";
import { useDocView as useView } from "../view";

const HEIGHT = 230, AXIS = 22, LEFT = 34, DAY_SPAN = 62 * 864e5;

export function Added() {
  const { snap } = useView();
  return snap.rows.length && snap.clusters.length ? <Columns /> : <p className="hint py-6 text-center">Documents are grouped once there are enough of them.</p>;
}

function Columns() {
  const { snap, filters, pass } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), K = snap.clusters.length, h = HEIGHT;
  const axis = useMemo(() => {
    const t = snap.rows.map((r) => r.t), t0 = Math.min(...t), t1 = Math.max(...t), unit = t1 - t0 <= DAY_SPAN ? timeDay : timeMonth;
    const first = unit.floor(new Date(t0)), end = unit.offset(unit.floor(new Date(t1)), 1), pad = Math.max(0, Math.ceil((8 - unit.count(first, end)) / 2));
    const a = unit.offset(first, -pad), b = unit.offset(end, pad);
    return { unit, byDay: unit === timeDay, a, b, steps: unit.range(a, b) };
  }, [snap]);
  const { unit, byDay, a, b, steps } = axis;
  const columns = useMemo(() => {
    const counts = new Map<number, number[]>();
    for (const r of snap.rows) if (pass(r, "t")) { const k = +unit.floor(new Date(r.t)), c = counts.get(k) ?? Array(K).fill(0); c[r.c] = (c[r.c] ?? 0) + 1; counts.set(k, c); }
    const rows = steps.map((d) => ({ d, ...Object.fromEntries(Array.from({ length: K }, (_, k) => [k, counts.get(+d)?.[k] ?? 0])) }));
    return { rows, stacked: stack<(typeof rows)[number], number>().keys(Array.from({ length: K }, (_, k) => k))(rows) };
  }, [snap, pass, unit, steps, K]);
  const x = scaleTime([a, b], [LEFT, w - 8]), top = max(columns.stacked, (s) => max(s, (d) => d[1])) || 1, y = scaleLinear([0, top], [h - 26, 8]);
  const bw = Math.max(1, x(unit.offset(steps[0], 1)) - x(steps[0]) - 2), range = filters.range, px = (t: number) => Math.max(LEFT, Math.min(w, x(new Date(t))));
  const brush = useBrush({
    left: LEFT, right: w, top: 0, bottom: h - AXIS, hasRange: !!range, hide: tip.hide, clear: () => clearFilter("range"),
    done: (p, q) => setRange(+x.invert(p), +x.invert(q)),
  });
  const shown = brush.drag ?? (range && px(range[1]) > px(range[0]) ? [px(range[0]), px(range[1])] : null);
  const ticks = x.ticks(Math.max(3, w / 90)), format = x.tickFormat(), yTicks = y.ticks(3).filter(Number.isInteger);
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} {...brush.props} onPointerLeave={tip.hide}>
          {columns.stacked.map((s) => (
            <g key={s.key} style={{ fill: groupColour(s.key), opacity: filters.cluster == null || filters.cluster === s.key ? 0.88 : 0.22 }}>
              {s.map((d, i) => d[1] > d[0] && (
                <rect key={i} data-mark="" data-point={`${s.key}-${i}`} x={x(columns.rows[i].d) + 1} width={bw} y={y(d[1])} height={y(d[0]) - y(d[1])} className="cursor-pointer"
                  onPointerMove={(e) => { if (e.pointerType === "mouse" && !brush.dragging()) tip.show(e, [snap.clusters[s.key].label, `${d[1] - d[0]} on ${byDay ? day(columns.rows[i].d) : month(columns.rows[i].d)} · click to focus`]); }}
                  onClick={() => setCluster(filters.cluster === s.key ? null : s.key)} />
              ))}
            </g>
          ))}
          <g transform={`translate(0,${h - AXIS})`}>
            <line x1={LEFT} x2={w} stroke="var(--line-strong)" />
            {ticks.map((t) => <text key={+t} x={x(t)} y={16} textAnchor={x(t) < LEFT + 24 ? "start" : x(t) > w - 30 ? "end" : "middle"}>{format(t)}</text>)}
          </g>
          <g>{yTicks.map((t) => <text key={t} x={LEFT - 6} y={y(t)} textAnchor="end" dominantBaseline="central">{t}</text>)}</g>
          {shown && <Chosen x0={shown[0]} x1={shown[1]} top={0} bottom={h - AXIS} />}
        </Svg>
      )}
    </div>
  );
}
