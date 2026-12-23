// Craft 2: how the measurements relate (today's chart, ../frontend/js/gallery/charts/corr.js). Off the diagonal each cell is a scatter of two measurements (the column across,
// the row up) for the prompts that pass the filters, at most 500 of them, evenly spread (every n-th, so the picture does not change between redraws); on the diagonal a
// smooth curve shows how common each value is. A dense cloud along a line means the two go together.
import { area, bin, curveBasis, max, scaleLinear } from "d3";
import { useMemo } from "react";
import { Svg, useWidth } from "../chart-parts";
import { fit, useFontReady } from "../measure";
import { useView } from "../view";
import { isDocs } from "../data";
import { colouring, featuresOf, matrixKeys, scalesFor } from "./features";

const PAD = 10, CAP = 500;

export function Matrix() {
  const { snap, kept } = useView(), [ref, w] = useWidth<HTMLDivElement>();
  useFontReady();   // the names on the diagonal are cut to the width of Figtree
  const PICK = useMemo(() => matrixKeys(snap).map((k) => featuresOf(snap).find((f) => f.k === k)!), [snap]), docs = isDocs(snap);
  const sc = useMemo(() => scalesFor(snap), [snap]), col = useMemo(() => colouring(snap), [snap]);
  const h = Math.min(430, Math.max(160, w)), n = PICK.length, s = Math.min((w - 20) / n, (h - 20) / n);   // square cells: a narrow card gets a shorter drawing
  const sample = useMemo(() => { const step = Math.max(1, Math.ceil(kept.length / CAP)); return kept.filter((_, i) => i % step === 0); }, [kept]);
  const bins = useMemo(() => PICK.map((f) => bin<(typeof kept)[number], number>().domain([0, 1]).thresholds(18).value((r) => sc[f.k].at(r))(kept)), [PICK, kept, sc]);
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={h}>
          {PICK.map((fa, i) => PICK.map((fb, j) => {
            const inner = s - 2 * PAD - 4;
            return (
              <g key={`${fa.k}${fb.k}`} data-cell={`${fa.k}-${fb.k}`} transform={`translate(${10 + j * s},${10 + i * s})`}>
                <rect width={s - 4} height={s - 4} rx={4} fill="none" style={{ stroke: "var(--line)" }} />
                {i === j ? (() => {
                  const b = bins[i], top = max(b, (d) => d.length) || 1, xx = scaleLinear([0, 1], [PAD, s - PAD - 4]);
                  const d = area<(typeof b)[number]>().x((q) => xx(((q.x0 ?? 0) + (q.x1 ?? 0)) / 2)).y0(s - PAD - 4).y1((q) => s - PAD - 4 - (q.length / top) * (s - 40)).curve(curveBasis)(b);
                  return (
                    <>
                      <path d={d ?? ""} strokeWidth={1.6} style={{ fill: "var(--ink)", fillOpacity: 0.1, stroke: "var(--ink)" }} />
                      <text x={8} y={16} style={{ fontWeight: 600 }}>{fit(fa.name, s - 20, 12, 600)}</text>
                    </>
                  );
                })() : sample.map((r) => <circle key={r.i} cx={PAD + sc[fb.k].at(r) * inner} cy={s - PAD - 4 - sc[fa.k].at(r) * inner} r={docs ? 2.6 : 1.7} style={{ fill: col.colour(r), opacity: docs ? 0.9 : 0.45 }} />)}
              </g>
            );
          }))}
        </Svg>
      )}
    </div>
  );
}
