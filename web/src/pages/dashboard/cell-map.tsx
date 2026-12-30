// The Activity calendar and When you work: a grid of cells in five steps of teal. Words and steps are today's
// (../frontend/js/charts/calendar.js and hourmap.js). Each is one Tab stop; a cell is read with the keys, the mouse or a tap.
import { timeFormat } from "d3";
import { useLayoutEffect, useRef, useState } from "react";
import { compact, count } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dayKey } from "./daily";
import type { Heatmap } from "./data";
import { usePoint } from "./point";

/** Empty is the plain surface; the others mix it with teal. */
const step = (share: number) => (share ? `color-mix(in srgb, var(--chart-1) ${share}%, var(--plain))` : "var(--plain)");
const CALENDAR = [0, 30, 52, 76, 100], HOURS = [0, 24, 43, 62, 81, 100];
const WEEKS = 26;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const long = timeFormat("%a, %b %-d"), month = timeFormat("%b");
const none = () => <p className="hint py-6 text-center">No activity yet</p>;

type Cell = { key: string; colour: string; level: number; row: number; col: number; lines: string[] };

/** The grid, its row labels on the left and column labels above or below. `keys`: how far each arrow key goes. */
function CellGrid({ name, cells, cols, first, keys, rowLabels, colLabels, under, tall }: {
  name: string; cells: Cell[]; cols: number; first: number; keys: Record<string, number>;
  rowLabels: string[]; colLabels: (width: number) => { col: number; text: string }[]; under?: boolean; tall?: boolean;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = grid.current!;
    const read = () => setWidth(el.querySelector("[data-cell]")?.getBoundingClientRect().width ?? 0);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const point = usePoint({
    count: cells.length,
    first,
    lines: (i) => cells[i].lines,
    anchor: (i) => { const r = grid.current!.querySelector(`[data-i="${i}"]`)!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
    step: (key, i) => {
      const by = keys[key];
      return by === undefined ? undefined : i + by >= 0 && i + by < cells.length ? i + by : i;
    },
  });
  const move = (e: React.MouseEvent) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
    if (cell) point.show(Number(cell.dataset.i), { x: e.clientX, y: e.clientY });
  };
  const labels = (row: number) => colLabels(width).map((l) => (
    <span key={l.col} data-col-label="" aria-hidden="true" className="small w-0 whitespace-nowrap leading-4" style={{ gridColumn: l.col + 2, gridRow: row }}>{l.text}</span>
  ));
  const top = under ? 1 : 2;
  return (
    <div role="group" aria-label={name} {...point.keys} className="min-w-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2">
      <div ref={grid} className="grid gap-x-0.5 gap-y-0.5 overflow-hidden" style={{ gridTemplateColumns: `2.25rem repeat(${cols}, minmax(0, 1fr))` }}
        onPointerMove={(e) => { if (e.pointerType === "mouse") move(e); }} onClick={move} onPointerLeave={point.leave}>
        {!under && labels(1)}
        {rowLabels.map((text, row) => text && <span key={row} aria-hidden="true" className="small flex h-0 items-center self-center leading-none" style={{ gridColumn: 1, gridRow: row + top }}>{text}</span>)}
        {cells.map((c, i) => (
          <span key={c.key} data-i={i} data-cell={c.key} data-level={c.level}
            className={cn("min-w-0 rounded-[2px]", tall ? "h-6" : "aspect-square", point.mark === i && "outline-2 outline-(--focus) -outline-offset-1")}
            style={{ gridColumn: c.col + 2, gridRow: c.row + top, background: c.colour }} />
        ))}
        {under && labels(rowLabels.length + 1)}
      </div>
      <p className="sr-only" aria-live="polite">{point.said}</p>
    </div>
  );
}

export function Calendar({ data, now = new Date() }: { data: Heatmap; now?: Date }) {
  if (!data.days.length) return none();
  const by = new Map(data.days.map((d) => [d.d, d])), most = Math.max(1, ...data.days.map((d) => d.n));
  const back = (now.getDay() + 6) % 7;   // days since Monday
  const total = (WEEKS - 1) * 7 + back + 1;
  const dates = Array.from({ length: total }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (total - 1 - i), 12));
  const cells = dates.map((date, i): Cell => {
    const v = by.get(dayKey(date)), level = v?.n ? Math.min(4, 1 + Math.floor((v.n / most) * 3.999)) : 0;
    return { key: dayKey(date), level, colour: step(CALENDAR[level]), row: i % 7, col: Math.floor(i / 7),
      lines: [long(date), ...(v ? [`${count(v.n)} API calls`, `${compact(v.t)} tokens`] : ["No activity"])] };
  });
  // the month above its first week; a name that would touch the one before it is left out
  const months = (width: number) => {
    const out: { col: number; text: string }[] = [];
    let last = -1;
    for (let col = 0; col < WEEKS; col++) {
      const d = dates[col * 7];
      if (d.getMonth() === last) continue;
      last = d.getMonth();
      const room = out.length ? (col - out[out.length - 1].col) * (width + 2) : Infinity;
      if (room >= 34 && (WEEKS - col) * (width + 2) >= 24) out.push({ col, text: month(d) });
    }
    return out;
  };
  return <CellGrid name="Activity calendar: API calls per day, last 26 weeks. Up and down arrows go by days, left and right by weeks." cells={cells} cols={WEEKS} first={cells.length - 1}
    keys={{ ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }} rowLabels={["Mon", "", "Wed", "", "Fri", "", ""]} colLabels={months} />;
}

export function HourMap({ data }: { data: Heatmap }) {
  if (!data.cells.length) return none();
  const by = new Map(data.cells.map((c) => [`${(c.dow + 6) % 7},${c.hr}`, c])), most = Math.max(1, ...data.cells.map((c) => c.n));
  const cells = WEEKDAYS.flatMap((day, row) => Array.from({ length: 24 }, (_, col): Cell => {
    const v = by.get(`${row},${col}`), level = v?.n ? 1 + Math.min(4, Math.floor(Math.sqrt(v.n / most) * 4.999)) : 0;
    return { key: `${day}-${col}`, level, colour: step(HOURS[level]), row, col,
      lines: [`${day} ${String(col).padStart(2, "0")}:00`, v ? `${count(v.n)} API calls` : "No activity"] };
  }));
  const hours = () => Array.from({ length: 8 }, (_, i) => ({ col: i * 3, text: String(i * 3).padStart(2, "0") }));
  return <CellGrid name="When you work: API calls by weekday and hour. Left and right arrows go by hours, up and down by weekdays." cells={cells} cols={24} first={0}
    keys={{ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24 }} rowLabels={WEEKDAYS} colLabels={hours} under tall />;
}
