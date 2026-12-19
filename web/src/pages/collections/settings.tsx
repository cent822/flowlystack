// The collection's settings: name, description and tags, and Delete. A refusal keeps the dialog and everything typed (S6-R7).
import { useQueryClient } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { refreshTrash } from "@/lib/trash";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import { type Collection, splitTags } from "./data";

export function Settings({ of, open, close }: { of: Collection; open: boolean; close: () => void }) {
  const client = useQueryClient(), id = encodeURIComponent(of.id);
  const [typed, setTyped] = useState<{ name?: string; description?: string; tags?: string }>({}), [error, setError] = useState("");
  const name = typed.name ?? of.name, description = typed.description ?? of.description, tags = typed.tags ?? of.tags.join(", ");
  const reload = () => Promise.all([client.invalidateQueries({ queryKey: ["collections"] }), refreshTrash(client)]);
  const save = async () => {
    if (!name.trim()) { setError("Give the collection a name."); return; }
    setError("");
    try {
      await api("collections/" + id, { method: "PATCH", body: { name: name.trim(), description: description.trim(), tags: splitTags(tags) } });
      await reload();
      close();
      toast({ message: "Saved." });
    } catch (e) { setError("Could not save: " + (e as Error).message); }
  };
  // Delete asks nothing: the toast has Undo, as in the released app
  const remove = async () => {
    try { await api("collections/" + id, { method: "DELETE" }); } catch (e) { setError("Could not delete: " + (e as Error).message); return; }
    close();
    location.hash = "#/collections";
    toast({
      message: `Deleted “${of.name}”`, action: "Undo",
      onAction: async () => {
        try { await api(`trash/${id}/restore`, { method: "POST" }); } catch { toast({ kind: "failed", message: "Could not undo. Restore it from Trash." }); }
        await reload();
      },
    });
    // The page is gone by now: asking for it again would say that it no longer exists
    setTimeout(reload, 100);
  };
  const type = (field: "name" | "description" | "tags") => (e: { target: { value: string } }) => setTyped((t) => ({ ...t, [field]: e.target.value }));
  return (
    <FormDialog
      open={open} onCancel={close} onGone={() => { setTyped({}); setError(""); }} title="Collection settings" confirm="Save" submit={save} error={error}
      extra={<Button type="button" variant="outline" className="text-destructive-foreground" onClick={remove}><Trash2Icon />Delete</Button>}
    >
      <TextField autoFocus label="Name" autoComplete="off" value={name} onChange={type("name")} />
      <TextField label="Description" autoComplete="off" value={description} onChange={type("description")} />
      <TextField label="Tags (separated by commas)" autoComplete="off" value={tags} onChange={type("tags")} />
    </FormDialog>
  );
}
