// New project. A refusal from the server keeps the dialog open with the reason and everything typed.
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import { hrefOf } from "./data";

export function NewProject({ open, close, made }: { open: boolean; close: () => void; made: () => void }) {
  const [name, setName] = useState(""), [brief, setBrief] = useState(""), [error, setError] = useState(""), field = useRef<HTMLInputElement>(null);
  const submit = async () => {
    if (!name.trim()) { setError("Give the project a name."); field.current?.focus(); return; }
    setError("");
    try {
      const p = await api<{ project: { id: string } }>("linkshell", { method: "POST", body: { name: name.trim(), brief: brief.trim() } });
      close();
      made();
      location.hash = hrefOf(p.project.id);
    } catch (e) { setError("Could not create the project: " + (e as Error).message); }
  };
  return (
    <FormDialog open={open} onCancel={close} onGone={() => { setName(""); setBrief(""); setError(""); }} title="New project" confirm="Create" submit={submit} error={error}>
      <TextField inputRef={field} autoFocus label="Name" autoComplete="off" placeholder="Personal website" value={name} onChange={(e) => setName(e.target.value)} />
      <TextField label="What you are building (optional)" autoComplete="off" placeholder="A one-page portfolio in plain HTML and CSS" value={brief} onChange={(e) => setBrief(e.target.value)} />
    </FormDialog>
  );
}
