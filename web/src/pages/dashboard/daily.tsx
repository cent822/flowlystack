// Tokens per day: one stacked bar per day, by model, over 14, 30 or 90 days, or the same days as a table. D3 draws into the element React
// gives it, at the element's real width, so text stays 12px. All three ranges are cut from the one 90-day answer.
import { max, scaleLinear, select, timeFormat } from "d3";
import { useLayoutEffect, useRef, useState } from "react";
import { compact, count, shortModel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Daily } from "./data";
import { modelColours, OTHER } from "./models";
import { usePoint } from "./point";

export type Day = { key: string; date: Date; per: Map<string, number>; total: number; sessions: number };

const two = (n: number) => String(n).padStart(2, "0");
/** A day of this computer, as the server writes it. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** The last `n` days up to today, oldest first, days without use included. */
export function daysOf(daily: Daily, n: number, now = new Date()): Day[] {
  const by = new Map<string, Map<string, number>>();
  for (const r of daily.rows) by.set(r.d, (by.get(r.d) ?? new Map()).set(r.model, r.t));
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1 - i), 12), key = dayKey(date);
    const per = by.get(key) ?? new Map<string, number>();
    return { key, date, per, total: [...per.values()].reduce((a, b) => a + b, 0), sessions: daily.sessions[key] ?? 0 };
  });
}

const long = timeFormat("%a, %b %-d"), short = timeFormat("%b %-d"), inTable = timeFormat("%a %b %-d");
export const dayLines = (day: Day, models: string[]) => [
  long(day.date),
  ...models.filter((m) => day.per.get(m)).map((m) => `${shortModel(m)}: ${compact(day.per.get(m)!)}`),
  `Total: ${compact(day.total)}`,
  ...(day.sessions ? [`New sessions: ${count(day.sessions)}`] : []),
];

export function DailyChart({ daily, range, table }: { daily: Daily; range: number; table: boolean }) {
  const days = daysOf(daily, range);
  if (!days.some((d) => d.total > 0)) return <p className="hint py-6 text-center">No activity in the last {range} days</p>;
  const models = modelColours(daily.rows);
  if (table) return <Table days={days} models={models.all} />;
  return (
    <>
      <ul data-legend="" aria-label="Models" className="flex flex-wrap gap-x-4 gap-y-1">
        {[...models.shown.map((m) => [shortModel(m), models.colour(m)]), ...(models.other.length ? [["Other", OTHER]] : [])].map(([name, colour]) => (
          <li key={name} className="small flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: colour }} aria-hidden="true" />{name}
          </li>
        ))}
      </ul>
      {/* another range: nothing of the marked day carries over */}
      <Bars key={range} days={days} daily={daily} />
    </>
  );
}

const H = 240, L = 46, R = 4, T = 10, B = 22;

function Bars({ days, daily }: { days: Day[]; daily: Daily }) {
  const box = useRef<HTMLDivElement>(null), art = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const models = modelColours(daily.rows);
  const step = Math.max(0, width - L - R) / days.length;
  const at = (i: number) => L + (i + 0.5) * step;
  const point = usePoint({
    count: days.length,
    first: days.length - 1,
    lines: (i) => dayLines(days[i], models.all),
    anchor: (i) => { const r = art.current!.getBoundingClientRect(); return { x: r.left + at(i), y: r.top + T + 20 }; },
    step: (key, i) => ({ ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: days.length - 1 })[key],
  });

  useLayoutEffect(() => {
    const el = box.current!;
    setWidth(el.clientWidth);
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const picture = days.map((d) => `${d.key}:${[...d.per].join()}`).join(";");
  useLayoutEffect(() => {
    const root = select(art.current!);
    root.selectAll("*").remove();
    if (!width) return;
    const y = scaleLinear([0, (max(days, (d) => d.total) || 1) * 1.08], [H - B, T]).nice(5);
    const svg = root.append("svg").attr("width", width).attr("height", H).attr("viewBox", `0 0 ${width} ${H}`).attr("aria-hidden", "true").style("display", "block");
    const label = (x: number, atY: number, text: string) => svg.append("text").attr("x", x).attr("y", atY).style("fill", "var(--soft)").text(text);
    svg.append("rect").attr("data-mark", "").attr("y", T).attr("height", H - B - T).attr("width", step).style("fill", "var(--hover)").style("display", "none");
    for (const v of y.ticks(5)) {
      svg.append("line").attr("data-grid", "").attr("x1", L).attr("x2", width - R).attr("y1", y(v)).attr("y2", y(v)).style("stroke", "var(--line)");
      label(L - 8, y(v) + 4, v ? compact(v) : "0").attr("text-anchor", "end");
    }
    // at most 24px wide; with many days in a narrow window the space between them shrinks first
    const bar = Math.min(24, Math.max(1, step - (step > 6 ? step * 0.3 : Math.min(1, step * 0.2))));
    days.forEach((d, i) => {
      const parts = [...models.shown.map((m) => ({ name: m, t: d.per.get(m) ?? 0, colour: models.colour(m) })),
        { name: "Other", t: models.other.reduce((a, m) => a + (d.per.get(m) ?? 0), 0), colour: OTHER }].filter((p) => p.t > 0);
      const x = at(i) - bar / 2;
      let sum = 0;
      parts.forEach((p, k) => {
        const bottom = y(sum) - (k ? 2 : 0), top = y((sum += p.t));
        const h = Math.max(1, bottom - top), up = bottom - h, r = k === parts.length - 1 ? Math.min(4, bar / 2, h) : 0;
        svg.append("path").attr("data-bar", d.key).attr("data-part", p.name).style("fill", p.colour)
          .attr("d", `M${x} ${bottom}V${up + r}Q${x} ${up} ${x + r} ${up}H${x + bar - r}Q${x + bar} ${up} ${x + bar} ${up + r}V${bottom}Z`);
      });
    });
    // a date under every day that has room for one, counted back from today
    const every = Math.max(Math.ceil(56 / step), days.length <= 14 ? 1 : days.length <= 30 ? 5 : 14);
    for (let i = days.length - 1; i >= 0; i -= every) {
      const end = at(i) + 22 > width;
      label(end ? width : at(i), H - 5, short(days[i].date)).attr("data-date", "").attr("text-anchor", end ? "end" : "middle");
    }
  }, [picture, width]);

  useLayoutEffect(() => {
    select(art.current).select("[data-mark]").style("display", point.mark === null ? "none" : "inline").attr("x", at(point.mark ?? 0) - step / 2);
  }, [point.mark, picture, width]);

  const move = (e: React.MouseEvent) => {
    const x = e.clientX - art.current!.getBoundingClientRect().left;
    if (x < L || step <= 0) return;
    point.show(Math.max(0, Math.min(days.length - 1, Math.floor((x - L) / step))), { x: e.clientX, y: e.clientY });
  };
  const total = days.reduce((a, d) => a + d.total, 0);
  return (
    <div ref={box} data-daily="" role="group" aria-label={`Tokens per day over the last ${days.length} days, ${compact(total)} in all. Arrow keys read each day.`} {...point.keys}
      className="min-h-[240px] min-w-0 rounded-sm text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 [&_svg]:text-[12px] [&_svg]:overflow-visible">
      <div ref={art} className="w-full overflow-hidden" onPointerMove={(e) => { if (e.pointerType === "mouse") move(e); }} onClick={move} onPointerLeave={point.leave} />
      <p className="sr-only" aria-live="polite">{point.said}</p>
    </div>
  );
}

/** The same days as numbers, newest first, days without use left out, every model in its own column. */
function Table({ days, models }: { days: Day[]; models: string[] }) {
  const edge = "first:ps-4 last:pe-4 px-3";
  return (
    <div role="region" aria-label="Tokens per day, table" tabIndex={0} className="-mx-4 max-h-96 overflow-auto focus-visible:outline-2 focus-visible:-outline-offset-2">
      <table className="w-full whitespace-nowrap text-sm">
        <thead>
          <tr className="h-9">
            {["Day", ...models.map(shortModel)].map((name, i) => (
              <th key={name} scope="col" className={cn(edge, "sticky top-0 border-b bg-(--card) font-medium text-(--soft) text-[13px]", i ? "text-end" : "text-start")}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody className="num font-[450]">
          {[...days].reverse().filter((d) => d.total > 0).map((d) => (
            <tr key={d.key} data-day={d.key} className="h-10 border-b last:border-b-0">
              <td className={edge}>{inTable(d.date)}</td>
              {models.map((m) => <td key={m} className={cn(edge, "text-end")}>{count(d.per.get(m) ?? 0)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
