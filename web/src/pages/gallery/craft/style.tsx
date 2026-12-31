// Craft 1: style of each prompt or document (today's chart, ../frontend/js/gallery/charts/pcp.js). Every line is one prompt across six measurements; the colour is the agent.
// Drag along an axis to keep the prompts in that range; several axes combine. The numbers on an axis are real values; the top of a count axis is the 99th percentile
// of all prompts ("≥"), bigger ones are drawn at the top. The lines are React paths (Q2): their shape is made once for a snapshot and a width, a filter only changes opacity.
import { line, scalePoint } from "d3";
import { useMemo } from "react";
import { Chosen, Svg, useAxisBrush, useTip, useWidth } from "../chart-parts";
import { isDocs } from "../data";
import { setSel } from "../store";
import { plural } from "../text";
import { useView } from "../view";
import { colouring, featuresOf, scalesFor } from "./features";

const HEIGHT = 430, TOP = 66, HALF = 9;

export function Style() {
  const { snap, filters, pass, words } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip(), h = HEIGHT, bot = h - 34;
  const FEATURES = useMemo(() => featuresOf(snap), [snap]), sc = useMemo(() => scalesFor(snap), [snap]), col = useMemo(() => colouring(snap), [snap]);
  const xs = useMemo(() => scalePoint(FEATURES.map((f) => f.k), [46, w - 40]), [FEATURES, w]);
  // the shape of every line, once for this snapshot and width
  const shapes = useMemo(() => {
    const path = line();
    return snap.rows.map((r) => path(FEATURES.map((f) => [xs(f.k)!, bot - sc[f.k].at(r) * (bot - TOP)]))!);
  }, [snap, FEATURES, sc, xs, bot]);
  const rows = snap.rows.filter((r) => pass(r, "s")), chosen = useMemo(() => (filters.sel ? new Set(filters.sel.ids) : null), [filters.sel]);
  const mine = filters.sel?.src === "pcp" ? filters.sel.bars ?? {} : {};
  const fresh = (bars: Record<string, [number, number]>) => {
    const keys = Object.keys(bars);
    if (!keys.length) { if (filters.sel?.src === "pcp") setSel(null); return; }   // clearing the last brush clears the selection only if this chart made it
    const ids = snap.rows.filter((r) => pass(r, "s") && keys.every((k) => { const f = 1 - sc[k].at(r); return f >= bars[k][0] && f <= bars[k][1]; })).map((r) => r.i);   // ignores the free selection, so a brush can change under one
    setSel({ label: `${plural(ids.length, words.noun)} by style`, ids, src: "pcp", bars });
  };
  const brush = useAxisBrush({
    axes: FEATURES.map((f) => ({ k: f.k, x: xs(f.k)! })), top: TOP, bottom: bot, half: HALF + 3, hide: tip.hide, has: (k) => k in mine,
    done: (k, from, to) => fresh({ ...mine, [k]: [from, to] }),
    clear: (k) => { const { [k]: _, ...rest } = mine; fresh(rest); },
  });
  // a few documents need darker lines than a thousand prompts: 0.8 down to 0.3 as they get more (S7: today's numbers); prompts keep 0.13
  const docs = isDocs(snap), base = docs ? Math.min(0.8, Math.max(0.3, 40 / Math.max(1, rows.length))) : 0.13, tight = (w - 86) / (FEATURES.length - 1) < 70;   // axis names that would touch are tilted
  const step = Math.min(96, (w - 16) / Math.max(1, col.legend.length));
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} {...brush.props}>
          <g fill="none" strokeWidth={docs ? 1.4 : 1} pointerEvents="none">
            {rows.map((r) => <path key={r.i} data-line={r.i} d={shapes[r.i]} style={{ stroke: col.colour(r), opacity: !chosen || chosen.has(r.i) ? base : base * 0.115 }} />)}
          </g>
          {FEATURES.map((f) => {
            const x = xs(f.k)!, bar = brush.drag?.k === f.k ? ([brush.drag.from, brush.drag.to] as const) : mine[f.k];
            return (
              <g key={f.k} data-axis={f.k} transform={`translate(${x},0)`}>
                <line y1={TOP} y2={bot} style={{ stroke: "var(--line-strong)" }} />
                <text transform={tight ? `translate(0,${TOP - 10}) rotate(-35)` : `translate(0,${TOP - 22})`} textAnchor={tight ? "start" : "middle"} style={{ fontWeight: 600 }}>{f.name}</text>
                {sc[f.k].ticks.map((t) => <text key={t.t} x={-6} y={bot - t.t * (bot - TOP) + 4} textAnchor="end">{t.label}</text>)}
                <rect x={-HALF - 3} y={TOP} width={2 * HALF + 6} height={bot - TOP} fill="transparent" style={{ touchAction: "none", cursor: "ns-resize" }} />
                {bar && <g transform={`translate(${-x},0)`}><Chosen x0={x - HALF} x1={x + HALF} top={TOP + bar[0] * (bot - TOP)} bottom={TOP + bar[1] * (bot - TOP)} /></g>}
              </g>
            );
          })}
          <g transform={`translate(8,${h - 8})`}>
            {col.legend.map((a, i) => (
              <g key={a.t} transform={`translate(${i * step},0)`}>
                <circle cx={4} r={4} style={{ fill: a.c }} />
                <text x={12} y={4}>{a.t.length > 11 ? a.t.slice(0, 10) + "…" : a.t}</text>
              </g>
            ))}
          </g>
        </Svg>
      )}
    </div>
  );
}
