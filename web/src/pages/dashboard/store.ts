// What the user set on the Dashboard. It outlives the page and is forgotten by a reload, as in the released app.
import { useSyncExternalStore } from "react";

export type SortKey = "title" | "model" | "first_ts" | "prompts" | "calls" | "tokens" | "cost_usd" | "ctx_pct";
/** `dir`: 1 upwards, -1 downwards. `key` null: as the server sends them, the last one used first. */
export type Sort = { key: SortKey | null; dir: 1 | -1 };

let sort: Sort = { key: null, dir: -1 };
const listeners = new Set<() => void>();
export const useSort = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => sort);
/** A column sorts downwards first, and upwards when it is chosen again. */
export function sortBy(key: SortKey) {
  sort = { key, dir: sort.key === key ? (sort.dir > 0 ? -1 : 1) : -1 };
  listeners.forEach((f) => f());
}

/** The session chosen in Context windows; null: the first of the list. */
export type Picked = { agent: string; id: string } | null;
let picked: Picked = null;
export const usePicked = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => picked);
export function pickSession(next: Picked) {
  picked = next;
  listeners.forEach((f) => f());
}

/** Tokens per day: the range and whether it shows as a table. They stay when the agent changes. */
export type View = { range: 14 | 30 | 90; table: boolean };
let view: View = { range: 30, table: false };
export const useView = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => view);
export function setView(next: Partial<View>) {
  view = { ...view, ...next };
  listeners.forEach((f) => f());
}
