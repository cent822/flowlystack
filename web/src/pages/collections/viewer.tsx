// One document: the collection's files on the left, the document on the right with Preview, Indexed text and Edit. The numbers are the
// lines of the agreed list for stage 6, step 3 (S6-R11 to R15: its repairs). Nothing is sent anywhere: the text is read from the stored file.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, FileTextIcon, SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { api, ApiError } from "@/lib/api";
import { dialogOpen, matches, useHotkeyLabel } from "@/lib/hotkeys";
import { mayLeave, useLeave } from "@/lib/leave";
import { replaceAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { useConfirm } from "@/shared/confirm";
import { Failed, Loading } from "@/shared/page";
import { type Collection, type Doc, documentsHref, fileSize, plural } from "./data";
import type { useContents } from "./documents";
import { TextEditor } from "./editor";
import { Markdown } from "./markdown";

type Text = Doc & { text: string; editable: boolean; reason: string; sha256: string };
type Passage = { n: number; text: string; locator?: string };
type Props = { c: Collection; contents: ReturnType<typeof useContents>; id: string; /** For the breadcrumb. */ named: (d: { id: string; name: string }) => void };

export function Viewer({ c, contents, id, named }: Props) {
  const [query, setQuery] = useState(""), { data } = contents.query;
  if (!data) return contents.query.isError ? <Failed retry={() => contents.query.refetch()}>Could not load the documents.</Failed> : <Loading />;   // S6-R12
  const list = documentsHref(c.id), href = (doc: string) => `${list}/${encodeURIComponent(doc)}`;
  const q = query.trim().toLowerCase(), found = data.docs.filter((d) => !q || d.name.toLowerCase().includes(q));
  // Another file changes the right side and the address only, with no new Back step (3.3)
  const open = async (doc: string) => { if (doc !== id && await mayLeave(href(doc))) replaceAddress(href(doc)); };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 min-[900px]:grid-cols-[260px_minmax(0,1fr)] min-[900px]:gap-6">
      <aside
        aria-label="Documents in this collection"
        className="grid max-h-60 grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)] gap-2 min-[900px]:sticky min-[900px]:top-[calc(var(--under)+12px)] min-[900px]:max-h-[calc(100dvh-52px-var(--under)-24px)]"
      >
        <Button variant="outline" className="justify-self-start" render={<a href={list} />}><ArrowLeftIcon />All documents</Button>
        <InputGroup>
          <InputGroupAddon align="inline-start"><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput type="search" aria-label="Search documents by name" placeholder="Search documents" spellCheck={false} autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
        </InputGroup>
        <ul data-files="" className="-m-0.5 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-0.5 overflow-y-auto p-0.5">
          {found.map((d) => (
            <li key={d.id}>
              <button
                type="button" title={d.name} aria-current={d.id === id ? "true" : undefined} onClick={() => open(d.id)}
                className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left font-medium text-sm hover:bg-(--hover) focus-visible:outline-2 focus-visible:-outline-offset-2 aria-current:bg-(--selected) pointer-coarse:h-11"
              >
                <FileTextIcon aria-hidden="true" className="size-4 shrink-0 text-(--soft)" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
                <span className="small num shrink-0">{fileSize(d.size)}</span>
              </button>
            </li>
          ))}
          {!found.length && <li className="hint px-2.5 py-1">No document matches.</li>}
        </ul>
      </aside>
      <Document key={id} c={c} contents={contents} id={id} named={named} />
    </div>
  );
}

const STATE: Record<string, string> = { waiting: "waiting to index", reading: "reading", indexing: "indexing", failed: "could not be read" };

function Document({ c, contents, id, named }: Props) {
  const data = contents.query.data!, row = data.docs.find((d) => d.id === id);
  // Decided when the document is opened: an edit is never taken off the screen because the list changed meanwhile
  const [member] = useState(!!row);
  const client = useQueryClient(), key = ["document", id, "text"];
  const text = useQuery({ queryKey: key, queryFn: ({ signal }) => api<Text>(`collections/docs/${encodeURIComponent(id)}/text`, { signal }), enabled: member, staleTime: Infinity, gcTime: 0 });
  const doc = text.data;
  useEffect(() => { if (doc) named({ id, name: doc.name }); }, [doc, id, named]);

  const [tab, setTab] = useState<"preview" | "indexed">("preview");
  // The edit, with the document as it was when Edit was pressed: a save quotes that text's sha256
  const [edit, setEdit] = useState<{ base: Text; text: string; name: string }>();
  const [error, setError] = useState<{ words: string; stale?: boolean }>(), [saving, setSaving] = useState(false), busy = useRef(false);
  const [ask, question] = useConfirm(), saveKey = useHotkeyLabel("save"), errorBox = useRef<HTMLDivElement>(null);

  const newName = edit ? edit.name.replace(/\s+/g, " ").trim() : "";
  const textChanged = !!edit && edit.text !== edit.base.text, nameChanged = !!edit && newName !== "" && newName !== edit.base.name;
  const dirty = textChanged || nameChanged, canSave = dirty && newName !== "" && !saving;
  const stop = () => { setEdit(undefined); setError(undefined); setTab("preview"); };
  useLeave({
    dirty: () => dirty,
    ask: () => ({ title: "Discard your changes?", message: `The edit to “${edit!.base.name}” has not been saved.`, confirm: "Discard", cancel: "Keep editing" }),
    discard: stop,
  });
  useEffect(() => { if (error) errorBox.current?.scrollIntoView({ block: "nearest" }); }, [error]);

  const reload = () => client.invalidateQueries({ queryKey: ["collections"] });
  const write = async () => {
    if (busy.current || !edit) return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    let saved = edit.base;
    try {
      if (textChanged) {
        try { saved = await api<Text>(`collections/docs/${id}/text`, { method: "PUT", body: { text: edit.text, base_sha: edit.base.sha256 } }); }
        catch (e) {
          const stale = e instanceof ApiError && e.status === 409;
          setError({ words: stale ? "This document changed since you opened it, so nothing was saved." : "Could not save: " + (e as Error).message, stale });
          return;
        }
      }
      // The name is saved after the text, so a refused text save leaves the old name too
      let refused = "";
      if (nameChanged) {
        try { saved = { ...saved, name: (await api<Doc>(`collections/docs/${id}`, { method: "PATCH", body: { name: newName } })).name }; }
        catch (e) { refused = (e as Error).message; }
      }
      client.setQueryData(key, saved);
      await reload();   // the list, the counts and the status, which is then followed while something is worked on (S6-R15)
      if (refused) {
        setEdit({ base: saved, text: saved.text, name: newName });
        setError({ words: textChanged ? "The text was saved, but the name could not be changed: " + refused : "Could not rename: " + refused });   // S6-R14
        return;
      }
      if (textChanged && saved.status === "failed") {   // stays in the editor: fix it and save again
        setEdit({ base: saved, text: saved.text, name: saved.name });
        toast({ kind: "failed", message: `Saved, but the text cannot be read as a ${saved.type.toUpperCase()} file.` });
        return;
      }
      stop();
      toast({ message: textChanged ? `Saved “${saved.name}”. Re-indexing.` : `Renamed to “${saved.name}”.` });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const save = () => {
    if (!canSave) return;
    const others = (edit!.base.collections ?? []).filter((x) => x !== c.id);
    if (!others.length) { write(); return; }
    ask({
      title: "Save for every collection?", confirm: "Save", plain: true,
      message: `“${edit!.base.name}” is also in ${others.map((x) => data.names[x] || "another collection").join(", ")}. They share one copy, so the change shows up there too.`,
      run: async () => { write(); },
    });
  };
  const cancel = async () => { if (await mayLeave("")) stop(); };
  const loadNew = () => {
    const load = async () => {
      stop();
      reload();   // the list's size and status are older than this text
      const { error } = await text.refetch();
      if (error) setError({ words: "Could not load: " + error.message });
    };
    if (!dirty) { load(); return; }
    ask({ title: "Load the new text?", message: "Your unsaved edit will be replaced.", confirm: "Load", cancel: "Keep editing", run: async () => { load(); } });
  };

  // The Save key of Settings, also from inside the text (Q2). The browser's own "save this page" never opens while editing.
  const press = useRef(save);
  press.current = save;
  const editing = !!edit;
  useEffect(() => {
    if (!editing) return;
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !matches(e, "save")) return;
      e.preventDefault();
      if (!dialogOpen()) press.current();
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [editing]);

  if (!member) return <p className="hint">That document is not in this collection. <a href={documentsHref(c.id)} className="text-(--link) underline">Back to the documents</a>.</p>;
  if (!doc) {
    if (text.isError) return <div><Failed retry={() => text.refetch()}>Could not read this document: {text.error.message}</Failed></div>;   // S6-R12
    return <div><Loading /></div>;
  }

  const status = row?.status ?? doc.status, reason = row ? row.error : doc.error;
  const others = ((row ?? doc).collections ?? []).filter((x) => x !== c.id).length;
  const meta = [doc.type.toUpperCase(), fileSize(row?.size ?? doc.size), status === "ready" ? plural(row?.passages ?? doc.passages, "passage") : STATE[status] ?? status, others ? `also in ${plural(others, "other collection")}` : ""].filter(Boolean).join(" · ");

  return (
    <section aria-label="Document" className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
      {/* the name and Preview | Indexed text | Edit stay in view while the text scrolls */}
      <header data-head="" className="sticky top-(--under) z-5 flex flex-wrap items-start justify-between gap-3 border-b bg-(--page) py-3">
        <div className={`grid min-w-0 gap-1 ${edit ? "max-w-160 flex-[1_1_20rem]" : ""}`}>
          {edit
            ? <Input size="lg" aria-label="Document name" autoComplete="off" spellCheck={false} maxLength={120} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } }} />
            : <h2 className="font-semibold text-[17px] leading-[1.35] [overflow-wrap:anywhere]">{doc.name}</h2>}
          <p data-meta="" className="hint num [overflow-wrap:anywhere]">{meta}</p>
        </div>
        {edit ? (
          <div className="flex gap-2">
            <Button variant="outline" disabled={saving} onClick={cancel}>Cancel</Button>
            <Button title={`Save (${saveKey})`} disabled={!canSave} loading={saving} onClick={save}>Save</Button>
          </div>
        ) : (
          <SegmentedControl size="sm" role="group" aria-label="Show">
            {(["preview", "indexed"] as const).map((t) => (
              <SegmentedControlItem key={t} className="sm:text-[13px]" aria-pressed={tab === t} data-pressed={tab === t ? "" : undefined} onClick={() => setTab(t)}>{t === "preview" ? "Preview" : "Indexed text"}</SegmentedControlItem>
            ))}
            {doc.editable && <SegmentedControlItem className="sm:text-[13px]" aria-pressed={false} onClick={() => { setError(undefined); setEdit({ base: doc, text: doc.text, name: doc.name }); }}>Edit</SegmentedControlItem>}
          </SegmentedControl>
        )}
      </header>
      {!doc.editable && doc.reason && <p data-reason="" className="hint">{doc.reason}</p>}
      {error && (
        <div ref={errorBox} role="alert" className="flex scroll-mt-[calc(var(--under)+80px)] flex-wrap items-center gap-x-3 gap-y-2 font-medium text-(--bad) text-sm">
          <p className="min-w-0 [overflow-wrap:anywhere]">{error.words}</p>
          {error.stale && <Button variant="outline" size="sm" className="text-(--text)" onClick={loadNew}>Load the new text</Button>}
        </div>
      )}
      {status === "failed" && reason && <p data-failed="" className="font-medium text-(--bad) text-sm [overflow-wrap:anywhere]">{reason}{edit ? " Fix the text and save again." : ""}</p>}
      {edit ? <TextEditor name={edit.base.name} value={edit.text} change={(value) => setEdit((now) => now && { ...now, text: value })} />
        : tab === "preview" ? <Preview doc={doc} status={status} />
        : <Passages id={id} sha={doc.sha256} failed={status === "failed"} />}
      {question}
    </section>
  );
}

const RAW = "m-0 whitespace-pre-wrap font-mono text-sm leading-[1.6] [overflow-wrap:anywhere]";

function Preview({ doc, status }: { doc: Text; status: string }) {
  const t = doc.text || "";
  if (!t.trim()) {
    if (status !== "failed" && !doc.editable && doc.reason) return null;   // only the reason (S6-R13)
    return <div data-body="" className="panel p-4"><p className="hint">{status === "failed" ? "This file could not be read." : "This document has no text."}</p></div>;
  }
  let raw = t;
  if (doc.type === "json") { try { raw = JSON.stringify(JSON.parse(t), null, 2); } catch { /* shown as it is stored */ } }
  return <div data-body="" className="panel min-w-0 p-4">{doc.type === "markdown" ? <Markdown text={t} /> : <pre className={RAW}>{raw}</pre>}</div>;
}

function Passages({ id, sha, failed }: { id: string; sha: string; failed: boolean }) {
  const q = useQuery({ queryKey: ["document", id, "passages", sha], queryFn: ({ signal }) => api<{ items: Passage[] }>(`collections/docs/${encodeURIComponent(id)}/passages`, { signal }), staleTime: Infinity, gcTime: 0 });
  if (q.isError) return <div><Failed retry={() => q.refetch()}>Could not load: {q.error.message}</Failed></div>;   // S6-R12
  if (!q.data) return <div data-body="" className="panel p-4"><p className="hint">Reading…</p></div>;
  const items = q.data.items;
  return (
    <div data-body="" className="panel grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 p-4">
      {!items.length ? <p className="hint">Nothing is indexed yet{failed ? ": the file could not be read" : ""}.</p> : (
        <>
          <p className="hint num">{plural(items.length, "passage")}: the pieces of this document that search and the model work with.</p>
          {items.map((p) => (
            <article key={p.n} className="grid gap-1 border-b pb-3 last:border-b-0 last:pb-0">
              <p className="small num">Passage {p.n + 1}{p.locator ? ` · ${p.locator}` : ""}</p>
              <pre className={RAW}>{p.text}</pre>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
