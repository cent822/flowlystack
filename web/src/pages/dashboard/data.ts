// The Dashboard's calls. The first words of each key say when it is loaded again (lib/live.ts); the agent comes last, so another agent
// starts without the old one's numbers.
import { useQuery } from "@tanstack/react-query";
import { agentApi } from "@/lib/agent";
import type { Na } from "@/shared/card";

export type Overview = {
  sessions: { total: number; today: number; week: number };
  prompts: { total: number; today: number };
  api_calls: number;
  tokens: { output: number; cache_read: number; cache_create: number; today_billable: number };
  cache_hit_rate: number | null;
  cost_usd: number | null;
  speed?: { avg_tps: number | null };
};
export type Daily = { rows: { d: string; model: string; t: number }[]; sessions: Record<string, number> };
export type Heatmap = { cells: { dow: number; hr: number; n: number; t: number }[]; days: { d: string; n: number; t: number }[] };
export type Projects = { project: string; sessions: number; tokens: number; cost: number | null }[];
export type Tools = { name: string; n: number }[];
export type Session = {
  id: string; title: string; project: string | null; model: string | null; first_ts: number;
  prompts: number; calls: number; tokens: number; cost_usd: number | null;
  last_ts: number; replies: number; compacted_since: boolean; ctx: number; ctx_window_source: "recorded" | "estimated";
  ctx_window: number | null; ctx_pct: number | null; ctx_series: number[]; live: boolean;
};
export type Running = { status: string | null }[];

const useAsked = <T>(key: string[], path: string, agent: string | undefined) =>
  useQuery({ queryKey: ["usage", ...key, agent], queryFn: () => agentApi<T | Na>(path, agent!), enabled: !!agent });

export const useOverview = (agent?: string) => useAsked<Overview>(["overview"], "overview", agent);
export const useDaily = (agent?: string) => useAsked<Daily>(["daily"], "daily?days=90", agent);
export const useHeatmap = (agent?: string) => useAsked<Heatmap>(["heatmap"], "heatmap", agent);
export const useProjects = (agent?: string) => useAsked<Projects>(["projects"], "projects", agent);
export const useTools = (agent?: string) => useAsked<Tools>(["tools"], "tools", agent);
export const useSessions = (agent?: string) => useAsked<Session[]>(["live", "sessions"], "sessions?limit=60", agent);
export const useRunning = (agent?: string) => useAsked<Running>(["live", "running"], "live", agent);
