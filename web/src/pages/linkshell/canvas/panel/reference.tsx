// The Reference panel: the files (several at once, 25 MB each, one after another; a thumbnail or an icon, Rename, a Note for each file, open in a new tab, remove, the full path with a Copy button) and
// the web links (http or https only, Enter adds the next row). File names, notes and links are shown as text; a link is opened only by the user's click. The upload is the raw body of PUT .../assets
// with the name in the address; the files themselves are not part of the graph, only their names (`assets`) and notes (`file_notes`).
import { ExternalLinkIcon, FileIcon, PencilIcon, PlusIcon, StickyNoteIcon, UploadIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { CopyButton } from "@/shared/copy-button";
import { FormDialog } from "@/shared/form-dialog";
import { IMG, MAX_NOTE, addFiles, assetName, countLine, filesOf, isWebLink, readUrls, removeFile, renameFile, renamedTo, setFileNote, setUrls, stemOf, urlsOf } from "../panel-edit.ts";
import { type Store, useStore } from "../store";
import type { Block } from "../types";

const why = (e: unknown) => (e instanceof Error ? e.message : "the server did not answer.");
const fileUrl = (pid: string, a: string) => `/api/linkshell/${encodeURIComponent(pid)}/assets/${encodeURIComponent(a)}`;

function Thumb({ pid, a, big = false }: { pid: string; a: string; big?: boolean }) {
  return IMG.test(a)
    ? <img src={fileUrl(pid, a)} alt={assetName(a)} className={big ? "max-h-[60dvh] max-w-full rounded-md border object-contain" : "size-12 shrink-0 rounded-md border object-cover"} />
    : <span className={big ? "grid size-32 place-items-center rounded-md border text-(--soft)" : "grid size-12 shrink-0 place-items-center rounded-md border text-(--soft)"}><FileIcon className={big ? "size-10" : "size-6"} /></span>;
}

type Row = { n: number; v: string };
export function ReferencePanel({ store, b }: { store: Store; b: Block }) {
  const { project, locked } = useStore(store), pid = store.id, files = filesOf(b), notes = b.file_notes || {}, dir = project.assets_dir || "";
  const [rename, setRename] = useState<string | null>(null), [noteFor, setNoteFor] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null), say = store.panelSay;
  const saved = urlsOf(b), next = useRef(0), mk = (v = ""): Row => ({ n: next.current++, v });
  const [rows, setRows] = useState<Row[]>(() => (saved.length ? saved : [""]).map((v) => mk(v))), body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (readUrls(rows.map((r) => r.v), true).urls.join("\n") !== saved.join("\n")) setRows((saved.length ? saved : [""]).map((v) => mk(v))); }, [saved.join("\n")]);   // eslint-disable-line react-hooks/exhaustive-deps -- an Undo or another window changed the links

  const upload = async (list: File[]) => {
    if (!list.length || locked) return;
    const added: string[] = [];
    for (const [i, f] of list.entries()) {
      say(list.length > 1 ? `Uploading ${i + 1} of ${list.length}…` : "Uploading…");
      try { const r = await api<{ asset: string }>(`linkshell/${encodeURIComponent(pid)}/assets?name=${encodeURIComponent(f.name)}`, { method: "PUT", body: new Blob([f], { type: "application/octet-stream" }) }); added.push(r.asset); }
      catch (e) { say(`Could not upload ${f.name}: ${why(e)}`); }
    }
    if (input.current) input.current.value = "";
    if (!added.length) return;
    store.edit((p) => addFiles(p, b.id, added), "Files added");
    say(`Added ${added.length} file${added.length === 1 ? "" : "s"}`);
  };
  const commit = (drop = false, list = rows) => {   // every link field is read together: blanks and repeats drop out; a bad one is refused (or left out when a row was removed)
    const { urls, bad } = readUrls(list.map((r) => r.v), drop);
    if (bad && !drop) return say("A link starts with http:// or https://");
    store.edit((p) => setUrls(p, b.id, urls), "Links changed");
  };
  const focusLast = () => requestAnimationFrame(() => { const all = body.current?.querySelectorAll<HTMLInputElement>("input[data-web-url]"); all?.[all.length - 1]?.focus(); });

  return (
    <section className="grid gap-4" data-reference="">
      <div className="grid gap-2">
        <span className="font-medium text-sm">Files</span>
        {!files.length && <p className="hint">No file yet. Files are copied into the project, so it stays self-contained.</p>}
        {files.map((a) => (
          <div key={a} data-file={a} className="grid gap-1.5 rounded-lg border p-2">
            <div className="flex items-center gap-2.5"><Thumb pid={pid} a={a} />
              <span className="min-w-0 flex-1 truncate font-medium text-sm [overflow-wrap:anywhere]" title={assetName(a)}>{assetName(a)}</span>
              <span className="flex shrink-0 items-center">
                <Button size="icon-xs" variant="ghost" data-rename={a} disabled={locked} aria-label={`Rename ${assetName(a)}`} title="Rename (a shorter name makes a shorter path)" onClick={() => setRename(a)}><PencilIcon /></Button>
                <Button size="icon-xs" variant="ghost" data-note={a} disabled={locked} aria-label={`Note for ${assetName(a)}`} title={notes[a] ? "Edit the note for this file" : "Write a note or spec for this file"} className={notes[a] ? "text-(--mark)" : ""} onClick={() => setNoteFor(a)}><StickyNoteIcon /></Button>
                <Button size="icon-xs" variant="ghost" aria-label={`Open ${assetName(a)} in a new tab`} title="Open in a new tab" render={<a href={fileUrl(pid, a)} target="_blank" rel="noopener" />}><ExternalLinkIcon /></Button>
                <Button size="icon-xs" variant="ghost" data-remove={a} disabled={locked} aria-label={`Remove ${assetName(a)}`} title="Remove" onClick={() => { store.edit((p) => removeFile(p, b.id, a), "File removed"); say("File removed"); }}><XIcon /></Button>
              </span>
            </div>
            {notes[a] && <button type="button" data-note-peek={a} title="Edit the note" onClick={() => !locked && setNoteFor(a)} className="line-clamp-3 cursor-pointer rounded-md bg-(--sunken) px-2 py-1 text-left text-[13px] text-(--soft) [overflow-wrap:anywhere]">{notes[a]}</button>}
            {dir && (
              <div className="flex items-center gap-1.5"><Input readOnly spellCheck={false} aria-label={`Full path of ${assetName(a)}`} value={`${dir}/${a}`} onFocus={(e) => e.currentTarget.select()} className="font-mono text-[13px]" data-path="" />
                <CopyButton text={`${dir}/${a}`} name="Copy the full path" /></div>
            )}
          </div>
        ))}
        <input ref={input} type="file" multiple hidden data-upload="" onChange={(e) => void upload([...(e.target.files ?? [])])} />
        <Button size="sm" variant="outline" className="justify-self-start" data-choose="" disabled={locked} onClick={() => input.current?.click()}><UploadIcon /><span>{files.length ? "Add more files" : "Choose files"}</span></Button>
        {!!files.length && <p className="hint">Each file's full path is its link: Copy puts these paths in the prompt, and an agent opens the file from there.</p>}
      </div>
      <div ref={body} className="grid gap-2" data-links="">
        <div className="flex items-center justify-between"><span className="font-medium text-sm">Web links</span>
          <Button size="icon-sm" variant="ghost" aria-label="Add a web link" title="Add a web link" disabled={locked}
            onClick={() => { const empty = rows.find((r) => !r.v.trim()); if (empty) return focusLast(); setRows([...rows, mk()]); focusLast(); }}><PlusIcon /></Button></div>
        {rows.map((r) => (
          <div key={r.n} className="flex items-center gap-1.5" data-link-row="">
            <Input data-web-url="" aria-label="Web link" placeholder="https://" spellCheck={false} autoComplete="off" disabled={locked} value={r.v}
              onChange={(e) => setRows(rows.map((x) => (x.n === r.n ? { ...x, v: e.target.value } : x)))} onBlur={() => commit()}
              onKeyDown={(e) => {   // Enter saves this link and opens the next empty row right there, so links can be typed one after another
                if (e.key !== "Enter" || e.metaKey || e.ctrlKey) return;
                e.preventDefault();
                const v = r.v.trim();
                if (!v) return;
                commit();
                if (!isWebLink(v)) return;   // a bad link stays where it is, with its message
                if (!rows.some((x) => x.n !== r.n && !x.v.trim())) setRows([...rows, mk()]);
                focusLast();
              }} />
            {isWebLink(r.v.trim()) ? <Button size="sm" variant="outline" render={<a href={r.v.trim()} target="_blank" rel="noopener" />}>Open</Button> : <span aria-hidden="true" className="invisible inline-flex h-7 items-center px-2.5 text-sm">Open</span>}
            <Button size="icon-xs" variant="ghost" aria-label="Remove this link" title="Remove" disabled={locked}
              onClick={() => { const left = rows.filter((x) => x.n !== r.n), list = left.length ? left : [mk()]; setRows(list); commit(true, list); }}><XIcon /></Button>
          </div>
        ))}
        <p className="hint">When a Prompt block uses this Reference as context, Copy adds the files' full paths and the web links, one per line.</p>
      </div>
      <RenameDialog store={store} file={rename} close={() => setRename(null)} />
      <NoteDialog store={store} b={b} file={noteFor} close={() => setNoteFor(null)} />
    </section>
  );
}

/** Rename an uploaded file: the server renames it on disk, then every block that lists it switches to the new name. */
function RenameDialog({ store, file, close }: { store: Store; file: string | null; close: () => void }) {
  const [typed, setTyped] = useState(""), [error, setError] = useState(""), last = useRef<string | null>(null), id = useId();
  if (file && last.current !== file) { last.current = file; setTyped(stemOf(file).stem); setError(""); }
  const ext = file ? stemOf(file).ext : stemOf(last.current ?? "").ext;
  return (
    <FormDialog
      open={!!file} title="Rename file" confirm="Rename" error={error} onCancel={close}
      submit={async () => {
        const v = typed.trim();
        if (!v) return setError("Give the file a name.");
        if (!file || v === stemOf(file).stem) return close();
        try {
          const r = await api<{ asset: string }>(`linkshell/${encodeURIComponent(store.id)}/assets/${encodeURIComponent(file)}/rename`, { method: "POST", body: { name: renamedTo(file, v) } });
          store.edit((p) => renameFile(p, file, r.asset), "File renamed"); store.panelSay("Renamed"); close();
        } catch (e) { setError(`Could not rename: ${why(e)}`); }
      }}
    >
      <label htmlFor={id} className="grid gap-1.5"><span className="font-medium text-sm">New name ({ext || "no extension"} is kept)</span>
        <Input id={id} autoFocus autoComplete="off" spellCheck={false} value={typed} onChange={(e) => { setTyped(e.target.value); setError(""); }} /></label>
    </FormDialog>
  );
}

/** The note for one file: a big dialog with the picture on the left and the writing space on the right. Done (or ⌘↵) keeps it; Cancel, Esc and a click outside keep the old one. An empty note removes it. */
function NoteDialog({ store, b, file, close }: { store: Store; b: Block; file: string | null; close: () => void }) {
  const [typed, setTyped] = useState(""), last = useRef<string | null>(null);
  if (file && last.current !== file) { last.current = file; setTyped(b.file_notes?.[file] || ""); }
  const name = assetName(file ?? last.current ?? "");
  return (
    <FormDialog
      open={!!file} wide title={`Note · ${name}`} confirm="Done" confirmKbd="⌘↵" onCancel={close}
      submit={() => {
        if (file) { const was = b.file_notes?.[file] || "", now = typed.trim().slice(0, MAX_NOTE); if (now !== was) { store.edit((p) => setFileNote(p, b.id, file, now), now ? "Note saved" : "Note removed"); store.panelSay(now ? "Note saved" : "Note removed"); } }
        close();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid min-h-40 place-items-center rounded-lg bg-(--sunken) p-2">{file && <Thumb pid={store.id} a={file} big />}</div>
        <div className="grid content-start gap-1.5"><label className="font-medium text-sm" htmlFor="file-note">Spec or note for this file</label>
          <Textarea id="file-note" autoFocus data-file-note="" spellCheck={false} maxLength={MAX_NOTE} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="What should an agent take from this file? Layout, spacing, colours, what to copy, what to ignore…" className="[&>textarea]:h-[40dvh] [&>textarea]:min-h-40 [&>textarea]:text-sm" />
          <p className="hint num flex flex-wrap justify-between gap-2"><span>{countLine(typed, false).replace("chars", "characters")}</span><span>Copy adds it under this file</span></p></div>
      </div>
    </FormDialog>
  );
}
