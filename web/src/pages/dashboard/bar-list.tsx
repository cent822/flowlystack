// Projects (for Ollama: Models) and Tools (for Ollama: Speed by model): the eight largest as plain bars with the number. Names come from
// the agents' files: always text. One Tab stop; a row is read with the arrow keys, the mouse or a tap.
import { useRef } from "react";
import { compact, count, usd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePoint } from "./point";

export type Bar = { name: string; value: number; shown: string; lines: string[] };

export const projectBars = (projects: { project: string; sessions: number; tokens: number; cost: number | null }[]): Bar[] =>
  projects.slice(0, 8).map((p) => ({
    name: p.project, value: p.tokens, shown: compact(p.tokens),
    // Codex and Ollama have no cost: it is left out
    lines: [p.project, `${compact(p.tokens)} tokens`, [`${count(p.sessions)} session${p.sessions === 1 ? "" : "s"}`, ...(p.cost == null ? [] : [usd(p.cost)])].join(" · ")],
  }));

export const toolBars = (tools: { name: string; n: number }[], unit: string): Bar[] =>
  tools.slice(0, 8).map((t) => {
    const name = t.name.replace(/^mcp__/, "").replace(/__/g, " · ");
    return { name, value: t.n, shown: count(t.n), lines: [name, `${count(t.n)} ${unit}`] };
  });

export function BarList({ name, bars }: { name: string; bars: Bar[] }) {
  if (!bars.length) return <p className="hint py-6 text-center">No activity yet</p>;
  return <Bars name={name} bars={bars} />;
}

function Bars({ name, bars }: { name: string; bars: Bar[] }) {
  const list = useRef<HTMLUListElement>(null);
  const most = Math.max(1, ...bars.map((b) => b.value));
  const point = usePoint({
    count: bars.length,
    first: 0,
    lines: (i) => bars[i].lines,
    anchor: (i) => { const r = list.current!.children[i].querySelector("[data-bar]")!.getBoundingClientRect(); return { x: r.right, y: r.top }; },
    step: (key, i) => ({ ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: bars.length - 1 })[key],
  });
  return (
    <div role="group" aria-label={`${name}. Up and down arrows read each row.`} {...point.keys} className="min-w-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2">
      <ul ref={list} className="grid min-w-0" onPointerLeave={point.leave}>
        {bars.map((b, i) => {
          const show = (e: React.MouseEvent) => point.show(i, { x: e.clientX, y: e.clientY });
          return (
            <li key={b.name} data-row-bar="" onClick={show} onPointerMove={(e) => { if (e.pointerType === "mouse") show(e); }}
              className={cn("-mx-2 grid min-h-8 min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)_3.75rem] items-center gap-3 rounded-md px-2", point.mark === i && "bg-(--hover)")}>
              <span data-name="" className="truncate text-sm font-[450]">{b.name}</span>
              <span className="min-w-0" aria-hidden="true"><span data-bar="" className="block h-3 min-w-0.5 rounded-e-[4px] bg-(--chart-1)" style={{ width: `${(b.value / most) * 100}%` }} /></span>
              <span data-value="" className="num small text-end">{b.shown}</span>
            </li>
          );
        })}
      </ul>
      <p className="sr-only" aria-live="polite">{point.said}</p>
    </div>
  );
}
