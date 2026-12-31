// The setup card: Ollama answers, an embedding model is installed, one is chosen. It blocks nothing, and is gone once all three are done.
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheckIcon, CircleIcon, RotateCwIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CopyButton } from "@/shared/copy-button";
import { Failed } from "@/shared/page";

type Setup = {
  ollama: { host?: string; error?: string }; models: string[]; all_models: string[] | null; chosen: string; chosen_installed: boolean; pull_command: string;
  steps: { ollama: boolean; model_installed: boolean };
};

function Step({ done, title, children }: { done: boolean; title: string; children?: ReactNode }) {
  const Icon = done ? CircleCheckIcon : CircleIcon;
  return (
    <li data-done={done} className="grid grid-cols-[20px_minmax(0,1fr)] gap-2.5">
      <Icon role="img" aria-label={done ? "Done" : "To do"} className={done ? "mt-0.5 size-5 text-(--ok)" : "mt-0.5 size-5 text-(--soft)"} strokeWidth={1.75} />
      <div className="grid justify-items-start gap-2">
        <strong className="font-semibold [overflow-wrap:anywhere]">{title}</strong>
        {children}
      </div>
    </li>
  );
}

let allShown = false;   // "Show all models" stays for this visit of the app

export function SetupCard({ chosen }: { chosen: () => void }) {
  const client = useQueryClient(), [all, setAll] = useState(allShown);
  const q = useQuery({ queryKey: ["collections", "setup", all], queryFn: () => api<Setup>(`collections/setup${all ? "?show_all=true" : ""}`), placeholderData: keepPreviousData });
  const d = q.data;
  if (q.isError && !d) return <Failed retry={() => q.refetch()}>Couldn't check the setup.</Failed>;   // S6-R4
  if (!d) return null;
  const ollama = d.steps.ollama, installed = d.steps.model_installed, ready = !!d.chosen && d.chosen_installed;
  if (ollama && installed && ready) return null;
  const host = d.ollama.host ? ` at ${d.ollama.host}` : "", names = (all ? d.all_models : d.models) ?? [];
  const choose = async (model: string) => {
    try {
      await api("settings/knowledge", { method: "PUT", body: { embedding_model: model } });
      toast({ message: `Using ${model}. Indexing starts now.` });
    } catch (e) { toast({ kind: "failed", message: "Could not save the model: " + (e as Error).message }); }
    client.invalidateQueries({ queryKey: ["settings"] });
    await q.refetch();
    chosen();
  };
  const items = [{ value: null as string | null, label: "Choose a model…" }, ...names.map((m) => ({ value: m as string | null, label: m }))];
  return (
    <section aria-label="Set up" className="panel grid gap-4 p-4">
      <div className="grid gap-1">
        <h2 className="font-semibold text-[17px] leading-[1.35]">Get ready to search your documents</h2>
        <p className="hint">You can add documents right away. They wait until a model is chosen, then indexing starts on its own.</p>
      </div>
      <ol className="grid gap-4">
        <Step done={ollama} title={ollama ? `Ollama is running${host}` : `Ollama is not reachable${host}`}>
          {!ollama && <p className="hint">{d.ollama.error || "Start Ollama, or check its address in"} <a href="#/settings/connections" className="text-(--link) underline">Connections</a>.</p>}
        </Step>
        <Step done={installed} title={installed ? "An embedding model is installed" : "Install an embedding model"}>
          {!installed && (
            <>
              <p className="hint">Run this in your terminal, then press Check again:</p>
              <div className="flex flex-wrap items-center gap-2"><code className="rounded-md bg-(--sunken) px-2.5 py-1 text-sm">{d.pull_command}</code><CopyButton text={d.pull_command} /></div>
            </>
          )}
        </Step>
        <Step done={ready} title={ready ? `Using ${d.chosen}` : "Choose the embedding model"}>
          {!ready && (
            <>
              <p className="hint">One model serves every collection. {d.chosen && !d.chosen_installed && <span className="text-(--bad)">{d.chosen} is chosen but not installed.</span>}</p>
              <div className="flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
                <Select items={items} value={names.includes(d.chosen) ? d.chosen : null} onValueChange={(v) => { if (v) choose(v as string); }} disabled={!names.length}>
                  <SelectTrigger aria-label="Embedding model" className="min-h-8 w-auto min-w-55"><SelectValue /></SelectTrigger>
                  <SelectPopup alignItemWithTrigger={false}>{items.map((m) => <SelectItem key={m.value ?? ""} value={m.value}>{m.label}</SelectItem>)}</SelectPopup>
                </Select>
                <Button variant="outline" aria-pressed={all} onClick={() => { allShown = !all; setAll(!all); }}>{all ? "Embedding models only" : "Show all models"}</Button>
              </div>
            </>
          )}
        </Step>
      </ol>
      <Button variant="outline" className="justify-self-start" loading={q.isFetching} onClick={() => q.refetch()}><RotateCwIcon />Check again</Button>
    </section>
  );
}
