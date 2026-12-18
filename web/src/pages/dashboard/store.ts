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
