// Build with a local model, the dialog (step 5b). TEXT GOES TO A MODEL ONLY WHEN START IS PRESSED, to the model picked here, and this dialog says first what goes: how many items, about how many characters,
// how many will be cut, which model and where it runs (this computer or a remote machine). The numbers come from `kgraph/extract/preview`, which calls no model, 200 ms after the last change; Start is refused
// until they are there and there is something to read, and it carries them back as `expect` (the server refuses with 409 if what would be sent has changed since). Today's words and rules: home.js `buildDialog()`.
import { useEffect, useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { FormDialog } from "@/shared/form-dialog";
import type { Snapshot } from "./data";

export type Provider = { id: string; label: string; kind: string; reachable: boolean; models: string[] };
export type Providers = { providers: Provider[]; default?: { provider?: string; model?: string } };
type Preview = { items: number; chars: number; clipped: number; cut_at: number; model: string; host: string; local: boolean; skipped_covered: number; capped: number };
export const fmt = (n: number) => Number(n || 0).toLocaleString("en-US");

type Look = { kind: "looking" } | { kind: "none" } | { kind: "counting" } | { kind: "ok"; pv: Preview } | { kind: "error"; message: string };

const scopeBody = (scope: string, skip: boolean) => scope === "uncovered" ? { kind: "uncovered" } : scope.startsWith("src:") ? { kind: "source", source: scope.slice(4), skip_covered: skip } : { kind: "collection", collection: scope.slice(4), skip_covered: skip };
const first = (list: Provider[], d?: Providers["default"]) => { const p = list.find((x) => x.id === "ollama") ?? list[0]; return p ? { prov: p.id, model: d?.provider === p.id && p.models.includes(d.model ?? "") ? d.model! : p.models[0] ?? "" } : { prov: "", model: "" }; };

export function BuildDialog({ open, provs, snap, onClose, onStarted }: { open: boolean; provs: Providers | null; snap: Snapshot; onClose: () => void; onStarted: () => void }) {
  const list = (provs?.providers ?? []).filter((p) => p.reachable && p.models.length), cols = snap.nodes.filter((n) => n.t === "collection");
  const [scope, setScope] = useState("uncovered"), [skip, setSkip] = useState(true), [prov, setProv] = useState(""), [model, setModel] = useState(""), [look, setLook] = useState<Look>({ kind: "looking" }), [error, setError] = useState("");
  const token = useRef(0);
  useEffect(() => {   // each time it opens: Ollama first, else the first runtime that answers, with its default model
    if (!open) return;
    const s = first(list, provs?.default);
    setScope("uncovered"); setSkip(true); setProv(s.prov); setModel(s.model); setError(""); setLook(list.length ? { kind: "looking" } : { kind: "none" });
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps -- the lists come with the open
  useEffect(() => {   // the preview, asked 200 ms after the last change; it calls no model
    if (!open || !list.length || !prov || !model) return;
    const mine = ++token.current;
    setLook({ kind: "counting" });
    const t = setTimeout(async () => {
      try { const pv = await api<Preview>("kgraph/extract/preview", { method: "POST", body: { scope: scopeBody(scope, skip), provider: prov, model } }); if (mine === token.current) setLook({ kind: "ok", pv }); }
      catch (e) { if (mine === token.current) setLook({ kind: "error", message: e instanceof Error ? e.message : String(e) }); }
    }, 200);
    return () => clearTimeout(t);
  }, [open, scope, skip, prov, model]);   // eslint-disable-line react-hooks/exhaustive-deps
  const models = list.find((p) => p.id === prov)?.models ?? [];
  const submit = async () => {
    if (look.kind !== "ok") { setError("Wait for the numbers above, or fix the choice."); return; }
    if (!look.pv.items) { setError("There is nothing to read with this choice."); return; }
    setError("");
    try { await api("kgraph/extract/start", { method: "POST", body: { scope: scopeBody(scope, skip), provider: prov, model, expect: { items: look.pv.items, chars: look.pv.chars } } }); }
    catch (e) { toast({ message: e instanceof Error ? e.message : String(e), kind: "failed", ms: 7000 }); onClose(); return; }
    onClose(); onStarted();
  };
  const scopes = [{ value: "uncovered", label: "Items no run has read yet" }, { value: "src:library", label: "All Library prompts" }, { value: "src:studio", label: "All Studio prompts" }, { value: "src:documents", label: "All documents" }, ...cols.map((c) => ({ value: "col:" + c.id, label: "Collection: " + c.n }))];
  const provItems = (provs?.providers ?? []).map((p) => ({ value: p.id, label: `${p.label}${p.kind === "remote" ? " (remote)" : ""}${p.reachable ? (p.models.length ? "" : " (no chat models)") : " (not reachable)"}`, off: !(p.reachable && p.models.length) }));
  const line = look.kind === "none" ? "No runtime with a chat model is reachable. Start Ollama (or add a connection in Settings), then open this again."
    : look.kind === "looking" ? "Looking…" : look.kind === "counting" ? "Counting…" : look.kind === "error" ? look.message
    : look.pv.items ? null : `Nothing to read with this choice${look.pv.skipped_covered ? ` (${fmt(look.pv.skipped_covered)} were already read)` : ""}.`;
  const pv = look.kind === "ok" && look.pv.items ? look.pv : null;
  return (
    <FormDialog
      open={open} onCancel={onClose} title="Build with a local model" confirm="Start" wide submit={submit} error={error}
      intro="FlowlyStack sends the text of the items below to the model you pick, only when you press Start. Nothing is sent before that. Each item goes on its own, between dashed lines, with a fixed instruction; the item's text is treated as data. The answer must name a quote from the item for every entity and link, and FlowlyStack checks the quote is really there: invented ones are rejected and counted. Smaller models give noisier entities; the check keeps them sourced, not necessarily right."
    >
      <div className="grid gap-1.5">
        <span className="font-medium text-sm" aria-hidden="true">What to read</span>
        <Select items={scopes} value={scope} onValueChange={(v) => setScope((v as string) ?? "uncovered")}>
          <SelectTrigger aria-label="What to read" size="lg" data-scope=""><SelectValue /></SelectTrigger>
          <SelectPopup alignItemWithTrigger={false}>{scopes.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectPopup>
        </Select>
      </div>
      {scope !== "uncovered" && (
        <label className="flex cursor-pointer items-center gap-2 font-medium text-sm" data-skip-row="">
          <Checkbox checked={skip} onCheckedChange={(v) => setSkip(!!v)} data-skip="" /><span>Skip items a run already read</span>
        </label>
      )}
      <div className="grid gap-1.5">
        <span className="font-medium text-sm" aria-hidden="true">Runtime</span>
        <Select items={provItems} value={prov} onValueChange={(v) => { const id = (v as string) ?? ""; setProv(id); setModel(first(list.filter((p) => p.id === id), provs?.default).model); }}>
          <SelectTrigger aria-label="Runtime" size="lg" data-prov=""><SelectValue /></SelectTrigger>
          <SelectPopup alignItemWithTrigger={false}>{provItems.map((i) => <SelectItem key={i.value} value={i.value} disabled={i.off}>{i.label}</SelectItem>)}</SelectPopup>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <span className="font-medium text-sm" aria-hidden="true">Model</span>
        <Select items={models.map((m) => ({ value: m, label: m }))} value={model} onValueChange={(v) => setModel((v as string) ?? "")}>
          <SelectTrigger aria-label="Model" size="lg" data-model=""><SelectValue /></SelectTrigger>
          <SelectPopup alignItemWithTrigger={false}>{models.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectPopup>
        </Select>
      </div>
      <p role="status" aria-live="polite" data-send="" className="min-h-[3.2em] font-medium text-[14px] leading-[1.5]">
        {pv ? <>Will send <b>{fmt(pv.items)}</b> item{pv.items === 1 ? "" : "s"}, about <b>{fmt(pv.chars)}</b> characters in all{pv.clipped ? ` (${fmt(pv.clipped)} longer than ${fmt(pv.cut_at)} characters will be cut)` : ""}, to <b>{pv.model}</b> at <b>{pv.host}</b> ({pv.local ? "this computer" : "a remote machine"}).{pv.skipped_covered ? ` ${fmt(pv.skipped_covered)} already read are skipped.` : ""}{pv.capped ? ` ${fmt(pv.capped)} more match; a run reads at most 500.` : ""}</> : line}
      </p>
    </FormDialog>
  );
}
