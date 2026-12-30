// Pulse 3: one density ridge for each agent over the 24 hours of a day, each scaled to its own peak (today's chart,
// ../frontend/js/gallery/charts/ridge.js). Click a ridge to filter by that agent.
import { area, curveBasis, max, range, scaleLinear, sum } from "d3";
import { useMemo } from "react";
import { Svg, agentColour, useTip, useWidth } from "../chart-parts";
import { toggleAgent } from "../store";
import { plural } from "../text";
import { usePromptView as useView } from "../view";

const HEIGHT = 230, LEFT = 70, BANDWIDTH = 1.1;   // hours; a circular Gaussian kernel
const GRID = range(0, 24.01, 0.5);

export function Ridge() {
  const { snap, filters, pass } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip();
  const h = HEIGHT, ridges = useMemo(() => snap.agents.map((a) => {
    const rows = snap.rows.filter((r) => r.a === a && pass(r, "a"));
    const dens = GRID.map((g) => sum(rows, (r) => { let d = Math.abs(r.h - g); d = Math.min(d, 24 - d); return Math.exp(-(d * d) / (2 * BANDWIDTH * BANDWIDTH)); }));
    const top = max(dens) || 1;
    return { a, n: rows.length, dens, top, peak: Math.round(GRID[dens.indexOf(top)]) };
  }), [snap, pass]);
  const hh = (h - 34) * 0.38, top = hh + 8, n = snap.agents.length;   // the first peak stays inside the drawing, under the caption
  const base = (i: number) => (n > 1 ? top + (i * (h - 26 - top)) / (n - 1) : h - 26);
  const x = scaleLinear([0, 24], [LEFT, w - 10]);
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} onPointerLeave={tip.hide}>
          <g transform={`translate(0,${h - 22})`}>
            <line x1={LEFT} x2={w - 10} stroke="var(--line-strong)" />
            {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((t) => <text key={t} x={x(t)} y={16} textAnchor={t === 24 ? "end" : "middle"}>{t}h</text>)}
          </g>
          {ridges.map((r, i) => {
            const on = !filters.agents.length || filters.agents.includes(r.a), y0 = base(i);
            const shape = area<number>().x((_, j) => x(GRID[j])).y0(y0).y1((d) => y0 - (d / r.top) * hh).curve(curveBasis);
            return (
              <g key={r.a}>
                <path data-mark="" data-agent={r.a} d={shape(r.dens)!} className="cursor-pointer" strokeWidth={1.4}
                  style={{ fill: agentColour(r.a), fillOpacity: on ? 0.55 : 0.12, stroke: agentColour(r.a), strokeOpacity: on ? 1 : 0.3 }}
                  onPointerMove={(e) => { if (e.pointerType === "mouse") tip.show(e, [r.a, `${plural(r.n, "prompt")} · peak around ${r.peak}:00`]); }} onClick={() => toggleAgent(r.a)} />
                <text x={0} y={y0 - 4} opacity={on ? 1 : 0.4}>{r.a}</text>
                <text x={0} y={y0 + 10} opacity={on ? 1 : 0.4}>{r.n}</text>
              </g>
            );
          })}
        </Svg>
      )}
    </div>
  );
}
