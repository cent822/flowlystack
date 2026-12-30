// The Context windows card: six recent sessions on the left (running first, then the newest), the chosen one on the right with how its
// context grew and, from Claude Code's latest /context report, what fills it. Words are today's (../frontend/js/charts/contextcard.js).
// From a report only the model, the totals and the category numbers come from the server; names of files, skills and tools never do.
import { useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, type ReactNode, type Ref, useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { agentApi } from "@/lib/agent";
import { compact, count, pct, shortAge, shortModel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card, Loaded, type Na } from "@/shared/card";
import { hideTip, showTip } from "@/shared/chart-tip";
import type { Session } from "./data";
import { type Compaction, Growth, type Point } from "./growth";
import { pickSession, usePicked } from "./store";
import { when } from "./when";

const ROWS = 6, CELLS = 30;

type Report = { ts: number; total: number; categories: { name: string; tokens: number }[]; at_start: boolean };
export type Detail = { series: Point[]; compactions: Compaction[]; report: Report | null; breakdown: boolean };

export const listed = (sessions: Session[]) => [...sessions].sort((a, b) => Number(b.live) - Number(a.live) || b.last_ts - a.last_ts).slice(0, ROWS);
/** A session using 0.4% of 1M still shows a sliver: any use fills one cell. */
export const filled = (s: Session) => (s.ctx > 0 ? Math.max(1, Math.round((s.ctx_pct ?? 0) * CELLS)) : 0);
const level = (share: number) => (share >= 0.9 ? "danger" : share >= 0.75 ? "warn" : "on");
const FILL = { on: "bg-(--mark)", warn: "bg-(--warn)", danger: "bg-(--bad)" };
const plural = (n: number, word: string, many = word + "s") => `${count(n)} ${n === 1 ? word : many}`;

type Q = { data: Session[] | Na | undefined; errorUpdateCount: number; refetch: () => Promise<{ isError: boolean }> };

export function ContextWindows({ agent, sessions }: { agent: string; sessions: Q }) {
  const title = useRef<HTMLHeadingElement>(null);
  const line = agent === "codex" ? "Recent sessions, read from Codex's session files" : "Recent sessions, read from your transcripts";
  return (
    <Card title="Context windows" titleRef={title} line={line}>
      <Loaded q={sessions} failed="The sessions could not be loaded." after={() => title.current}>
        {(all) =>
          !all.length ? <p className="hint">N/A · no sessions yet</p>
            : all.every((s) => !s.ctx_window) ? <p className="hint">N/A · this source does not report context size</p>
              : <Windows agent={agent} rows={listed(all)} />}
      </Loaded>
    </Card>
  );
}

function Windows({ agent, rows }: { agent: string; rows: Session[] }) {
  const picked = usePicked();
  const chosen = picked?.agent === agent ? rows.find((s) => s.id === picked.id) : undefined;
  const session = chosen ?? rows[0];
  // another agent starts without a choice, and a chosen session that left the list is forgotten
  useEffect(() => { if (picked && !chosen) pickSession(null); }, [picked, chosen]);
  const list = useRef<HTMLDivElement>(null);
  const pick = (id: string) => pickSession({ agent, id });
  const keys = (e: KeyboardEvent) => {
    const i = rows.indexOf(session), last = rows.length - 1;
    const n = { ArrowDown: Math.min(i + 1, last), ArrowUp: Math.max(i - 1, 0), Home: 0, End: last }[e.key];
    if (n === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    pick(rows[n].id);
    list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(rows[n].id)}"]`)?.focus();
  };
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
        <div ref={list} role="group" aria-label="Recent sessions" onKeyDown={keys} className="grid min-w-0 content-start gap-0.5">
          {rows.map((s) => <Row key={s.id} s={s} chosen={s.id === session.id} pick={() => pick(s.id)} />)}
        </div>
        {/* its own key: another session never shows under the new title */}
        <Chosen key={session.id} agent={agent} s={session} />
      </div>
    </div>
  );
}

function Row({ s, chosen, pick }: { s: Session; chosen: boolean; pick: () => void }) {
  const full = filled(s), share = s.ctx_pct ?? 0;
  return (
    <button type="button" data-id={s.id} data-row={chosen ? "lit" : "hover"} aria-pressed={chosen} tabIndex={chosen ? 0 : -1} onClick={pick}
      className={cn("grid min-w-0 cursor-pointer gap-1.5 rounded-lg px-2.5 py-2 text-start focus-visible:outline-2 focus-visible:-outline-offset-2", chosen ? "bg-(--selected)" : "hover:bg-(--hover)")}>
      <span className="flex min-w-0 items-center justify-between gap-3">
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className={cn("size-2 shrink-0 rounded-full", s.live ? "bg-(--ok)" : "bg-(--line-strong)")} title={s.live ? "Running now" : "Not running"} aria-hidden="true" />
          <span data-name="" className="truncate font-medium">{s.title}</span>
          {s.live && <span className="sr-only">running</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {s.ctx_window_source === "estimated" && <Badge data-tone="plain" title="No recorded window size: guessed from the model name.">estimated</Badge>}
          <span data-numbers="" className="num small whitespace-nowrap">{compact(s.ctx)} / {compact(s.ctx_window ?? 0)} · <b className="font-semibold text-(--text)">{pct(share)}</b></span>
        </span>
      </span>
      <span data-cells="" aria-hidden="true" className="grid grid-cols-[repeat(30,minmax(0,1fr))] gap-0.5">
        {Array.from({ length: CELLS }, (_, i) => {
          const fill = i < full ? level(share) : "off";
          return <span key={i} data-cell={fill} className={cn("h-3 rounded-[2px]", fill === "off" ? (chosen ? "bg-(--card)" : "bg-(--plain)") : FILL[fill])} />;
        })}
      </span>
    </button>
  );
}

function Chosen({ agent, s }: { agent: string; s: Session }) {
  const title = useRef<HTMLHeadingElement>(null);
  // loaded when the session is chosen and when it changed. The key does not start with "usage", which means "again at every new usage"
  const changed = [s.last_ts, s.calls, s.ctx, s.live, s.compacted_since].join("|");
  const q = useQuery({ queryKey: ["context", agent, s.id, changed], queryFn: () => agentApi<Detail | Na>(`context?session=${encodeURIComponent(s.id)}`, agent) });
  const kept = useRef<Detail | Na | undefined>(undefined);   // while it loads again, or when that fails, the old picture stays
  if (q.data !== undefined) kept.current = q.data;
  const est = s.ctx_window_source === "estimated", size = s.ctx_window ?? 0;
  return (
    <div data-chosen={s.id} className="grid min-w-0 content-start gap-3 border-t pt-4 @3xl:border-t-0 @3xl:border-s @3xl:ps-4 @3xl:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-[1_1_15rem]">
          <h3 ref={title} tabIndex={-1} className="font-semibold text-[16px] leading-[1.4] wrap-anywhere">{s.title}</h3>
          <p data-meta="" className="small num">{[shortModel(s.model), s.live ? "running now" : shortAge(s.last_ts), plural(s.prompts, "prompt"), plural(s.replies, "model reply", "model replies")].join(" · ")}</p>
        </div>
        <div data-figures="" className="flex gap-5">
          <Figure value={compact(s.ctx)}>in context</Figure>
          <Figure value={compact(Math.max(0, size - s.ctx))}>free of {compact(size)}{est ? " (estimated)" : ""}</Figure>
        </div>
      </div>
      {s.compacted_since && <p className="hint">Compacted after the latest reply: these figures update with the next reply.</p>}
      <Loaded q={{ data: kept.current, errorUpdateCount: q.errorUpdateCount, refetch: q.refetch }} failed="This session could not be read." after={() => title.current}>
        {(d) => (
          <>
            <Sub title="How it grew" note={d.compactions.length ? plural(d.compactions.length, "compaction") : d.breakdown ? "No compaction in this session" : ""} />
            {d.series.length ? <Growth series={d.series} compactions={d.compactions} /> : <p className="hint">N/A · no model reply in this session yet</p>}
            {d.breakdown && <Fills report={d.report} />}
          </>
        )}
      </Loaded>
    </div>
  );
}

const Figure = ({ value, children }: { value: string; children: ReactNode }) => (
  <p className="text-end"><b className="num block font-semibold text-[24px] leading-[1.2]">{value}</b><span className="small num">{children}</span></p>
);

const Sub = ({ title, note, ref }: { title: string; note: string; ref?: Ref<HTMLDivElement> }) => (
  <div ref={ref} className="flex flex-wrap items-baseline justify-between gap-x-3">
    <h4 className="font-semibold text-sm">{title}</h4>
    <p data-note="" className="small num">{note}</p>
  </div>
);

/** The six largest categories get a chart colour, in the order the report lists them; the others one grey. Every one is named. */
export function colours(categories: Report["categories"]) {
  const largest = [...categories].sort((a, b) => b.tokens - a.tokens).slice(0, 6);
  let n = 0;
  return categories.map((c) => (largest.includes(c) ? `var(--chart-${++n})` : "var(--line-strong)"));
}

function Fills({ report }: { report: Report | null }) {
  const me = useRef({}).current;
  useEffect(() => () => hideTip(me), [me]);
  if (!report) {
    return (
      <>
        <Sub title="What fills it" note="" />
        <p className="hint rounded-lg border border-(--line-strong) p-4">No context report in this session yet. Run <code>/context</code> in it to see what fills the window.</p>
      </>
    );
  }
  const colour = colours(report.categories), share = (tokens: number) => pct(tokens / report.total);
  return (
    <>
      <Sub title="What fills it" note={`From the context report of ${when(report.ts)}${report.at_start ? ", taken at the start of the session" : ""} · ${compact(report.total)} then · category sizes are Claude Code's estimates`} />
      {/* no Tab stop: the list below names every category with its size */}
      <div data-stack="" aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-[4px]">
        {report.categories.map((c, i) => {
          const show = (e: React.MouseEvent) => showTip({ owner: me, lines: [c.name, `${count(c.tokens)} tokens`, `${share(c.tokens)} of the report`], at: { x: e.clientX, y: e.clientY } });
          return (
            <span key={i} className="min-w-0.5" style={{ flex: `${c.tokens} 0 0`, background: colour[i] }} onClick={show}
              onPointerMove={(e) => { if (e.pointerType === "mouse") show(e); }} onPointerLeave={(e) => { if (e.pointerType === "mouse") hideTip(me); }} />
          );
        })}
      </div>
      <ul aria-label="What fills it" className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-x-5 gap-y-1">
        {report.categories.map((c, i) => (
          <li key={i} className="flex min-w-0 items-center gap-2 text-sm font-[450]">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colour[i] }} aria-hidden="true" />
            <span className="min-w-0 truncate">{c.name}</span>
            <span className="small num ms-auto whitespace-nowrap">{compact(c.tokens)} · {share(c.tokens)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
