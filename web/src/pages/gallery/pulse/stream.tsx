// Pulse 2: a band for each topic group, thicker is more prompts that month (today's chart, ../frontend/js/gallery/charts/stream.js).
// Drag across time to pick a range; click a band to focus its group.
import { area, curveBasis, max, min, range as d3range, scaleLinear, scaleTime, stack, stackOffsetWiggle, stackOrderInsideOut, timeFormat, timeMonth, timeMonths } from "d3";
import { useMemo } from "react";
import { Chosen, Svg, groupColour, useBrush, useTip, useWidth } from "../chart-parts";
import { clearFilter, setCluster, setRange } from "../store";
import { plural } from "../text";
import { usePromptView as useView } from "../view";

const HEIGHT = 230, AXIS = 22;
const month = timeFormat("%Y-%m");

export function Stream() {
  return useView().snap.clusters.length ? <Bands /> : <p className="hint py-6 text-center">No topic groups could be made from these prompts.</p>;
}

function Bands() {
  const { snap, filters, pass } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip();
  const K = snap.clusters.length, h = HEIGHT;
  const months = useMemo(() => {
    const t = snap.rows.map((r) => r.t), from = timeMonth.floor(new Date(Math.min(...t))), to = timeMonth.floor(new Date(Math.max(...t)));
    const all = timeMonths(from, timeMonth.offset(to, 1));
    return all.length > 1 ? all : [from, timeMonth.offset(from, 1)];   // one month alone has no width to draw
  }, [snap]);
  const bands = useMemo(() => {
    const counts = new Map<string, number[]>();
    for (const r of snap.rows) if (pass(r, "t")) { const c = counts.get(r.m) ?? Array(K).fill(0); c[r.c] = (c[r.c] ?? 0) + 1; counts.set(r.m, c); }
    const rows = months.map((d) => ({ d, ...Object.fromEntries(d3range(K).map((k) => [k, counts.get(month(d))?.[k] ?? 0])) }));
    return { rows, stacked: stack<(typeof rows)[number], number>().keys(d3range(K)).offset(stackOffsetWiggle).order(stackOrderInsideOut)(rows) };
  }, [snap, pass, months, K]);
  const x = scaleTime([months[0], months.at(-1)!], [8, w - 8]);
  const y = scaleLinear([min(bands.stacked, (s) => min(s, (d) => d[0]))!, max(bands.stacked, (s) => max(s, (d) => d[1]))!], [h - 26, 8]);
  const shape = area<[number, number]>().x((_, i) => x(bands.rows[i].d)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(curveBasis);
  const range = filters.range, px = (t: number) => Math.max(0, Math.min(w, x(new Date(t))));
  const brush = useBrush({
    left: 0, right: w, top: 0, bottom: h - AXIS, hasRange: !!range, hide: tip.hide, clear: () => clearFilter("range"),
    done: (a, b) => setRange(+x.invert(a), +x.invert(b)),
  });
  const shown = brush.drag ?? (range && px(range[1]) > px(range[0]) ? [px(range[0]), px(range[1])] : null);
  const ticks = x.ticks(Math.max(3, w / 90)), format = x.tickFormat();
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} {...brush.props} onPointerLeave={tip.hide}>
          {bands.stacked.map((s) => (
            <path key={s.key} data-mark="" data-group={s.key} d={shape(s as unknown as [number, number][])!} className="cursor-pointer"
              style={{ fill: groupColour(s.key), opacity: filters.cluster == null || filters.cluster === s.key ? 0.88 : 0.22 }}
              onPointerMove={(e) => { if (e.pointerType === "mouse" && !brush.dragging()) tip.show(e, [snap.clusters[s.key].label, `${plural(snap.clusters[s.key].n, "prompt")} · click to focus`]); }}
              onClick={() => setCluster(filters.cluster === s.key ? null : s.key)} />
          ))}
          <g transform={`translate(0,${h - AXIS})`}>
            <line x1={0} x2={w} stroke="var(--line-strong)" />
            {ticks.map((t) => <text key={+t} x={x(t)} y={16} textAnchor={x(t) < 30 ? "start" : x(t) > w - 30 ? "end" : "middle"}>{format(t)}</text>)}
          </g>
          {shown && <Chosen x0={shown[0]} x1={shown[1]} top={0} bottom={h - AXIS} />}
        </Svg>
      )}
    </div>
  );
}
