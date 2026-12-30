// Pulse 1: one square a day, weeks as columns, Monday first (today's chart, ../frontend/js/gallery/charts/calendar.js). The steps are the Dashboard's
// calendar: one colour in five steps. Drag across the weeks to pick a time range; a click on empty space clears it.
import { timeDay, timeDays, timeFormat, timeMonday, timeMonth, timeMonths } from "d3";
import { useMemo } from "react";
import { Chosen, Svg, useBrush, useTip, useWidth } from "../chart-parts";
import { clearFilter, setRange } from "../store";
import { plural } from "../text";
import { usePromptView as useView } from "../view";

/** Empty is the plain surface; the others mix it with teal (as pages/dashboard/cell-map.tsx). */
const step = (share: number) => (share ? `color-mix(in srgb, var(--chart-1) ${share}%, var(--plain))` : "var(--plain)");
const SHARE = [0, 30, 52, 76, 100];
const HEIGHT = 150, LEFT = 30, TOP = 20;
const key = timeFormat("%Y-%m-%d"), long = timeFormat("%b %-d, %Y");

export function Calendar() {
  const { snap, filters, pass } = useView(), [ref, w] = useWidth<HTMLDivElement>(), tip = useTip();
  const days = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of snap.rows) if (pass(r, "t")) counts.set(r.d, (counts.get(r.d) ?? 0) + 1);
    return counts;
  }, [snap, pass]);
  const all = snap.rows.map((r) => r.t), first = new Date(Math.min(...all)), last = new Date(Math.max(...all));
  const wk = timeMonday, d1 = timeDay.offset(timeDay.floor(last), 1);
  const fit = Math.max(8, Math.floor((w - LEFT - 6) / 7));   // squares stay at least 7px: a narrow card shows the latest weeks only
  const w0 = wk.count(wk.floor(timeDay.floor(first)), d1) + 1 > fit ? wk.offset(wk.floor(last), -(fit - 1)) : wk.floor(timeDay.floor(first));
  const weeks = wk.count(w0, d1) + 1, cs = Math.min(18, (w - LEFT - 6) / weeks);
  const most = Math.max(1, ...days.values()), range = filters.range;
  const week = (x: number) => Math.max(0, Math.min(weeks - 1, Math.floor((x - LEFT) / cs)));
  const brush = useBrush({
    left: LEFT, right: LEFT + weeks * cs, top: TOP - 3, bottom: TOP + 7 * cs + 3, hasRange: !!range, hide: tip.hide, clear: () => clearFilter("range"),
    snap: (a, b) => [LEFT + week(a) * cs, LEFT + (week(b) + 1) * cs],
    done: (a, b) => setRange(+wk.offset(w0, week(a)), +wk.offset(w0, week(b) + 1) - 1),
  });
  // month names; one that would touch the one before it is left out
  let before = -99;
  const months = timeMonths(timeMonth.ceil(w0), d1).map((d) => ({ d, x: LEFT + wk.count(w0, d) * cs })).filter(({ x }) => { if (x - before < 30) return false; before = x; return true; });
  const x0 = range ? Math.max(LEFT, LEFT + wk.count(w0, new Date(range[0])) * cs) : 0, x1 = range ? Math.min(LEFT + weeks * cs, LEFT + (wk.count(w0, new Date(range[1])) + 1) * cs) : 0;
  const shown = brush.drag ?? (range && x1 > x0 ? [x0, x1] : null);
  return (
    <div ref={ref}>
      {w > 0 && (
        <Svg width={w} height={HEIGHT} {...brush.props} onPointerLeave={tip.hide}>
          {timeDays(w0, d1).map((d) => {
            const n = days.get(key(d)) ?? 0, level = n ? Math.min(4, 1 + Math.floor((n / most) * 3.999)) : 0, out = range && (+d < range[0] || +d > range[1]);
            const show = (e: React.PointerEvent | React.MouseEvent) => { if (!brush.dragging()) tip.show(e, [long(d), plural(n, "prompt")]); };
            return <rect key={+d} data-mark="" data-day={key(d)} data-n={n} x={LEFT + wk.count(w0, d) * cs} y={TOP + ((d.getDay() + 6) % 7) * cs} width={cs - 1.5} height={cs - 1.5} rx={2}
              style={{ fill: step(SHARE[level]), opacity: out ? 0.3 : 1 }} onPointerMove={(e) => { if (e.pointerType === "mouse") show(e); }} onClick={show} />;
          })}
          {months.map(({ d, x }) => <text key={+d} x={x} y={12} fontWeight={d.getMonth() === 0 ? 600 : 400}>{d.getMonth() === 0 ? d.getFullYear() : timeFormat("%b")(d)}</text>)}
          {["Mon", "Wed", "Fri"].map((t, i) => <text key={t} x={0} y={TOP + i * 2 * cs + cs * 0.75}>{t}</text>)}
          {shown && <Chosen x0={shown[0]} x1={shown[1]} top={TOP - 3} bottom={TOP + 7 * cs + 3} />}
        </Svg>
      )}
    </div>
  );
}
