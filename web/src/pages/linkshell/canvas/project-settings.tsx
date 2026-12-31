// Project settings: the name, the default agent and the Properties (the user's own name and value pairs; each is added to the header of an export). Saves with PATCH linkshell/<id> and answers
// "Project settings saved."; the header and the breadcrumb follow the new name at once. The rows have their own rules (Studio's dialog is left alone): title, tags and status are reserved,
// no name twice, an empty row is dropped; Linkshell's names are purpose, stack, audience, repo, owner and target.
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Autocomplete, AutocompleteInput, AutocompleteItem, AutocompleteList, AutocompletePopup } from "@/components/ui/autocomplete";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { FormDialog } from "@/shared/form-dialog";
import { AGENTS, KNOWN_KEYS, cleanProps, refuseProps } from "./panel-edit.ts";
import type { Store } from "./store";
import type { Project, Prop } from "./types";

type Row = Prop & { n: number };

export function ProjectSettings({ store, project, open, onClose }: { store: Store; project: Project; open: boolean; onClose: () => void }) {
  const [name, setName] = useState(""), [agent, setAgent] = useState("claude"), [rows, setRows] = useState<Row[]>([]), [error, setError] = useState(""), next = useRef(0), shown = useRef(false), id = useId(), body = useRef<HTMLDivElement>(null), added = useRef(false);
  const row = (p: Prop = { key: "", value: "" }): Row => ({ ...p, n: next.current++ });
  if (open && !shown.current) {   // each time it opens it starts from what the project holds now
    shown.current = true;
    setName(project.name); setAgent(project.default_agent || "claude"); setRows((project.properties?.length ? project.properties : [{ key: "", value: "" }]).map(row)); setError("");
  }
  if (!open && shown.current) shown.current = false;
  const put = (n: number, patch: Partial<Prop>) => { setError(""); setRows((all) => all.map((r) => (r.n === n ? { ...r, ...patch } : r))); };
  const agents = [...new Set([project.default_agent || "claude", agent, ...AGENTS])];
  const save = async () => {
    if (!name.trim()) return setError("A project needs a name.");
    const no = refuseProps(rows);
    if (no) return setError(no);
    try {
      const m = await api<Project>(`linkshell/${encodeURIComponent(project.id)}`, { method: "PATCH", body: { name: name.trim(), default_agent: agent, properties: cleanProps(rows) } });
      store.setProject({ ...project, name: m.name ?? name.trim(), default_agent: m.default_agent ?? agent, properties: m.properties ?? cleanProps(rows) });
      store.say("Project settings saved.");
      toast({ message: "Project settings saved." });
      onClose();
    } catch (e) { setError(`Could not save the settings: ${e instanceof Error ? e.message : "the server did not answer."}`); }
  };
  return (
    <FormDialog open={open} wide title="Project settings" confirm="Save" error={error} onCancel={onClose} submit={save}>
      <label htmlFor={`${id}-name`} className="grid gap-1.5"><span className="font-medium text-sm">Name</span>
        <Input id={`${id}-name`} data-ps-name="" autoComplete="off" value={name} onChange={(e) => { setName(e.target.value); setError(""); }} /></label>
      <div className="grid gap-1.5"><span id={`${id}-ag`} className="font-medium text-sm">Default agent</span>
        <Select value={agent} onValueChange={(v) => { if (v) setAgent(v); }} items={agents.map((a) => ({ value: a, label: a }))}>
          <SelectTrigger data-ps-agent="" aria-labelledby={`${id}-ag`}><SelectValue /></SelectTrigger>
          <SelectPopup>{agents.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectPopup>
        </Select></div>
      <div className="grid gap-2">
        <span className="font-medium text-sm">Properties</span>
        <p className="hint">Your own notes about this project, as name and value pairs. Each one is added to the header of an export (Markdown and JSON).</p>
        <div ref={body} className="grid gap-2" data-properties="">
          {rows.map((r) => (
            <div key={r.n} data-property="" className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
              <div className="max-sm:col-start-1">
                <Autocomplete items={KNOWN_KEYS} value={r.key} onValueChange={(v) => put(r.n, { key: v })} openOnInputClick>
                  <AutocompleteInput
                    size="lg" aria-label="Property name" placeholder="Name" spellCheck={false} autoComplete="off"
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" || e.metaKey || e.ctrlKey) return;
                      e.preventDefault();   // Enter goes on to the value, it does not press Save
                      if (!e.currentTarget.getAttribute("aria-activedescendant")) e.currentTarget.closest("[data-property]")?.querySelector("textarea")?.focus();
                    }}
                  />
                  {KNOWN_KEYS.some((k) => k.includes(r.key.toLowerCase())) && (
                    <AutocompletePopup><AutocompleteList>{(k: string) => <AutocompleteItem key={k} value={k}>{k}</AutocompleteItem>}</AutocompleteList></AutocompletePopup>
                  )}
                </Autocomplete>
              </div>
              <Textarea aria-label="Property value" placeholder="Empty" spellCheck={false} rows={1} value={r.value} onChange={(e) => put(r.n, { value: e.target.value })}
                className="max-sm:order-last max-sm:col-span-2 [&>textarea]:max-h-40 [&>textarea]:min-h-9.5 sm:[&>textarea]:min-h-8.5" />
              <Button type="button" size="icon-sm" variant="ghost" className="mt-1 text-(--soft) hover:text-(--bad)" aria-label="Remove this property" title="Remove" onClick={() => { setError(""); setRows((all) => all.filter((x) => x.n !== r.n)); }}><Trash2Icon /></Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" className="justify-self-start" data-ps-add="" onClick={() => { added.current = true; setRows((all) => [...all, row()]); setTimeout(() => { [...(body.current?.querySelectorAll<HTMLInputElement>("input[aria-label='Property name']") ?? [])].at(-1)?.focus(); }, 0); }}><PlusIcon />Add property</Button>
        </div>
      </div>
    </FormDialog>
  );
}
