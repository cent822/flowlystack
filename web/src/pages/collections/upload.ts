// The files waiting to be added, outside the page: leaving it stops nothing, and each file goes to the collection it was added to (S6-R6).
// Each collection has its own queue. Files added while it is working wait their turn and are counted with the rest.
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { plural } from "./data";

type Queue = { waiting: File[]; total: number; done: number; now: string; dup: number; bad: string[] };
const queues = new Map<string, Queue>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());

/** "Adding 2 of 4: name" while files go to this collection, else "". */
export function useAdding(id: string) {
  return useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => {
    const q = queues.get(id);
    return q ? `Adding ${q.done + 1} of ${q.total}: ${q.now}` : "";
  });
}

/** `changed` runs after each file, so that what is on screen follows. */
export function addFiles(id: string, files: File[], changed: () => Promise<unknown>) {
  if (!files.length) return;
  const batch = [...files].reverse();   // the list shows the newest first: added last to first, a batch ends up in the order it was chosen
  const running = queues.get(id);
  if (running) { running.waiting.push(...batch); running.total += batch.length; tell(); return; }
  const q: Queue = { waiting: batch, total: batch.length, done: 0, now: batch[0].name, dup: 0, bad: [] };
  queues.set(id, q);
  work(id, q, changed);
}

async function work(id: string, q: Queue, changed: () => Promise<unknown>) {
  for (let file = q.waiting.shift(); file; file = q.waiting.shift()) {
    q.now = file.name;
    tell();
    try {
      const r = await api<{ duplicate: boolean }>(`collections/${encodeURIComponent(id)}/documents?name=${encodeURIComponent(file.name)}`, { method: "PUT", body: file });
      if (r.duplicate) q.dup++;
    } catch (e) { q.bad.push(`${file.name}: ${(e as Error).message}`); }
    await changed();
    q.done++;
  }
  queues.delete(id);
  tell();
  const { bad, dup, total } = q;
  toast(bad.length
    ? { kind: "failed", message: `Could not add ${bad[0]}${bad.length > 1 ? ` (and ${bad.length - 1} more)` : ""}` }
    : { message: `Added ${plural(total, "file")}${dup ? `; ${plural(dup, "file")} already stored, now also here` : ""}.` });
}
