// The autosave of the plan: about 500 ms after the last change, one request at a time (a change made during a save sends the next one), the whole graph with the current view and the `rev` it was
// read at. A stale `rev` is refused (409): the canvas stops taking edits and says so (L9-R7). Any other refusal (400, a loop or a second link the server will not have) shows the server's words,
// and the next change tries again. A graph save REPLACES the whole graph: every block goes back as it came, which is why a plan is only ever copied, never rebuilt from drawn fields.
import { ApiError, api } from "@/lib/api";
import { toast } from "@/lib/toast";
import type { Plan, View } from "./types";

export type SaveState = "saved" | "saving…" | "not saved" | "not saved · reload";
export const DELAY = 500;

type Options = { id: string; rev: number; plan: () => Plan; view: () => View; onState: (s: SaveState) => void; onConflict: () => void };

export function createSaver(o: Options) {
  const path = `linkshell/${encodeURIComponent(o.id)}/graph`;
  let rev = o.rev, saved = o.plan(), dead = false, beaconed = false, timer = 0, running: Promise<void> | null = null, sending: Plan | null = null;
  const body = (plan: Plan) => ({ graph: { ...plan, viewport: o.view() }, rev });
  const dirty = () => !dead && o.plan() !== saved;

  /** Sends until nothing is left to send. */
  async function send() {
    while (dirty()) {
      const plan = o.plan();
      sending = plan; o.onState("saving…");
      try {
        const r = await api<{ graph: { rev: number } }>(path, { method: "PUT", body: body(plan) });
        rev = r.graph.rev; saved = plan;
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) { dead = true; o.onState("not saved · reload"); o.onConflict(); }
        else { o.onState("not saved"); toast({ message: "Could not save: " + (e instanceof Error ? e.message : "the server did not answer."), kind: "failed", ms: 4000 }); }
        return;
      } finally { sending = null; }
    }
    if (!dead) o.onState("saved");
  }
  const kick = () => (running ??= send().finally(() => { running = null; }));
  return {
    /** The plan changed: save about half a second after the last change (an Undo back to what is saved needs no save). */
    request() {
      if (dead) return;
      clearTimeout(timer);
      if (!dirty()) { if (!running) o.onState("saved"); return; }
      o.onState("saving…");
      timer = window.setTimeout(() => { timer = 0; void kick(); }, DELAY);
    },
    /** Save now what is waiting; resolves when it is on the server (or refused). Awaited before a project is left. */
    async flush() {
      clearTimeout(timer); timer = 0;
      while (running) await running;
      if (dirty()) await kick();
    },
    /** The tab is closing: send what is waiting so it outlives the page (a body over 64 KB is refused by the browser; the debounce has usually sent it long before). */
    beacon() {
      clearTimeout(timer); timer = 0;
      if (!dirty() || sending === o.plan()) return;
      beaconed = true;   // the new `rev` is not heard of: if this page is shown again (back-forward cache), it must load the project again
      fetch("/api/" + path, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body(o.plan())), keepalive: true }).catch(() => {});
    },
    isDead: () => dead,
    /** A save was sent as the page went: this page's `rev` is behind the server's. */
    beaconed: () => beaconed,
    pending: () => dirty() || !!running,
  };
}
export type Saver = ReturnType<typeof createSaver>;
