// Sample content (../backend/samples.py): a few example prompts, a project plan and short documents. Added only after a question that says
// what is added, removed in one step to the Trash. Settings > General and ⌘K both ask here; shell/samples-dialog.tsx draws the question.
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api } from "./api";
import { go } from "./leave";
import { toast } from "./toast";
import { refreshTrash } from "./trash";

type Counts = { studio: number; linkshell: number; collections: number };
export type SamplesState = { state: string; can_offer: boolean; will_add: Counts & { documents: number }; present: Counts; kept: number; tag: string };
export const SAMPLES = ["samples"];

/** Read once when the app starts, as before, so ⌘K knows which of the two actions to offer. */
export const useSamples = () => useQuery({ queryKey: SAMPLES, queryFn: () => api<SamplesState>("samples"), staleTime: Infinity });
export const hasSamples = (s?: SamplesState) => !!s && s.present.studio + s.present.linkshell + s.present.collections > 0;

/** "No thanks": the server remembers it, and its answer says the offer is over. Nothing is added or removed, so there is no question. */
export async function dismissSamples(client: QueryClient) {
  try { client.setQueryData(SAMPLES, await api<SamplesState>("samples/dismiss", { method: "POST" })); } catch { /* the card stays until the next try, as today */ }
}

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const list = (w: Counts & { documents: number }) => `${plural(w.studio, "Studio prompt")}, ${plural(w.linkshell, "Linkshell project")} and ${plural(w.collections, "collection")} with ${plural(w.documents, "short document")}`;
/** The line under the row text while samples are there. */
export const samplesLine = (s: SamplesState) => `Added: ${list({ ...s.present, documents: s.will_add.documents })}${s.kept ? `; ${plural(s.kept, "item")} you changed will be kept` : ""}.`;

type Question = { open: boolean; title: string; message: string; confirm: string; danger: boolean; run: () => Promise<void> };
let question: Question = { open: false, title: "", message: "", confirm: "", danger: false, run: async () => {} };
const listeners = new Set<() => void>();
const show = (q: Question) => { question = q; listeners.forEach((f) => f()); };
export const useSamplesQuestion = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => question);
export const closeSamplesQuestion = () => show({ ...question, open: false });

export function askAddSamples(client: QueryClient) {
  const s = client.getQueryData<SamplesState>(SAMPLES), tag = s?.tag ?? "Sample";
  show({
    open: true, danger: false, title: "Add sample content?", confirm: "Add samples",
    message: `This adds ${list(s?.will_add ?? { studio: 4, linkshell: 1, collections: 1, documents: 3 })}, all tagged ${tag}. They are stored on this computer and work offline. Adding them sends nothing anywhere (if you index the documents for search, their text goes to your embedding model like any other document). You can remove them again in one step under Settings > General.`,
    run: async () => {
      try {
        const r = await api<{ added: boolean }>("samples/add", { method: "POST" });
        toast({ message: r.added ? "Sample content added." : "Sample content is already there.", action: "Open Studio", onAction: () => go("#/studio") });
      } catch (e) { toast({ kind: "failed", message: `Could not add the samples: ${(e as Error).message}` }); }
      await client.refetchQueries({ queryKey: SAMPLES });
    },
  });
}

export function askRemoveSamples(client: QueryClient) {
  const tag = client.getQueryData<SamplesState>(SAMPLES)?.tag ?? "Sample";
  show({
    open: true, danger: true, title: "Remove sample content?", confirm: "Remove samples",
    message: `This moves the sample prompts, project and collection that are still tagged ${tag} to the Trash, where you can restore them for 30 days. Anything you already deleted is skipped, and anything where you removed the ${tag} tag is kept.`,
    run: async () => {
      try {
        const r = await api<{ removed: Counts; kept: number }>("samples/remove", { method: "POST" }), n = r.removed.studio + r.removed.linkshell + r.removed.collections;
        toast(n
          ? { message: `Moved to the Trash: ${plural(r.removed.studio, "prompt")}, ${plural(r.removed.linkshell, "project")}, ${plural(r.removed.collections, "collection")}.${r.kept ? ` Kept ${r.kept} you changed.` : ""}`, action: "Open Trash", onAction: () => go("#/trash") }
          : { message: "No sample content to remove.", kind: "info" });
      } catch (e) { toast({ kind: "failed", message: `Could not remove the samples: ${(e as Error).message}` }); }
      await Promise.all([client.refetchQueries({ queryKey: SAMPLES }), refreshTrash(client)]);
    },
  });
}
