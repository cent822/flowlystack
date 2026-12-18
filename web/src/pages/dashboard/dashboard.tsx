// The Dashboard: one agent at a time, read from its files. Words per agent are today's (TEXT in ../frontend/js/main.js).
// Stage 3, steps 1 and 2: heading, numbers, Context windows and sessions; the other charts follow.
import { type ReactNode, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { useAgents } from "@/lib/agent";
import { Card, isNa, Loaded } from "@/shared/card";
import { ChartTip } from "@/shared/chart-tip";
import { Loading, PageHead } from "@/shared/page";
import { ContextWindows } from "./context";
import { type Running, useDaily, useOverview, useRunning, useSessions } from "./data";
import { SessionTable } from "./sessions";
import { Tiles } from "./tiles";

type Words = { title: string; sub: ReactNode; projects: string; tools: string };
const WORDS: Record<string, Words> = {
  claude: { title: "Your Claude Code, at a glance", sub: <>Read locally from <code>~/.claude</code>. Nothing leaves this machine.</>, projects: "Projects", tools: "Tools Claude reaches for" },
  codex: { title: "Your Codex, at a glance", sub: <>Read locally from <code>~/.codex</code>. Nothing leaves this machine.</>, projects: "Projects", tools: "Tools Codex reaches for" },
  ollama: { title: "Your Ollama models, at a glance", sub: "Read locally from Open WebUI's chat database. Nothing leaves this machine.", projects: "Models", tools: "Speed by model" },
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
      <Loaded q={overview} failed="The numbers could not be loaded." after={() => head.current}>
        {(o) => <Tiles overview={o} agent={agent} daily={daily.data} />}
      </Loaded>
      {agent !== "ollama" && <ContextWindows agent={agent} sessions={sessions} />}   {/* Ollama records no context size */}
      <Later title="Tokens per day" />
      <div className="grid gap-4 @4xl:grid-cols-2"><Later title="Activity calendar" /><Later title="When you work" /></div>
      <div className="grid gap-4 @4xl:grid-cols-2"><Later title={words.projects} /><Later title={words.tools} /></div>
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

const Later = ({ title }: { title: string }) => <Card title={title}><p className="hint">This card is not rebuilt yet. Use the released app for it.</p></Card>;
