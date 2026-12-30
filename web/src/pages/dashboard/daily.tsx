// Tokens per day: one smooth stacked area per model (its line on top), by day, over 14, 30 or 90 days, or the same days as a table. D3 draws into the element React
// gives it, at the element's real width, so text stays 12px. All three ranges are cut from the one 90-day answer.
import { area as d3area, curveMonotoneX, line as d3line, max, scaleLinear, select, type Series, stack, timeFormat } from "d3";
import { useId, useLayoutEffect, useRef, useState } from "react";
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

const H = 240, L = 46, R = 10, T = 10, B = 22;
type Layer = Series<Record<string, number>, string>;

function Bars({ days, daily }: { days: Day[]; daily: Daily }) {
  const box = useRef<HTMLDivElement>(null), art = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const gid = useId().replace(/\W/g, "");
  const scene = useRef<{ layers: Layer[]; colours: string[]; y: (v: number) => number } | null>(null);
  const models = modelColours(daily.rows);
  // the first and the last day sit on the plot's edges
  const step = Math.max(0, width - L - R) / (days.length - 1);
  const at = (i: number) => L + i * step;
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
    scene.current = null;
    if (!width) return;
    // one layer per colour in the legend; a model with no use in these days has no layer
    const parts = [...models.shown.map((m) => ({ name: m, colour: models.colour(m), of: (d: Day) => d.per.get(m) ?? 0 })),
      { name: "Other", colour: OTHER, of: (d: Day) => models.other.reduce((a, m) => a + (d.per.get(m) ?? 0), 0) }].filter((p) => days.some((d) => p.of(d) > 0));
    const layers = stack<Record<string, number>>().keys(parts.map((p) => p.name))(days.map((d) => Object.fromEntries(parts.map((p) => [p.name, p.of(d)]))));
    const y = scaleLinear([0, (max(days, (d) => d.total) || 1) * 1.08], [H - B, T]).nice(5);
    scene.current = { layers, colours: parts.map((p) => p.colour), y };
    const svg = root.append("svg").attr("width", width).attr("height", H).attr("viewBox", `0 0 ${width} ${H}`).attr("aria-hidden", "true").style("display", "block");
    const label = (x: number, atY: number, text: string) => svg.append("text").attr("x", x).attr("y", atY).style("fill", "var(--soft)").text(text);
    for (const v of y.ticks(5)) {
      svg.append("line").attr("data-grid", "").attr("x1", L).attr("x2", width - R).attr("y1", y(v)).attr("y2", y(v)).style("stroke", "var(--line)");
      label(L - 8, y(v) + 4, v ? compact(v) : "0").attr("text-anchor", "end");
    }
    const defs = svg.append("defs"), shape = { x: (_: unknown, i: number) => at(i), y0: (p: [number, number]) => y(p[0]), y1: (p: [number, number]) => y(p[1]) };
    const fill = d3area<[number, number]>().x(shape.x).y0(shape.y0).y1(shape.y1).curve(curveMonotoneX);
    const edge = d3line<[number, number]>().x(shape.x).y(shape.y1).curve(curveMonotoneX);
    layers.forEach((layer, k) => {
      const colour = parts[k].colour, id = `${gid}-${k}`;
      // strong under the line, gone at the layer's foot
      const grad = defs.append("linearGradient").attr("id", id).attr("x1", 0).attr("x2", 0).attr("y1", 0).attr("y2", 1);
      for (const [offset, opacity] of [[0, 0.5], [1, 0.03]]) grad.append("stop").attr("offset", offset).style("stop-color", colour).attr("stop-opacity", opacity);
      const pairs = layer.map((p) => [p[0], p[1]] as [number, number]);
      svg.append("path").attr("data-area", parts[k].name).attr("d", fill(pairs)).style("fill", `url(#${id})`);
      svg.append("path").attr("data-line", parts[k].name).attr("data-days", days.filter((d) => parts[k].of(d) > 0).map((d) => d.key).join(" "))
        .attr("d", edge(pairs)).attr("fill", "none").attr("stroke-width", 2).attr("stroke-linejoin", "round").style("stroke", colour);
      // the newest day with use of this model
      const last = days.findLastIndex((d) => parts[k].of(d) > 0);
      svg.append("circle").attr("data-live", parts[k].name).attr("cx", at(last)).attr("cy", y(layer[last][1])).attr("r", 4).style("fill", colour).style("stroke", "var(--card)").attr("stroke-width", 2);
    });
    // solid crosshair of the marked day; its dots are drawn when a day is marked
    svg.append("line").attr("data-mark", "").attr("y1", T).attr("y2", H - B).attr("stroke-width", 1).style("stroke", "var(--line-strong)").style("display", "none");
    svg.append("g").attr("data-dots", "").attr("pointer-events", "none");
    // a date under every day that has room for one, counted back from today
    const every = Math.max(Math.ceil(56 / step), days.length <= 14 ? 1 : days.length <= 30 ? 5 : 14);
    for (let i = days.length - 1; i >= 0; i -= every) {
      const end = at(i) + 22 > width;
      label(end ? width : at(i), H - 5, short(days[i].date)).attr("data-date", "").attr("text-anchor", end ? "end" : "middle");
    }
  }, [picture, width]);

  useLayoutEffect(() => {
    const svg = select(art.current).select("svg"), i = point.mark, s = scene.current;
    svg.select("[data-mark]").style("display", i === null ? "none" : "inline").attr("x1", at(i ?? 0)).attr("x2", at(i ?? 0));
    const dots = svg.select("[data-dots]");
    dots.selectAll("*").remove();
    if (i === null || !s) return;
    s.layers.forEach((layer, k) => {
      if (layer[i][1] > layer[i][0]) dots.append("circle").attr("cx", at(i)).attr("cy", s.y(layer[i][1])).attr("r", 4.5).style("fill", "var(--card)").style("stroke", s.colours[k]).attr("stroke-width", 2);
    });
  }, [point.mark, picture, width]);

  const move = (e: React.MouseEvent) => {
    const x = e.clientX - art.current!.getBoundingClientRect().left;
    if (x < L - 8 || step <= 0) return;
    point.show(Math.max(0, Math.min(days.length - 1, Math.round((x - L) / step))), { x: e.clientX, y: e.clientY });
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
