// "Local model" in the controls card (step 5b): the button that opens the dialog, a plain note, and the run's box under it. The box is read from `kgraph/extract` once on every look and then every 1.2 seconds ONLY
// while a run goes (or is stopping), so leaving the page ends the asking; the last result stays for ten minutes (also after a reload). The entity layer is read again whenever the run's numbers change, so it
// grows while the run goes, and one run is one row in Entity runs. The end of a run is announced ONCE, in its own polite region (L8-R27), so a refresh of the picture cannot overwrite it.
// Today's words: home.js `pollRun()`.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { BuildDialog, type Providers, fmt } from "./build-dialog";
import type { Snapshot } from "./data";
import { Head } from "./rows";

export type Status = { state: "idle" | "running" | "stopping" | "done" | "stopped" | "error"; total: number; done: number; created: number; edges: number; refused: number; unreadable: number; failed: number; model: string; current: string; error: string; batch: string; finished: number };
const KEY = ["kgraph", "extract"] as const;
const running = (s?: Status) => s?.state === "running" || s?.state === "stopping";
const useRun = () => useQuery({ queryKey: KEY, queryFn: () => api<Status>("kgraph/extract"), refetchOnMount: "always", refetchInterval: (q) => (running(q.state.data) ? 1200 : false) });

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function LocalModel({ snap }: { snap: Snapshot }) {
  const q = useRun(), st = q.data, qc = useQueryClient(), [open, setOpen] = useState(false), [provs, setProvs] = useState<Providers | null>(null), [busy, setBusy] = useState(false), [said, setSaid] = useState("");
  const live = running(st), sig = st ? `${st.state}|${st.created}|${st.edges}|${st.done}` : "", seen = useRef<string | null>(null), told = useRef("");
  useEffect(() => {   // the entity layer is read again whenever the run stores something (not for the first look: the page has read it)
    if (!sig) return;
    if (seen.current !== null && seen.current !== sig) void qc.invalidateQueries({ queryKey: ["kgraph", "entities"], exact: true });
    seen.current = sig;
  }, [sig]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {   // announced once, not on every poll
    if (!st || live) return;
    const t = st.state === "done" ? `Local model run finished: ${st.created} new entities, ${st.edges} links.` : st.state === "stopped" ? "Local model run stopped." : st.state === "error" ? "The local model run stopped with an error." : "";
    if (t && t !== told.current) { told.current = t; setSaid(t); }
  }, [st, live]);
  const recent = !!st && !!st.finished && Date.now() / 1000 - st.finished < 600;
  const box = !!st && (live || (recent && st.state !== "idle"));
  const looking = async () => {
    setBusy(true);   // the runtimes are asked first: say so instead of looking stuck
    try { setProvs(await api<Providers>("assistant/providers")); setOpen(true); }
    catch (e) { toast({ message: "Could not look for models: " + (e instanceof Error ? e.message : String(e)), kind: "failed", ms: 5000 }); }
    finally { setBusy(false); }
  };
  const stop = async () => { try { await api("kgraph/extract/stop", { method: "POST" }); } catch (e) { toast({ message: e instanceof Error ? e.message : String(e), kind: "failed", ms: 4000 }); } await qc.invalidateQueries({ queryKey: KEY, exact: true }); };
  const sums = st ? `${fmt(st.created)} new ${plural(st.created, "entity", "entities")}, ${fmt(st.edges)} ${plural(st.edges, "link", "links")}${st.refused ? `, ${fmt(st.refused)} rejected (quote not found)` : ""}${st.unreadable ? `, ${fmt(st.unreadable)} ${plural(st.unreadable, "answer", "answers")} not usable` : ""}${st.failed ? `, ${fmt(st.failed)} failed` : ""}` : "";
  const head = !st ? "" : live ? `${st.state === "stopping" ? "Stopping… " : ""}Reading ${fmt(st.done)} of ${fmt(st.total)} with ${st.model}` : st.state === "done" ? `Done: read ${fmt(st.done)} of ${fmt(st.total)}` : st.state === "stopped" ? `Stopped after ${fmt(st.done)} of ${fmt(st.total)}` : `The run stopped: ${st.error}`;
  return (
    <div className="grid gap-2" data-local="">
      <Head>Local model</Head>
      <div><Button variant="outline" size="sm" disabled={live} aria-disabled={busy || undefined} data-build="" className="aria-disabled:opacity-64" onClick={() => { if (!busy) void looking(); }}>{busy ? "Looking for models…" : "Build with a local model"}</Button></div>
      <p className="small">Reads your items with a model you pick, only when you press Start, and adds entities with a quote each. Smaller models give noisier entities; the quote check keeps them sourced, not necessarily right.</p>
      {box && st && (
        <div className="grid gap-1 rounded-lg border p-2.5" data-run-box="">
          <b className="font-semibold text-[14px] leading-[1.35]">{head}</b>
          {live && st.current && <span className="small truncate" title={st.current}>{st.current}</span>}
          <span className="small">{sums}.</span>
          {live ? <div><Button variant="outline" size="xs" data-stop="" disabled={st.state === "stopping"} onClick={() => void stop()}>Stop</Button></div>
            : st.error && st.state !== "error" ? <span className="small">{st.error}</span>
            : <span className="small">{st.batch ? "It is one run in Entity runs, above: Hide, Undo or Delete it as a whole." : "Nothing was added."}</span>}
        </div>
      )}
      <p className="sr-only" role="status" aria-live="polite" data-run-live="">{said}</p>
      <BuildDialog open={open} provs={provs} snap={snap} onClose={() => setOpen(false)} onStarted={() => { void qc.invalidateQueries({ queryKey: KEY, exact: true }); }} />
    </div>
  );
}
