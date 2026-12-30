// Promote as template: one dialog (S7-R10): pick which prompt of the group to keep, name it if you like, Save copy. The copy gets the tag "template". The question
// "already in Prompt Studio" can still follow, from the shared code (shared/use-promote.tsx).
import { useState } from "react";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import type { Repeat, Row } from "../data";
import { day } from "../text";

export type Pick = { id: string; title: string };

export function TemplateDialog({ group, rows, open, close, picked, gone }: { group: Repeat | null; rows: Row[]; open: boolean; close: () => void; picked: (p: Pick) => void; gone: () => void }) {
  return <TemplateForm key={group?.first ?? ""} group={group} rows={rows} open={open} close={close} picked={picked} gone={gone} />;
}

function TemplateForm({ group, rows, open, close, picked, gone }: { group: Repeat | null; rows: Row[]; open: boolean; close: () => void; picked: (p: Pick) => void; gone: () => void }) {
  const members = (group?.ids ?? []).map((i) => rows[i]).filter(Boolean).sort((a, b) => b.t - a.t);   // newest first, and the newest is chosen
  const [chosen, setChosen] = useState(""), [title, setTitle] = useState("");
  const id = members.some((m) => m.id === chosen) ? chosen : members[0]?.id ?? "";
  const items = members.map((m) => ({ value: m.id, label: `${day(new Date(m.t))} · ${m.s.slice(0, 80)}` }));
  return (
    <FormDialog
      open={open} onCancel={close} onGone={gone} wide title="Promote as template" confirm="Save copy"
      intro={`${group?.n ?? 0} prompts say nearly the same thing. Pick the one to keep as your template; the others stay in the Library.`}
      submit={() => { picked({ id, title: title.trim() }); }}
    >
      <div className="grid gap-1.5">
        <span id="tpl-pick" className="font-medium text-sm">Prompt to copy</span>
        <Select items={items} value={id} onValueChange={(v) => setChosen((v as string) ?? "")}>
          <SelectTrigger aria-labelledby="tpl-pick" size="lg"><SelectValue /></SelectTrigger>
          <SelectPopup alignItemWithTrigger={false}>{items.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectPopup>
        </Select>
      </div>
      <TextField label="Name (optional)" autoComplete="off" placeholder="Image caption prompt" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      <p className="hint">A copy is saved in Prompt Studio with the tag “template”. The Library prompt does not change.</p>
    </FormDialog>
  );
}
