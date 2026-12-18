// The six numbers. Names, notes and the N/A cases are today's (renderKpis in ../frontend/js/main.js).
import { compact, count, pct, usd } from "@/lib/format";
import { isNa, type Na } from "@/shared/card";
import type { Daily, Overview } from "./data";
import { Trend } from "./trend";

/** The last 14 days up to today, with zero for a day without activity. The server groups by this computer's days. */
export function lastDays(rows: Pick<Daily["rows"][number], "d" | "t">[], days = 14, now = new Date()) {
  const sum = new Map<string, number>();
  for (const r of rows) sum.set(r.d, (sum.get(r.d) ?? 0) + r.t);
  const two = (n: number) => String(n).padStart(2, "0");
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - i), 12);
    return sum.get(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`) ?? 0;
  });
}

type Tile = { label: string; value: string; note: string; trend?: number[] };
function tiles(o: Overview, agent: string, trend?: number[]): Tile[] {
  const ollama = agent === "ollama", claude = agent === "claude";
  return [
    { label: "Sessions today", value: String(o.sessions.today), note: `${o.sessions.week} this week · ${o.sessions.total} total` },
    { label: "Prompts today", value: String(o.prompts.today), note: `${count(o.prompts.total)} all time` },
    { label: "Tokens today", value: compact(o.tokens.today_billable), note: `${ollama ? "processed" : claude ? "billable" : "estimated"} · 14-day trend`, trend },
    { label: "Output tokens", value: compact(o.tokens.output), note: ollama ? (o.speed?.avg_tps ? `${o.speed.avg_tps} tokens/sec on average` : "generated tokens") : claude ? `${compact(o.tokens.cache_create)} cache writes` : "reasoning included" },
    o.cache_hit_rate == null
      ? { label: "Cache hit rate", value: "N/A", note: "not reported by this source" }
      : { label: "Cache hit rate", value: pct(o.cache_hit_rate), note: `${compact(o.tokens.cache_read)} reused` },
    o.cost_usd == null
      ? { label: "Estimated cost", value: "N/A", note: `${ollama ? "runs locally" : "no cost in the files"} · ${count(o.api_calls)} model calls` }
      : { label: "Estimated cost", value: usd(o.cost_usd), note: `${count(o.api_calls)} API calls` },
  ];
}

/** Six, three or two in a row, all of one width. */
export function Tiles({ overview, agent, daily }: { overview: Overview; agent: string; daily?: Daily | Na }) {
  const trend = daily && !isNa(daily) ? lastDays(daily.rows) : undefined;   // without it the tiles show all the same
  return (
    <ul aria-label="Key numbers" className="grid grid-cols-2 gap-4 max-sm:gap-3 @lg:grid-cols-3 @5xl:grid-cols-6">
      {tiles(overview, agent, trend).map((t) => (
        <li key={t.label} data-tile={t.label} className="panel grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1 p-4 max-sm:p-3">
          <p className="hint">{t.label}</p>
          <div className="flex items-end gap-2">
            <b className={`num font-semibold text-[30px] leading-[1.2] tracking-[-0.01em] ${t.value === "N/A" ? "text-(--soft)" : ""}`}>{t.value}</b>
            {t.trend && <Trend values={t.trend} className="mb-1.5 h-6 min-w-0 max-w-24 flex-1" />}
          </div>
          <p className="small num">{t.note}</p>
        </li>
      ))}
    </ul>
  );
}
