// The two actions that change an item (step 3): Tag (a Library or Studio prompt) and Add to collection (a document). Nothing happens without a press. They use the routes the items'
// own pages use, with today's words; a refusal keeps the dialog open with the reason and what was typed (L8-R12). After a change the picture is built again and loaded again.
import { useState } from "react";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import type { GNodeRow } from "./data";

/** "a, b ,a" -> ["a", "b"]: trimmed, no empty ones, no repeats. */
export const splitTags = (text: string) => [...new Set(text.split(",").map((x) => x.trim()).filter(Boolean))];
const base = (n: GNodeRow) => (n.t === "studio" ? "studio/" : "prompts/") + encodeURIComponent(n.id);

/** The current tags are read first; a failed read is a toast and no dialog. Returns them, or null. */
export async function readTags(n: GNodeRow): Promise<string[] | null> {
  try { return (await api<{ meta?: { tags?: string[] } }>(base(n))).meta?.tags || []; }
  catch (e) { toast({ message: "Could not read the tags: " + (e as Error).message, kind: "failed", ms: 5000 }); return null; }
}

export function TagDialog({ of, tags, open, close, saved }: { of: GNodeRow | undefined; tags: string[]; open: boolean; close: () => void; saved: () => Promise<unknown> | void }) {
  const [typed, setTyped] = useState<string>(), [error, setError] = useState("");
  const text = typed ?? tags.join(", ");
  const submit = async () => {
    const list = splitTags(text);
    setError("");
    try { await api(base(of!), { method: "PATCH", body: { tags: list } }); }
    catch (e) { setError("Could not save the tags: " + (e as Error).message); return; }
    close();
    toast({ message: list.length ? `Tags saved: ${list.join(", ")}.` : "Tags removed.", ms: 3500 });
    await saved();
  };
  return (
    <FormDialog open={open} onCancel={close} onGone={() => { setTyped(undefined); setError(""); }} title="Tags" intro={of?.n} confirm="Save tags" submit={submit} error={error}>
      <TextField
        autoFocus label="Tags (separated by commas; remove one to take it off)" autoComplete="off" placeholder="reference, writing" value={text} onChange={(e) => setTyped(e.target.value)}
        onFocus={(e) => { const end = e.target.value.length; e.target.setSelectionRange(end, end); }}
      />
    </FormDialog>
  );
}

export function AddDialog({ of, from, others, open, close, added }: { of: GNodeRow | undefined; from: GNodeRow[]; others: GNodeRow[]; open: boolean; close: () => void; added: () => Promise<unknown> | void }) {
  const [picked, setPicked] = useState(""), [error, setError] = useState("");
  const items = others.map((c) => ({ value: c.id, label: c.n }));
  const to = items.some((i) => i.value === picked) ? picked : items[0]?.value ?? "";
  const submit = async () => {
    setError("");
    try { await api(`collections/${encodeURIComponent(from[0].id)}/documents/${encodeURIComponent(of!.id)}/add-to`, { method: "POST", body: { collection: to } }); }
    catch (e) { setError("Could not add it: " + (e as Error).message); return; }
    close();
    toast({ message: `Added to “${items.find((i) => i.value === to)?.label}”.`, ms: 3500 });
    await added();
  };
  return (
    <FormDialog
      open={open} onCancel={close} onGone={() => { setPicked(""); setError(""); }} title="Add to a collection" confirm="Add" submit={submit} error={error}
      intro={`${of?.n ?? ""} is in ${from.map((m) => `“${m.n}”`).join(", ")}. A document is stored once, so it will show in both places and a change to it is a change everywhere.`}
    >
      <div className="grid gap-1.5">
        <span className="font-medium text-sm" aria-hidden="true">Collection</span>
        <Select items={items} value={to} onValueChange={(v) => setPicked((v as string) ?? "")}>
          <SelectTrigger aria-label="Collection" size="lg"><SelectValue /></SelectTrigger>
          <SelectPopup alignItemWithTrigger={false}>{items.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectPopup>
        </Select>
      </div>
    </FormDialog>
  );
}
