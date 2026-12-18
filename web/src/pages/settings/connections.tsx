// The Connections section: the check of the Ollama address, and the other runtimes. A connection is added, edited and removed at once, not
// through the page's Save. Its key is typed in the dialog, sent once, and never comes back: the server only says whether one is set.
import { useQueryClient } from "@tanstack/react-query";
import { TriangleAlertIcon } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/shared/confirm";
import { PasswordField, TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import { type Provider, useProviders } from "./models";
import type { Asking, Data } from "./rows";

export type Runtime = { id: string; kind: string; name: string; url: string; key: { set: boolean; source: string } };

const why = (e: unknown) => (e instanceof ApiError ? e.message : "Couldn't reach FlowlyStack. Check that it is running.");
const models = (p: Provider) => `${p.models.length} model${p.models.length === 1 ? "" : "s"}`;
const tone = (ok?: boolean) => (ok === undefined ? "" : ok ? "text-(--ok)" : "text-(--bad)");

export function CheckRow({ asking, describedBy }: { asking: Asking; describedBy: string }) {
  const { list } = useProviders(), p = list?.find((x) => x.id === "ollama"), busy = asking.who === "ollama";
  const text = !asking.shown ? "" : busy ? "Checking…" : p?.reachable ? `Connected to Ollama ${p.version} · ${models(p)}` : p?.error || "Could not check the connection.";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 @2xl:justify-end">
      <span role="status" className={cn("hint num max-w-90 empty:-me-3 [overflow-wrap:anywhere]", asking.shown && !busy && tone(!!p?.reachable))}>{text}</span>
      <Button variant="outline" size="sm" aria-describedby={describedBy} onClick={() => asking.ask("ollama")}>Check connection</Button>
    </div>
  );
}

// ---- other runtimes
const PRESETS = [
  { kind: "lmstudio", label: "LM Studio", name: "LM Studio", url: "http://127.0.0.1:1234/v1", hint: "Start the local server in LM Studio first. It lists the models you downloaded." },
  { kind: "llamacpp", label: "llama.cpp", name: "llama.cpp", url: "http://127.0.0.1:8080/v1", hint: "Start llama-server first. It serves the model it was started with." },
  { kind: "vllm", label: "vLLM", name: "vLLM", url: "http://127.0.0.1:8000/v1", hint: "Start vllm serve first. Add the key if you started it with one." },
  { kind: "jan", label: "Jan", name: "Jan", url: "http://127.0.0.1:1337/v1", hint: "Turn on Jan's local API server first." },
  { kind: "localai", label: "LocalAI", name: "LocalAI", url: "http://127.0.0.1:8080/v1", hint: "Start LocalAI first." },
  { kind: "custom", label: "Your own OpenAI-compatible endpoint", name: "", url: "", hint: "Any server that answers /models and /chat/completions: one you host, or a service such as OpenAI, Hugging Face or OpenRouter. Type the address the way the provider gives it (it usually ends in /v1), and the key if it needs one." },
];
const preset = (kind: string) => PRESETS.find((x) => x.kind === kind) ?? PRESETS[PRESETS.length - 1];
/** On this computer? An address that can't be read counts as such: there is nothing to warn about yet. */
function isLoopback(url: string) {
  try { const h = new URL(url).hostname; return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.endsWith(".localhost"); } catch { return true; }
}
const SETTINGS = ["settings"];

export function RuntimesRow({ data, asking }: { data: Data; asking: Asking }): [ReactNode, ReactNode] {
  const client = useQueryClient(), { list, failed } = useProviders(), [question, dialog] = useConfirm();
  const [form, setForm] = useState<{ open: boolean; edit?: Runtime; round: number }>({ open: false, round: 0 });
  const start = (edit?: Runtime) => setForm((f) => ({ open: true, edit, round: f.round + 1 }));
  /** The list changes at once; the rest of the settings (the default model may have gone back to Ollama) follows from the server. */
  const change = async (f: (all: Runtime[]) => Runtime[]) => {
    client.setQueryData<Data>(SETTINGS, (d) => d && { ...d, runtimes: f(d.runtimes) });
    await client.refetchQueries({ queryKey: SETTINGS });
  };
  const saved = async (r: Runtime, added: boolean) => {
    await change((all) => (added ? [...all, r] : all.map((x) => (x.id === r.id ? r : x))));
    setForm((f) => ({ ...f, open: false }));
    toast({ message: added ? "Connection added." : "Connection saved." });
    asking.ask(r.id);
  };
  const remove = (r: Runtime) => {
    const isDefault = (data.sections.assistant.default as { provider: string }).provider === r.id;
    question({
      title: `Remove ${r.name}?`, confirm: "Remove",
      message: `Its saved key is deleted too.${isDefault ? " The Assistant's default model uses this connection, so the default goes back to the built-in one (Ollama)." : ""} Conversations that used it stay as they are.`,
      run: async () => {
        try { await api(`settings/runtimes/${r.id}`, { method: "DELETE" }); } catch (e) { toast({ kind: "failed", message: `Could not remove: ${why(e)}` }); return; }
        await change((all) => all.filter((x) => x.id !== r.id));
        toast({ message: "Connection removed." });
        asking.ask("");
        return document.getElementById("set-title");   // the card is gone (S2)
      },
    });
  };
  const status = (r: Runtime): [string, boolean?] => {
    if (asking.who === r.id) return ["Checking…"];
    if (failed) return ["Could not check the connection.", false];
    if (!list) return ["Looking…"];
    const p = list.find((x) => x.id === r.id);
    return !p ? [""] : p.reachable ? [`Connected · ${models(p)}`, true] : [p.error || "Could not connect.", false];
  };
  return [
    <div key="c">
      <Button variant="outline" size="sm" onClick={() => start()}>Add connection</Button>
      <RuntimeDialog key={form.round} open={form.open} edit={form.edit} close={() => setForm((f) => ({ ...f, open: false }))} saved={saved} />
      {dialog}
    </div>,
    data.runtimes.length ? (
      <ul key="b" aria-label="Other runtimes" className="grid gap-3">
        {data.runtimes.map((r) => {
          const p = list?.find((x) => x.id === r.id), remote = p ? p.kind === "remote" : !isLoopback(r.url), [text, ok] = status(r), name = `rt-${r.id}`;
          return (
            <li key={r.id} data-rt={r.id} className="grid gap-2 rounded-xl border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <strong id={name} className="font-medium text-[15px] [overflow-wrap:anywhere]">{r.name}</strong>
                <Badge data-tone="plain">{r.kind === "custom" ? "Own endpoint" : preset(r.kind).label}</Badge>
                <Badge data-tone="plain">{remote ? "Remote" : "Local"}</Badge>
                {r.key.set && <Badge data-tone="plain">Key set</Badge>}
              </div>
              <code className="justify-self-start rounded-md bg-(--sunken) px-2 py-0.5 font-mono text-sm [overflow-wrap:anywhere]">{r.url}</code>
              <p role="status" className={cn("hint num min-h-5.25 [overflow-wrap:anywhere]", tone(ok))}>{text}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" aria-describedby={name} onClick={() => asking.ask(r.id)}>Check</Button>
                <Button variant="outline" size="sm" aria-describedby={name} onClick={() => start(r)}>Edit</Button>
                <Button variant="destructive-outline" size="sm" aria-describedby={name} onClick={() => remove(r)}>Remove</Button>
              </div>
            </li>
          );
        })}
      </ul>
    ) : null,
  ];
}

/** Add and Edit. Only Add has the list of kinds: it fills in the name and the address, but never over something that was typed. */
function RuntimeDialog({ open, edit, close, saved }: { open: boolean; edit?: Runtime; close: () => void; saved: (r: Runtime, added: boolean) => Promise<void> }) {
  const first = edit ?? PRESETS[0], hasKey = !!edit?.key.set, id = useId();
  const [kind, setKind] = useState(first.kind), [name, setName] = useState(first.name), [url, setUrl] = useState(first.url);
  const [key, setKey] = useState(""), [noKey, setNoKey] = useState(false), [error, setError] = useState("");
  const nameField = useRef<HTMLInputElement>(null), urlField = useRef<HTMLInputElement>(null), keyField = useRef<HTMLInputElement>(null);
  const refuse = (reason: string, el: HTMLInputElement | null) => { setError(reason); el?.focus(); el?.select(); };
  const choose = (next: string) => {
    const was = preset(kind), now = preset(next);
    if (!name.trim() || name === was.name) setName(now.name);
    if (!url.trim() || url === was.url) setUrl(now.url);
    setKind(next);
  };
  const submit = async () => {
    if (!name.trim()) return refuse("Give the connection a name.", nameField.current);
    if (!url.trim()) return refuse("Type the address.", urlField.current);
    const body = { name: name.trim(), url: url.trim(), ...(key.trim() ? { key: key.trim() } : noKey ? { key: null } : {}) };
    try {
      await saved(await api<Runtime>(edit ? `settings/runtimes/${edit.id}` : "settings/runtimes", edit ? { method: "PUT", body } : { method: "POST", body: { kind, ...body } }), !edit);
    } catch (e) {   // the server's own words; the field they are about is selected, and everything typed stays (S6)
      const reason = why(e), known = e instanceof ApiError && e.status === 400;
      refuse(reason, !known ? null : /^a key /.test(reason) ? keyField.current : /address/.test(reason) ? urlField.current : /name/.test(reason) ? nameField.current : null);
    }
  };
  const openly = (key.trim() || (hasKey && !noKey)) && /^http:\/\//i.test(url.trim()) && !isLoopback(url.trim());
  return (
    <FormDialog open={open} onCancel={close} onGone={() => setKey("")} title={edit ? `Edit ${edit.name}` : "Add connection"} confirm="Save" submit={submit} error={error}>
      <div className="grid gap-1.5">
        {!edit && (
          <>
            <span id={`${id}-kind`} className="font-medium text-sm">Runtime</span>
            <Select value={kind} onValueChange={(v) => { if (v) choose(v); }} items={PRESETS.map((x) => ({ value: x.kind, label: x.label }))}>
              <SelectTrigger aria-labelledby={`${id}-kind`} aria-describedby={`${id}-hint`}><SelectValue /></SelectTrigger>
              <SelectPopup>{PRESETS.map((x) => <SelectItem key={x.kind} value={x.kind}>{x.label}</SelectItem>)}</SelectPopup>
            </Select>
          </>
        )}
        <p id={`${id}-hint`} className="hint">{preset(kind).hint}</p>
      </div>
      <TextField inputRef={nameField} autoFocus label="Name" maxLength={60} autoComplete="off" placeholder="For example Hugging Face" value={name} onChange={(e) => setName(e.target.value)} />
      <TextField inputRef={urlField} label="Address" autoComplete="off" placeholder="http://127.0.0.1:1234/v1" value={url} onChange={(e) => setUrl(e.target.value)} />
      <PasswordField
        inputRef={keyField} label="Key (optional)" what="key" autoComplete="new-password" maxLength={undefined} value={key} onChange={(e) => setKey(e.target.value)}
        placeholder={hasKey ? "A key is set. Type a new one to replace it." : "Leave empty if the server needs none"}
      />
      {hasKey && <label className="flex items-center gap-2 justify-self-start font-medium text-sm"><Checkbox checked={noKey} onCheckedChange={setNoKey} />Remove the saved key</label>}
      {openly && <p role="status" className="flex items-start gap-2 rounded-lg bg-(--warn-bg) px-3.5 py-2.5 font-medium text-(--warn) text-sm"><TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />This address is not on this computer and starts with http://, so the key would travel unencrypted. Use https:// if the server offers it.</p>}
    </FormDialog>
  );
}
