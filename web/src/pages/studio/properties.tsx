// Properties: the user's own name and value pairs, edited in a dialog. Done writes them at once, without the text or the status. When that
// fails they stay on screen as an unsaved edit and Save tries again.
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Autocomplete, AutocompleteInput, AutocompleteItem, AutocompleteList, AutocompletePopup } from "@/components/ui/autocomplete";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { toast } from "@/lib/toast";
import type { Hands } from "@/shared/editor/editor";
import { FormDialog } from "@/shared/form-dialog";

export type Prop = { key: string; value: string };
type Row = Prop & { n: number };

export const sameProps = (a: Prop[], b: Prop[]) => JSON.stringify(a.map((p) => [p.key, p.value])) === JSON.stringify(b.map((p) => [p.key, p.value]));
/** A name as the server compares it (`property_id` in ../backend/promptstore.py). */
export const propertyId = (key: string) => key.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/^when_to_use(_it)?$/, "use_when");
/** The note is a property too (the server keeps it there), but it has its own window, Notes & pictures: this one neither lists nor accepts it. */
export const isNote = (p: Prop) => propertyId(p.key) === "note";
const KNOWN = ["purpose", "target", "use_when", "example"], RESERVED = ["title", "tags", "status"];

function refusal(rows: Prop[]) {
  const seen = new Set<string>();
  for (const { key, value } of rows) {
    const name = key.trim();
    if (!name && !value) continue;   // an empty row is just dropped
    if (!name) return "Give each property a name.";
    const id = propertyId(name);
    if (id === "note") return `“${name}” has its own window: use Notes & pictures.`;
    if (RESERVED.includes(id)) return `“${name}” is already in every export: title, tags and status are added for you.`;
    if (seen.has(id)) return `“${name}” appears twice.`;
    seen.add(id);
  }
  return "";
}

type Props = { path: string; hands: Hands; list: Prop[]; /** Keeps a list that could not be written; undefined forgets it. */ hold: (list: Prop[] | undefined) => void; wrote: () => void };

export function PropertiesButton({ path, hands, list, hold, wrote }: Props) {
  const [open, setOpen] = useState(false), [rows, setRows] = useState<Row[]>([]), [error, setError] = useState("");
  const key = useHotkeyLabel("details"), next = useRef(0), body = useRef<HTMLDivElement>(null), added = useRef(false);
  const row = (p: Prop = { key: "", value: "" }): Row => ({ ...p, n: next.current++ });
  const others = list.filter((p) => !isNote(p)), kept = list.filter(isNote);   // the note stays as it is; only the others are edited here
  const show = () => { setRows(others.length ? others.map(row) : [row()]); setError(""); setOpen(true); };
  const asked = useRef(show);
  asked.current = show;
  useEffect(() => {   // ⌘K "Edit prompt properties"
    const listen = () => asked.current();
    addEventListener("studio-properties", listen);
    return () => removeEventListener("studio-properties", listen);
  }, []);
  useEffect(() => {
    if (!added.current) return;
    added.current = false;
    [...(body.current?.querySelectorAll<HTMLInputElement>("input[aria-label='Property name']") ?? [])].at(-1)?.focus();
  }, [rows.length]);
  const put = (n: number, patch: Partial<Prop>) => { setError(""); setRows((all) => all.map((r) => (r.n === n ? { ...r, ...patch } : r))); };

  const done = async () => {
    const no = refusal(rows);
    if (no) { setError(no); return; }
    setOpen(false);
    const written = rows.map((r) => ({ key: r.key.trim(), value: r.value })).filter((r) => r.key);
    if (sameProps(written, others)) return;
    const all = [...written, ...kept];   // the server keeps the whole list, the note with it
    hold(all);
    try {
      const meta = await api<{ properties: Prop[]; note: string }>(path, { method: "PATCH", body: { properties: all } });
      hold(undefined);
      hands.wrote({ properties: meta.properties, note: meta.note });
      wrote();
      toast({ message: "Properties saved." });
    } catch (e) {
      hands.say(`Could not save the properties (${(e as Error).message}). Press Save to try again.`);
    }
  };

  return (
    <>
      <Button variant="outline" data-hotkey="details" title={`Properties (${key})`} onClick={show}>
        {others.length ? `Properties (${others.length})` : "Properties"}<Kbd aria-hidden="true">{key}</Kbd>
      </Button>
      <FormDialog
        open={open} title="Properties" confirm="Done" wide error={error}
        intro="Your own name and value pairs about this prompt. Each one is added to the header of a Markdown export. Names like purpose, target, use_when and example are also read by the Assistant. The note has its own window, Notes & pictures."
        onCancel={() => setOpen(false)} onGone={hands.toText} submit={() => { done(); }}
      >
        <div ref={body} className="grid gap-2">
          {rows.map((r) => (
            <div key={r.n} data-property="" className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
              <div className="max-sm:col-start-1">
                <Autocomplete items={KNOWN} value={r.key} onValueChange={(v) => put(r.n, { key: v })} openOnInputClick>
                  <AutocompleteInput
                    size="lg" aria-label="Property name" placeholder="Name" spellCheck={false} autoComplete="off"
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" || e.metaKey || e.ctrlKey) return;
                      e.preventDefault();   // Enter goes on to the value, it does not press Done
                      if (!e.currentTarget.getAttribute("aria-activedescendant")) e.currentTarget.closest("[data-property]")?.querySelector("textarea")?.focus();
                    }}
                  />
                  {KNOWN.some((name) => name.includes(r.key.toLowerCase())) && (   // a name of one's own: no empty box under it
                    <AutocompletePopup>
                      <AutocompleteList>{(name: string) => <AutocompleteItem key={name} value={name}>{name}</AutocompleteItem>}</AutocompleteList>
                    </AutocompletePopup>
                  )}
                </Autocomplete>
              </div>
              <Textarea
                aria-label="Property value" placeholder="Empty" spellCheck={false} rows={1} value={r.value} onChange={(e) => put(r.n, { value: e.target.value })}
                className="max-sm:order-last max-sm:col-span-2 [&>textarea]:max-h-40 [&>textarea]:min-h-9.5 sm:[&>textarea]:min-h-8.5"
              />
              <Button type="button" size="icon-sm" variant="ghost" className="mt-1 text-(--soft) hover:text-(--bad)" aria-label="Remove this property" title="Remove" onClick={() => { setError(""); setRows((all) => all.filter((x) => x.n !== r.n)); }}><Trash2Icon /></Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" className="justify-self-start" onClick={() => { added.current = true; setRows((all) => [...all, row()]); }}><PlusIcon />Add property</Button>
        </div>
      </FormDialog>
    </>
  );
}
