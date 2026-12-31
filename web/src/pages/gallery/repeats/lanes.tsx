// Repeats 1: the same idea, written again (today's chart, ../frontend/js/gallery/charts/repeats.js). One lane for each group of near-identical prompts (the 14 biggest at most):
// a prompt is a dot on the time axis, an arc joins two in a row, so a long arc means you came back to it months later. Click an arc or a dot to choose the group.
import { scaleTime } from "d3";
import { Svg, groupColour, useTip, useWidth } from "../chart-parts";
import { useView } from "../view";
import { chosenGroup, toggleGroup } from "./group";

const LANE = 30, LEFT = 54, AXIS = 34, DAY = 864e5;

export function Lanes() {
  const { snap, filters, words } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip();
  const G = snap.repeats, h = G.length * LANE + AXIS, chosen = chosenGroup(filters);
  const first = snap.rows[0]?.t ?? 0, last = snap.rows.at(-1)?.t ?? 0;
  // everything inside one week (a bulk import): the axis gets room at both ends, so that its ticks are days and not milliseconds
  const x = scaleTime().domain(last - first < 7 * DAY ? [first - 3.5 * DAY, last + 3.5 * DAY] : [first, last]).range([LEFT, w - 14]);
  const count = Math.max(3, Math.floor(w / 100)), on = (gi: number) => chosen == null || chosen === gi;
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h} onPointerLeave={tip.hide}>
          <g transform={`translate(0,${h - 24})`}>
            <line x1={LEFT} x2={w - 14} style={{ stroke: "var(--line-strong)" }} />
            {x.ticks(count).map((d) => <text key={+d} x={x(d)} y={16} textAnchor="middle">{x.tickFormat(count)(d)}</text>)}
          </g>
          {G.map((g, gi) => {
            const base = 8 + (gi + 1) * LANE - 6, m = g.ids.map((i) => snap.rows[i]).sort((a, b) => a.t - b.t), colour = groupColour(g.cluster);
            const say = (e: React.PointerEvent) => { if (e.pointerType === "mouse") tip.show(e, [`${g.n}× the same idea`, g.sample]); };
            return (
              <g key={gi} data-lane={gi}>
                <line x1={LEFT} x2={w - 14} y1={base} y2={base} style={{ stroke: "var(--line-strong)", opacity: 0.7 }} />
                <text x={0} y={base + 4} style={{ fontWeight: 600, opacity: on(gi) ? 1 : 0.4 }}>{g.n}×</text>
                {m.slice(0, -1).map((p, i) => {
                  const x1 = x(p.t), x2 = x(m[i + 1].t), r = Math.abs(x2 - x1) / 2;
                  return (
                    <path key={p.i} data-mark="" data-arc={gi} fill="none" strokeWidth={2} className="cursor-pointer" style={{ stroke: colour, opacity: on(gi) ? 0.95 : 0.15 }}
                      d={`M${x1},${base}A${Math.max(r, 0.5)},${Math.min(Math.max(r, 5), LANE - 8)} 0 0 1 ${x2},${base}`}
                      onPointerMove={say} onClick={() => toggleGroup(snap, filters, gi, words)} />
                  );
                })}
                {m.map((p) => (
                  <circle key={p.i} data-mark="" data-point={gi} cx={x(p.t)} cy={base} r={3} className="cursor-pointer" style={{ fill: colour, opacity: on(gi) ? 1 : 0.3 }}
                    onPointerMove={say} onClick={() => toggleGroup(snap, filters, gi, words)} />
                ))}
              </g>
            );
          })}
        </Svg>
      )}
    </div>
  );
}
