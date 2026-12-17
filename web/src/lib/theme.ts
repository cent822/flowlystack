// Day, night or "follow the computer". The choice is kept in this browser under the same key as before, so nobody loses theirs.
// index.html applies it before the first paint; this file changes it and follows the computer while no choice is made.
import { useSyncExternalStore } from "react";

export type Mode = "system" | "light" | "dark";
const KEY = "flowlystack-theme";
const root = document.documentElement;
const os = matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

export const mode = (): Mode => (root.dataset.theme as Mode | undefined) ?? "system";

function apply() {
  const m = mode();
  root.classList.toggle("dark", m === "dark" || (m === "system" && os.matches));
  listeners.forEach((f) => f());
}

export function setMode(m: Mode) {
  if (m === "system") delete root.dataset.theme;
  else root.dataset.theme = m;
  try {
    if (m === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, m);
  } catch { /* storage is blocked: the choice lasts for this visit */ }
  apply();
}

os.addEventListener("change", apply);

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const useMode = () => useSyncExternalStore(subscribe, mode);
/** True while the screen is dark, whoever decided it: a choice or the computer. */
export const useDark = () => useSyncExternalStore(subscribe, () => root.classList.contains("dark"));
