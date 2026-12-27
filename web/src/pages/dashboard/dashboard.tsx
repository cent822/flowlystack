// The Dashboard: one agent at a time, read from its files. Words per agent are today's (TEXT in ../frontend/js/main.js).
// Heading, numbers, Context windows, the charts and the sessions. Each card loads apart.
import { type ReactNode, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { useAgents } from "@/lib/agent";
import { Card, isNa, Loaded } from "@/shared/card";
import { ChartTip } from "@/shared/chart-tip";
import { Loading, PageHead } from "@/shared/page";
import { BarList, projectBars, toolBars } from "./bar-list";
import { Calendar, HourMap } from "./cell-map";
import { ContextWindows } from "./context";
import { DailyChart } from "./daily";
import { type Running, useDaily, useHeatmap, useOverview, useProjects, useRunning, useSessions, useTools } from "./data";
import { SamplesOffer } from "./samples-offer";
import { SessionTable } from "./sessions";
import { setView, useView } from "./store";
import { Tiles } from "./tiles";

type Words = { title: string; sub: ReactNode; daily: string; projects: string; tools: string; unit: string };
const WORDS: Record<string, Words> = {
  claude: { title: "Your Claude Code, at a glance", sub: <>Read locally from <code>~/.claude</code>. Nothing leaves this machine.</>, daily: "Input + output + cache writes, by model. Cache reads excluded.", projects: "Projects", tools: "Tools Claude reaches for", unit: "calls" },
  codex: { title: "Your Codex, at a glance", sub: <>Read locally from <code>~/.codex</code>. Nothing leaves this machine.</>, daily: "Fresh input + output (reasoning included), by model. Cached input excluded.", projects: "Projects", tools: "Tools Codex reaches for", unit: "calls" },
  ollama: { title: "Your Ollama models, at a glance", sub: "Read locally from Open WebUI's chat database. Nothing leaves this machine.", daily: "Prompt + generated tokens, by model.", projects: "Models", tools: "Speed by model", unit: "tokens/sec" },
};

export default function Dashboard() {
  const { agent } = useAgents();
  return (
    <div className="@container mx-auto grid w-full max-w-440 grid-cols-1 gap-4 p-6 max-sm:p-4">
      {agent ? <Agent key={agent} agent={agent} /> : <Loading />}
    </div>
  );
}

function Agent({ agent }: { agent: string }) {
  const words = WORDS[agent] ?? WORDS.claude;
  const overview = useOverview(agent), daily = useDaily(agent), sessions = useSessions(agent), running = useRunning(agent);
  const head = useRef<HTMLHeadingElement>(null), table = useRef<HTMLHeadingElement>(null);
  const list = sessions.data && !isNa(sessions.data) ? sessions.data : undefined;
  return (
    <>
      <PageHead title={words.title} titleRef={head} beside={<Pill running={running.data && !isNa(running.data) ? running.data : []} />}>{words.sub}</PageHead>
      <SamplesOffer />
      <Loaded q={overview} failed="The numbers could not be loaded." after={() => head.current}>
        {(o) => <Tiles overview={o} agent={agent} daily={daily.data} />}
      </Loaded>
      {agent !== "ollama" && <ContextWindows agent={agent} sessions={sessions} />}   {/* Ollama records no context size */}
      <Daily words={words} daily={daily} />
      <Maps agent={agent} />
      <Lists agent={agent} words={words} />
      <Card title="Sessions" titleRef={table} line={list && `${Math.min(10, list.length)} most recent`}>
        <Loaded q={sessions} failed="The sessions could not be loaded." after={() => table.current}>{(s) => <SessionTable sessions={s} />}</Loaded>
      </Card>
      <ChartTip />
    </>
  );
}

/** How many sessions run now; nothing when none does, or the agent can't tell. */
function Pill({ running }: { running: Running }) {
  const busy = running.filter((s) => s.status === "busy").length;
  if (!running.length) return null;
  return (
    <Badge data-tone="ok" data-running="" className="num">
      <span className="size-2 rounded-full bg-current" aria-hidden="true" />
      {running.length} running{busy ? ` · ${busy} busy` : ""}
    </Badge>
  );
}

function Daily({ words, daily }: { words: Words; daily: ReturnType<typeof useDaily> }) {
  const { range, table } = useView(), title = useRef<HTMLHeadingElement>(null);
  const controls = (
    <div className="flex items-center gap-2">
      <SegmentedControl size="sm" role="group" aria-label="Range">
        {([14, 30, 90] as const).map((n) => <SegmentedControlItem key={n} className="sm:text-xs" aria-pressed={range === n} data-pressed={range === n ? "" : undefined} onClick={() => setView({ range: n })}>{n}d</SegmentedControlItem>)}
      </SegmentedControl>
      <Button variant="outline" size="sm" aria-pressed={table} onClick={() => setView({ table: !table })}>Table</Button>
    </div>
  );
  return (
    <Card title="Tokens per day" titleRef={title} line={words.daily} controls={controls}>
      <Loaded q={daily} failed="The tokens per day could not be loaded." after={() => title.current}>{(d) => <DailyChart daily={d} range={range} table={table} />}</Loaded>
    </Card>
  );
}

/** The calendar and the hour map share one call. */
function Maps({ agent }: { agent: string }) {
  const heatmap = useHeatmap(agent);
  const calendar = useRef<HTMLHeadingElement>(null), hours = useRef<HTMLHeadingElement>(null);
  return (
    <div className="grid gap-4 @4xl:grid-cols-2">
      <Card title="Activity calendar" titleRef={calendar} line="API calls per day, last 26 weeks">
        <Loaded q={heatmap} failed="The calendar could not be loaded." after={() => calendar.current}>{(d) => <Calendar data={d} />}</Loaded>
      </Card>
      <Card title="When you work" titleRef={hours} line="API calls by weekday and hour">
        <Loaded q={heatmap} failed="The hours could not be loaded." after={() => hours.current}>{(d) => <HourMap data={d} />}</Loaded>
      </Card>
    </div>
  );
}

function Lists({ agent, words }: { agent: string; words: Words }) {
  const projects = useProjects(agent), tools = useTools(agent);
  const first = useRef<HTMLHeadingElement>(null), second = useRef<HTMLHeadingElement>(null);
  return (
    <div className="grid gap-4 @4xl:grid-cols-2">
      <Card title={words.projects} titleRef={first} line="tokens used">
        <Loaded q={projects} failed="This list could not be loaded." after={() => first.current}>{(p) => <BarList name={words.projects} bars={projectBars(p)} />}</Loaded>
      </Card>
      <Card title={words.tools} titleRef={second} line={agent === "ollama" ? "tokens per second" : "calls, all time"}>
        <Loaded q={tools} failed="This list could not be loaded." after={() => second.current}>{(t) => <BarList name={words.tools} bars={toolBars(t, words.unit)} />}</Loaded>
      </Card>
    </div>
  );
}
