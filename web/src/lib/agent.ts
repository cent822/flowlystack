// Which agent the Dashboard shows. One at a time, their numbers are never added together. The top bar, ⌘K and the page share this.
// The choice is kept in the browser; "?source=codex" before the # goes before it. An agent that is not there becomes Claude Code.
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "./api";

export type Source = { id: string; label: string; detected: boolean; enabled: boolean };

const KEY = "flowlystack-source";   // the released app's name for it
const read = () => {
  const asked = new URLSearchParams(location.search).get("source");
  if (asked) return asked;
  try { return localStorage.getItem(KEY); } catch { return null; }
};
let chosen = read();
const listeners = new Set<() => void>();

export function chooseAgent(id: string) {
  chosen = id;
  try { localStorage.setItem(KEY, id); } catch { /* the choice lasts until a reload */ }
  listeners.forEach((f) => f());
}

/** "Codex", "Claude Code" */
export const shortName = (s: Source) => s.label.split(" /")[0];
/** Without the part in brackets, for a narrow window: "Ollama" */
export const bareName = (s: Source) => shortName(s).replace(/ \(.*\)$/, "");

/** `agent` is undefined until the server has said which agents there are; `offered` is what the menu and ⌘K offer. */
export function useAgents() {
  const q = useQuery({ queryKey: ["sources"], queryFn: () => api<Source[]>("sources"), staleTime: Infinity, gcTime: Infinity });
  const want = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => chosen);
  const offered = (q.data ?? []).filter((s) => s.enabled && s.detected);
  const current = offered.find((s) => s.id === want);
  const agent = q.data || q.isError ? current?.id ?? "claude" : undefined;
  return { agent, current: offered.find((s) => s.id === agent), offered };
}

/** A Dashboard call for one agent. */
export const agentApi = <T>(path: string, agent: string) => api<T>(`${path}${path.includes("?") ? "&" : "?"}source=${encodeURIComponent(agent)}`);
