// Tag: the tags of one prompt as a comma list, the same field as the Library editor. It saves with the call the editor makes (PATCH prompts/{id}); a refusal keeps the
// dialog open with what was typed (S7-R13) and says why in a plain sentence (S7-R11).
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import type { Row } from "../data";

const parseTags = (s: string) => [...new Set(s.split(",").map((t) => t.trim()).filter(Boolean))];

export function TagDialog({ row, open, close, saved }: { row: Row | null; open: boolean; close: () => void; saved: (tags: string[]) => void }) {
  return <TagForm key={row?.id ?? ""} row={row} open={open} close={close} saved={saved} />;   // what was typed goes with the prompt it was typed for
}

function TagForm({ row, open, close, saved }: { row: Row | null; open: boolean; close: () => void; saved: (tags: string[]) => void }) {
  const [text, setText] = useState(row?.tags.join(", ") ?? ""), [error, setError] = useState("");
  const submit = async () => {
    if (!row) return;
    const tags = parseTags(text);
    setError("");
    try {
      await api("prompts/" + encodeURIComponent(row.id), { method: "PATCH", body: { tags } });
    } catch (e) {
      setError(`Could not save the tags. The server said: ${e instanceof ApiError ? e.message : "no answer."}`);
      return;
    }
    close();
    toast({ message: tags.length ? `Tags saved: ${tags.join(", ")}.` : "Tags removed.", ms: 3500 });
    saved(tags);
  };
  return (
    <FormDialog open={open} onCancel={close} title="Tags" intro={row?.title || row?.s} confirm="Save tags" submit={submit} error={error}>
      <TextField
        autoFocus label="Tags (separated by commas; remove one to take it off this prompt)" autoComplete="off" placeholder="Add tags, separated by commas" data-tags=""
        value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => { const n = e.target.value.length; e.target.setSelectionRange(n, n); }}
      />
    </FormDialog>
  );
}
