// What indexing is doing: one strip with a word and, where there is something to do, a button. My prompts has its own card instead.
import { CircleAlertIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { type Index, plural } from "./data";

const LOOK = { info: [InfoIcon, "bg-(--inf-bg) [&>svg]:text-(--inf)"], warn: [TriangleAlertIcon, "bg-(--warn-bg) [&>svg]:text-(--warn)"], bad: [CircleAlertIcon, "bg-(--bad-bg) [&>svg]:text-(--bad)"] } as const;
export function Strip({ tone = "info", action, children }: { tone?: keyof typeof LOOK; action?: ReactNode; children: ReactNode }) {
  const [Icon, look] = LOOK[tone];
  return (
    <div data-strip="" className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-3.5 py-2.5 font-medium text-sm ${look}`}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <div className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]">{children}</div>
      {action}
    </div>
  );
}

const Knowledge = () => <a href="#/settings/knowledge" className="text-(--link) underline">Settings &gt; Knowledge</a>;

/** `changed` runs after a button, so that the page asks again at once. */
export function IndexStrip({ index: i, mine, documents, changed }: { index: Index; mine: boolean; documents: number; changed: () => unknown }) {
  const send = async (path: string, body?: unknown) => {
    try { await api("collections/index/" + path, { method: "POST", body }); } catch (e) { toast({ kind: "failed", message: (e as Error).message }); }
    await changed();
  };
  const button = (label: string, path: string, body?: unknown, disabled?: boolean) => <Button variant="outline" size="sm" disabled={disabled} onClick={() => send(path, body)}>{label}</Button>;
  if (mine) return <PromptsCard i={i} button={button} />;
  const p = i.progress ?? {};
  if (i.state === "running") {
    if (!p.docs_total) return null;
    return (
      <Strip action={button("Cancel", "cancel")}>
        Indexing {plural(p.docs_total, "document")}{p.docs_total > 1 && ` · now ${Math.min(p.docs_total, (p.docs_done ?? 0) + 1)} of ${p.docs_total}`}{p.current && ` · ${p.current}`}
      </Strip>
    );
  }
  if (i.state === "needs_rebuild") return <Strip tone="warn">The embedding model changed. Search stays keyword-only until everything is indexed again (<Knowledge />).</Strip>;
  if (i.state === "waiting_model") return documents ? <Strip>Documents wait until an embedding model is chosen. Choose one in <Knowledge /> or on the <a href="#/collections" className="text-(--link) underline">Collections page</a>.</Strip> : null;
  if (i.state === "cancelled") return <Strip action={button("Resume", "resume")}>Indexing was cancelled.</Strip>;
  if (i.state === "off" && (i.vector_pending || i.keyword_pending)) return <Strip action={button("Index now", "resume")}>Automatic indexing is off (<Knowledge />). {plural(i.vector_pending ?? 0, "item")} waiting.</Strip>;
  if (i.state === "error") return <Strip tone="bad" action={button("Try now", "resume")}>{i.error || "Indexing hit a problem and will try again."}</Strip>;
  return null;
}

/** The Library and Studio get vectors on their own; the user can stop that, and they are then searched by keyword only. */
function PromptsCard({ i, button }: { i: Index; button: (label: string, path: string, body?: unknown, disabled?: boolean) => ReactNode }) {
  const m = i.prompts, model = <strong className="font-semibold">{i.model || "the embedding model"}</strong>;
  if (!m?.count) return <Strip>Save a prompt in the Library or Studio and it shows up here.</Strip>;
  if (!m.enabled) {
    return (
      <Strip action={button("Turn on auto-indexing", "prompts", { enabled: true }, !i.model)}>
        <strong className="block font-semibold">Auto-indexing is off for your prompts</strong>
        Keyword search still works. {i.model ? <>Turn it on to index {plural(m.count, "prompt")} with {model} and also search by meaning. The prompt text goes only to that model.</> : <>Choose an embedding model in <Knowledge /> first.</>}
      </Strip>
    );
  }
  const stop = button("Turn off auto-indexing", "prompts", { enabled: false });
  if (["running", "off", "cancelled", "error", "needs_rebuild", "waiting_model"].includes(i.state)) return <Strip action={stop}>Prompts are indexed automatically with the other documents. The prompt text goes only to {model}.</Strip>;
  return <Strip action={stop}>{m.pending ? `${plural(m.count - m.pending, "prompt")} of ${m.count.toLocaleString()} indexed.` : `${plural(m.count, "prompt")} indexed.`} New and changed prompts are added automatically. The prompt text goes only to {model}.</Strip>;
}
