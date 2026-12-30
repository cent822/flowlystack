// The two model choices: the Assistant's default model (from every connection) and the embedding model (Ollama only). Both lists come from
// the server. Asking for the first one makes the server ask every connection, with its key, so only Connections and Assistant use it.
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { CopyButton } from "@/shared/copy-button";

export type Provider = { id: string; label: string; kind: "local" | "remote"; reachable: boolean; version: string; models: string[]; error: string };
export const PROVIDERS = ["providers"], SETUP = ["collections", "setup"];
/** Asked each time the section opens. `list` is missing until the first answer, and after a failed one. */
export function useProviders() {
  const q = useQuery({ queryKey: PROVIDERS, queryFn: () => api<{ providers: Provider[] }>("assistant/providers") });
  return { list: q.isError ? undefined : q.data?.providers, failed: q.isError };
}

const BOX = "grid w-full max-w-90 gap-2 @2xl:w-90";
type Choice = { value: string; label: string };
function Choose({ id, describedBy, value, options, pick }: { id: string; describedBy: string; value: string; options: Choice[]; pick: (value: string) => void }) {
  return (
    <Select value={value} onValueChange={(v) => { if (v !== null) pick(v); }} items={options}>
      <SelectTrigger aria-labelledby={`${id}-name`} aria-describedby={describedBy} className="min-w-0"><SelectValue className="min-w-0" /></SelectTrigger>
      <SelectPopup>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectPopup>
    </Select>
  );
}

// ---- the default model: a list of what the connections have, or a field for the name when none can be reached
/** A connection and a model as one value. As JSON, because a model's name may hold any character. */
const pair = (provider: string, model: string) => JSON.stringify([provider, model]);

export function ModelRow({ id, describedBy, provider, model, pick }: { id: string; describedBy: string; provider: string; model: string; pick: (provider: string, model: string) => void }) {
  const { list, failed } = useProviders(), [typing, setTyping] = useState(false);
  const here = (list ?? []).filter((p) => p.reachable);
  if (here.length && !typing) {   // an answer that comes while the name is being typed waits until the field is left
    const options = here.flatMap((p) => p.models.map((m) => ({ value: pair(p.id, m), label: `${m} · ${p.label}` }))), now = pair(provider, model);
    if (!options.some((o) => o.value === now)) options.unshift({ value: now, label: `${model} · not installed` });
    return <div className={BOX}><Choose id={id} describedBy={describedBy} value={now} options={options} pick={(v) => { const [p, m] = JSON.parse(v) as [string, string]; pick(p, m); }} /></div>;
  }
  return (
    <div className={BOX}>
      <Input
        data-field="" aria-labelledby={`${id}-name`} aria-describedby={`${describedBy} ${id}-list`} value={model} spellCheck={false} autoComplete="off"
        onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onChange={(e) => pick(provider, e.target.value)}
      />
      <div id={`${id}-list`} role="status" className="hint grid gap-1 [overflow-wrap:anywhere]">
        {list || failed ? !here.length && <p>No connection can be reached, so type the model name.</p> : <p>Looking for installed models…</p>}
        {list?.map((p) => !p.reachable && p.error && <p key={p.id}>{p.error}</p>)}
      </div>
    </div>
  );
}

// ---- the embedding model: what Ollama has with "embed" in its name (or every model), where Ollama runs, and the command to get one
type Setup = {
  ollama: { reachable: boolean; error: string; kind?: "local" | "remote"; host?: string };
  models: string[]; all_models: string[] | null; chosen: string; chosen_installed: boolean; pull_command: string; error: string;
};

export function EmbedRow({ id, describedBy, model, pick }: { id: string; describedBy: string; model: string; pick: (model: string) => void }) {
  const client = useQueryClient(), [all, setAll] = useState(false), [asking, setAsking] = useState(false);
  const q = useQuery({ queryKey: [...SETUP, all], queryFn: () => api<Setup>(`collections/setup${all ? "?show_all=true" : ""}`), placeholderData: keepPreviousData });
  const refresh = async () => { setAsking(true); await q.refetch(); setAsking(false); };
  const st = q.isError ? undefined : q.data;
  if (!st && !q.isError) return <div className={BOX}><p role="status" className="hint">Looking for installed models…</p></div>;

  const reachable = !!st?.ollama.reachable, names = [...((all && st?.all_models) || st?.models || [])];
  const seen = client.getQueryData<Setup>([...SETUP, true])?.all_models ?? [];   // a model picked from the whole list is still installed when the list is short again
  const installed = !reachable || names.includes(model) || seen.includes(model) || (st?.chosen === model && st.chosen_installed);   // out of reach: not known, so nothing is claimed
  if (model && !names.includes(model)) names.unshift(model);
  const options = [{ value: "", label: "None chosen yet" }, ...names.map((m) => ({ value: m, label: m === model && !installed ? `${m} · not installed` : m }))];
  const where = st?.ollama.kind ? `${st.ollama.kind === "local" ? "Local" : "Remote"} (${st.ollama.host})` : "";
  let status: ReactNode, bad = true;
  if (!st) status = "Could not read the installed models. Press Refresh to try again.";
  else if (!reachable) status = `${st.ollama.error || "Ollama can't be reached."} Check the address in Connections.`;
  else if (st.error) status = st.error;
  else { bad = false; status = !st.models.length && !all ? `No embedding model is installed${where && ` on ${where}`}. Get one with the command below, then press Refresh.` : `Ollama${where && ` · ${where}`}`; }
  return (
    <div className={BOX}>
      <Choose id={id} describedBy={describedBy} value={model} options={options} pick={pick} />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setAll(!all)}>{all ? "Show embedding models only" : "Show all installed models"}</Button>
        <Button variant="outline" size="sm" loading={asking} onClick={refresh}>Refresh</Button>
      </div>
      <p role="status" className={`hint [overflow-wrap:anywhere] ${bad ? "text-(--bad)" : ""}`}>{status}</p>
      {st && (
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-md bg-(--sunken) px-2 py-0.5 font-mono text-sm [overflow-wrap:anywhere]">{st.pull_command}</code>
          <CopyButton text={st.pull_command} />
        </div>
      )}
    </div>
  );
}
