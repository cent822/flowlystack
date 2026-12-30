// New collection and Rename. A refusal from the server keeps the dialog open with the reason and everything typed (S6-R1, S6-R2).
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { TextField } from "@/shared/fields";
import { FormDialog } from "@/shared/form-dialog";
import { type Collection, hrefOf, splitTags } from "./data";

const NAMELESS = "Give the collection a name.";

export function NewCollection({ open, close, made }: { open: boolean; close: () => void; made: () => void }) {
  const [name, setName] = useState(""), [description, setDescription] = useState(""), [tags, setTags] = useState(""), [error, setError] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const forget = () => { setName(""); setDescription(""); setTags(""); setError(""); };
  const submit = async () => {
    if (!name.trim()) { setError(NAMELESS); field.current?.focus(); return; }
    setError("");
    try {
      const c = await api<Collection>("collections", { method: "POST", body: { name: name.trim(), description: description.trim(), tags: splitTags(tags) } });
      close();
      made();
      location.hash = hrefOf(c.id) + "/documents";
    } catch (e) { setError("Could not create the collection: " + (e as Error).message); }
  };
  return (
    <FormDialog open={open} onCancel={close} onGone={forget} title="New collection" confirm="Create" submit={submit} error={error}>
      <TextField inputRef={field} autoFocus label="Name" autoComplete="off" placeholder="Product docs" value={name} onChange={(e) => setName(e.target.value)} />
      <TextField label="What is in it (optional)" autoComplete="off" placeholder="Manuals and release notes for the app" value={description} onChange={(e) => setDescription(e.target.value)} />
      <TextField label="Tags (optional, separated by commas)" autoComplete="off" placeholder="work, reference" value={tags} onChange={(e) => setTags(e.target.value)} />
    </FormDialog>
  );
}

/** `of` stays while the dialog fades out. */
export function Rename({ of, open, close, renamed }: { of: Collection | undefined; open: boolean; close: () => void; renamed: () => Promise<unknown> }) {
  const [typed, setTyped] = useState<string>(), [error, setError] = useState(""), field = useRef<HTMLInputElement>(null);
  const name = typed ?? of?.name ?? "";
  const submit = async () => {
    if (!name.trim()) { setError(NAMELESS); field.current?.focus(); return; }
    if (name.trim() === of!.name) return close();
    setError("");
    try {
      await api("collections/" + encodeURIComponent(of!.id), { method: "PATCH", body: { name: name.trim() } });
      await renamed();
      close();
    } catch (e) { setError("Could not rename: " + (e as Error).message); }
  };
  return (
    <FormDialog open={open} onCancel={close} onGone={() => { setTyped(undefined); setError(""); }} title="Rename collection" confirm="Rename" submit={submit} error={error}>
      <TextField inputRef={field} autoFocus onFocus={(e) => e.target.select()} label="Name" autoComplete="off" value={name} onChange={(e) => setTyped(e.target.value)} />
    </FormDialog>
  );
}
