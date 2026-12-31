// Rename a document, and add it to another collection. A refusal from the server keeps the dialog with the reason (S6-R8).
import { useState } from "react";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import type { Doc } from "./data";

/** `of` stays while the dialog fades out. */
export function RenameDocument({ of, shared, open, close, renamed }: { of: Doc | undefined; shared: boolean; open: boolean; close: () => void; renamed: () => Promise<unknown> }) {
  const [typed, setTyped] = useState<string>(), [error, setError] = useState("");
  const name = typed ?? of?.name ?? "";
  const submit = async () => {
    const next = name.replace(/\s+/g, " ").trim();
    if (!next) { setError("Give the document a name."); return; }
    if (next === of!.name) return close();
    setError("");
    try {
      await api(`collections/docs/${of!.id}`, { method: "PATCH", body: { name: next } });
      await renamed();
      close();
      toast({ message: `Renamed to “${next}”.` });
    } catch (e) { setError("Could not rename: " + (e as Error).message); }
  };
  return (
    <FormDialog open={open} onCancel={close} onGone={() => { setTyped(undefined); setError(""); }} title="Rename document" confirm="Rename" submit={submit} error={error}>
      {/* the extension stays out of the selection */}
      <TextField autoFocus onFocus={(e) => { const dot = e.target.value.lastIndexOf("."); e.target.setSelectionRange(0, dot > 0 ? dot : e.target.value.length); }} label="Name" autoComplete="off" maxLength={120} value={name} onChange={(e) => setTyped(e.target.value)} />
      {shared && <p className="hint">This document is in more than one collection. They share one copy, so the new name shows up in all of them.</p>}
    </FormDialog>
  );
}

type AddProps = { of: Doc | undefined; from: string; names: Record<string, string>; open: boolean; close: () => void; added: () => Promise<unknown> };

export function AddTo({ of, from, names, open, close, added }: AddProps) {
  const [picked, setPicked] = useState(""), [error, setError] = useState("");
  const items = Object.entries(names).filter(([id]) => id !== from && !of?.collections?.includes(id)).map(([value, label]) => ({ value, label }));
  const to = items.some((i) => i.value === picked) ? picked : items[0]?.value ?? "";
  const submit = async () => {
    setError("");
    try {
      await api(`collections/${encodeURIComponent(from)}/documents/${of!.id}/add-to`, { method: "POST", body: { collection: to } });
      close();
      toast({ message: `Added to “${names[to]}”.` });
      await added();
    } catch (e) { setError("Could not add: " + (e as Error).message); }
  };
  return (
    <FormDialog open={open} onCancel={close} onGone={() => { setPicked(""); setError(""); }} title="Add to another collection" intro={`“${of?.name ?? ""}” is stored once and shows up in both.`} confirm="Add" submit={submit} error={error}>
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
