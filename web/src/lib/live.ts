// Live updates. The server keeps one connection per tab open (/api/stream) and says on it that something changed, never what. This file
// decides what is loaded again for each signal: only answers that the page on screen uses. A page opened later loads its own.
//
// A page takes part by the first words of its query key: ["usage", …] for the Dashboard's data, ["usage", "live", …] for its live parts,
// ["library", …] for the Prompt Library.
import type { Query, QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { stillSignedIn } from "./session";

const REFRESHES = {
  update: ["usage"],         // new usage data was read
  tick: ["usage", "live"],   // about every 5 seconds without an update: only the live parts, so a big chart is not disturbed
  prompts: ["library"],      // a file of the Prompt Library changed
};
const RETRY_MS = 3000;
const SILENT_MS = 12_000;   // a signal comes at least every 5 seconds: after this long without one the connection is dead, whatever the browser thinks

let connected = false;
const listeners = new Set<() => void>();
const setConnected = (on: boolean) => { connected = on; listeners.forEach((f) => f()); };
export const useConnected = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => connected);

/** Opens the stream and keeps it open until the returned function is called. `?static` in the address turns it off, for pictures. */
export function startLive(client: QueryClient) {
  if (new URLSearchParams(location.search).has("static")) return () => {};
  let es: EventSource | undefined, timer = 0, silence = 0, lost = false, stopped = false, asking = false;

  // One request at a time for each answer. A signal during a request asks once more afterwards: that answer may be older than the change.
  const waiting = new Set<string>();
  const load = (query: Query) => {
    if (waiting.has(query.queryHash)) return;
    if (query.state.fetchStatus === "idle") { client.refetchQueries({ queryKey: query.queryKey, exact: true, type: "active" }); return; }   // when it fails the old answer stays, and the next signal tries again
    waiting.add(query.queryHash);
    Promise.resolve(query.promise).catch(() => {}).then(() => setTimeout(() => { waiting.delete(query.queryHash); if (!stopped) load(query); }));
  };
  const refresh = (queryKey: string[]) => client.getQueryCache().findAll({ queryKey, type: "active" }).forEach(load);

  // The server checks the login only when the stream is opened, so an open stream does not tell that the session has ended
  const ask = async () => {
    if (asking) return;
    asking = true;
    await stillSignedIn().catch(() => {});
    asking = false;
  };
  const open = () => {
    const now = es = new EventSource("/api/stream");
    // The browser tries again by itself when nobody answers, but gives up for good on an error answer, as a proxy sends it. A proxy can also
    // keep a connection open whose other end is gone. So we always do it ourselves
    const fail = () => { now.close(); clearTimeout(silence); lost = true; setConnected(false); later(); };
    const heard = () => { clearTimeout(silence); silence = window.setTimeout(fail, SILENT_MS); };
    const on = (signal: string, act: () => void) => now.addEventListener(signal, () => { heard(); act(); });
    heard();
    now.onerror = fail;
    now.onopen = () => {
      setConnected(true);
      if (lost) { refresh(REFRESHES.update); refresh(REFRESHES.prompts); }   // what changed meanwhile was never announced
      lost = false;
    };
    on("update", () => refresh(REFRESHES.update));
    on("tick", () => { refresh(REFRESHES.tick); ask(); });
    on("prompts", () => refresh(REFRESHES.prompts));
  };
  // One small request per try. The stream is opened only after a good answer
  const later = () => { timer = window.setTimeout(async () => { const ok = await stillSignedIn().catch(() => false); if (stopped) return; if (ok) open(); else later(); }, RETRY_MS); };

  open();
  return () => { stopped = true; clearTimeout(timer); clearTimeout(silence); es?.close(); setConnected(false); };
}
