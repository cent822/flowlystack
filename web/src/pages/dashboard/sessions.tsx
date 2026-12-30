// The ten most recent sessions, and sorting within these ten. Titles and project names come from the agents' files: always text.
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { compact, pct, shortAge, shortModel, usd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Session } from "./data";
import { type Sort, sortBy, type SortKey, useSort } from "./store";
import { Trend } from "./trend";

const COLUMNS: [SortKey, string, boolean?][] = [
  ["title", "Session"], ["model", "Model"], ["first_ts", "Started", true], ["prompts", "Prompts", true], ["calls", "Calls", true],
  ["tokens", "Tokens", true], ["cost_usd", "Cost", true], ["ctx_pct", "Context", true],
];
const value = (s: Session, key: SortKey) => (key === "ctx_pct" && !s.ctx_window ? null : s[key]);

/** N/A counts as the smallest; equal values keep the order the server sent, so the result is the same every time. */
export function sorted(sessions: Session[], { key, dir }: Sort) {
  if (!key) return sessions;
  return [...sessions].sort((a, b) => {
    const x = value(a, key), y = value(b, key);
    if (x === y) return 0;
    if (x === null || y === null) return x === null ? -dir : dir;
    return (x < y ? -1 : 1) * dir;
  });
}

const edge = "first:ps-4 last:pe-4 px-3";

export function SessionTable({ sessions }: { sessions: Session[] }) {
  const sort = useSort();
  return (
    <div className="-mx-4 overflow-x-auto">
      <table className="w-full whitespace-nowrap text-sm">
        <thead>
          <tr className="h-9 border-b">
            {COLUMNS.map(([key, label, num]) => (
              <th key={key} scope="col" aria-sort={sort.key === key ? (sort.dir > 0 ? "ascending" : "descending") : "none"} className={cn(edge, "font-medium text-(--soft) text-[13px]", num ? "text-end" : "text-start")}>
                <button type="button" onClick={() => sortBy(key)} className={cn("inline-flex cursor-pointer items-center gap-1 rounded-sm py-1 hover:text-(--text) focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:min-h-11", sort.key === key && "text-(--text)")}>
                  {label}
                  {sort.key === key && (sort.dir > 0 ? <ArrowUpIcon className="size-3.5" aria-hidden="true" /> : <ArrowDownIcon className="size-3.5" aria-hidden="true" />)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="num font-[450]">
          {sorted(sessions.slice(0, 10), sort).map((s) => (   // the server sends the newest first
            <tr key={s.id} data-session={s.id} className="h-10 border-b last:border-b-0">
              <td className={cn(edge, "py-1.5")}>
                <div className="flex items-center gap-2">
                  <span className={cn("size-2 shrink-0 rounded-full", s.live ? "bg-(--ok)" : "bg-(--line-strong)")} aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="max-w-80 truncate">{s.title}</div>
                    {s.project && <div className="small max-w-80 truncate">{s.project}</div>}
                  </div>
                  {s.live && <span className="sr-only">running</span>}
                </div>
              </td>
              <td className={edge}>{shortModel(s.model)}</td>
              <td className={cn(edge, "text-end")} title={new Date(s.first_ts * 1000).toLocaleString()}>{shortAge(s.first_ts)}</td>
              <td className={cn(edge, "text-end")}>{s.prompts}</td>
              <td className={cn(edge, "text-end")}>{s.calls}</td>
              <td className={cn(edge, "text-end")}>{compact(s.tokens)}</td>
              <td className={cn(edge, "text-end")}>{s.cost_usd == null ? "N/A" : usd(s.cost_usd)}</td>
              <td className={cn(edge, "text-end")}>
                {!s.ctx_window ? "N/A" : (
                  <div className="flex items-center justify-end gap-3">
                    <span>{pct(s.ctx_pct ?? 0)}</span>
                    <span className="h-2 w-16 shrink-0 overflow-hidden rounded-sm bg-(--plain)" aria-hidden="true">
                      <span data-ctx-bar="" className="block h-full bg-(--mark)" style={{ width: `${Math.min(100, Math.max(2, (s.ctx_pct ?? 0) * 100))}%` }} />
                    </span>
                    <Trend values={s.ctx_series} dot className="h-6 w-21 shrink-0" />
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
