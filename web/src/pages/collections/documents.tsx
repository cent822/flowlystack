// The Documents tab: where files are dropped, what indexing is doing, the files that could not be read, and the documents. A document can
// be in several collections (the file is stored once). My prompts has no documents: it shows its own card.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EllipsisIcon, FileTextIcon, FolderPlusIcon, PencilIcon, RotateCwIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { refreshTrash } from "@/lib/trash";
import { useConfirm } from "@/shared/confirm";
import { Empty, Failed, Loading } from "@/shared/page";
import { State, type Tone } from "@/shared/state";
import { AddTo, RenameDocument } from "./document-dialogs";
import { type Collection, type Doc, type DocStatus, type Index, type List, documentsHref, plural } from "./data";
import { IndexStrip, Strip } from "./strip";
import { addFiles, useAdding } from "./upload";

type Contents = { index: Index; docs: Doc[]; names: Record<string, string> };

/** While something is being worked on the page asks again every 1.5 s. */
function working(d: Contents | undefined, id: string) {
  if (!d) return false;
  const { index: i, docs } = d, live = !["off", "cancelled", "needs_rebuild", "waiting_model", "error"].includes(i.state);
  return i.state === "running" || docs.some((x) => x.status === "reading" || x.status === "indexing") || (live && docs.some((x) => x.status === "waiting"))
    || (id === "prompts" && live && !!i.prompts?.enabled && !!i.prompts.pending);
}

export function useContents(id: string) {
  const adding = useAdding(id), mine = id === "prompts";
  const query = useQuery({
    queryKey: ["collections", "contents", id],
    queryFn: async ({ signal }): Promise<Contents> => {
      const [index, docs, all] = await Promise.all([
        api<Index>("collections/index", { signal }),
        mine ? { items: [] as Doc[] } : api<{ items: Doc[] }>(`collections/${encodeURIComponent(id)}/documents`, { signal }),
        mine ? { items: [] as Collection[] } : api<List>("collections?page_size=200", { signal }),
      ]);
      return { index, docs: docs.items, names: Object.fromEntries(all.items.filter((x) => !x.builtin).map((x) => [x.id, x.name])) };   // My prompts takes no documents
    },
    refetchInterval: (q) => (working(q.state.data, id) ? 1500 : false),
  });
  return { query, adding, every: working(query.data, id) || adding ? 1500 : (false as const) };
}

const STATUS: Record<DocStatus, [word: string, tone: Tone]> = {
  waiting: ["Waiting", "plain"], reading: ["Reading", "info"], indexing: ["Indexing", "info"], ready: ["Ready", "ok"], failed: ["Failed", "bad"],
};
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function Documents({ c, contents }: { c: Collection; contents: ReturnType<typeof useContents> }) {
  const client = useQueryClient(), { query, adding } = contents, data = query.data;
  const [removing, setRemoving] = useState(""), [ask, question] = useConfirm();
  const [renaming, setRenaming] = useState<Doc>(), [naming, setNaming] = useState(false);
  const [sharing, setSharing] = useState<Doc>(), [choosing, setChoosing] = useState(false);
  const cid = encodeURIComponent(c.id);
  const reload = () => client.invalidateQueries({ queryKey: ["collections"] });
  const after = () => Promise.all([reload(), refreshTrash(client)]);

  if (!data) return query.isError ? <Failed retry={() => query.refetch()}>Could not load the documents.</Failed> : <Loading />;   // S6-R10
  const { index, docs, names } = data;
  if (c.builtin) return <IndexStrip index={index} mine documents={0} changed={reload} />;

  const failed = docs.filter((d) => d.status === "failed");
  const others = (d: Doc) => (d.collections ?? []).filter((x) => x !== c.id);
  const busy = adding || removing;

  const reindex = async (d: Doc) => {
    try { await api(`collections/docs/${d.id}/reindex`, { method: "POST" }); toast({ message: `Re-indexing “${d.name}”.` }); } catch (e) { toast({ kind: "failed", message: "Could not re-index: " + (e as Error).message }); }
    await reload();
  };
  const retryAll = async () => {
    await Promise.all(failed.map((d) => api(`collections/docs/${d.id}/reindex`, { method: "POST" }).catch(() => {})));
    await reload();
  };
  const addTo = (d: Doc) => {
    if (!Object.keys(names).some((id) => id !== c.id && !(d.collections ?? []).includes(id))) { toast({ kind: "info", message: "There is no other collection to add it to." }); return; }
    setSharing(d);
    setChoosing(true);
  };
  /** Takes it out of this collection; says how to put it back. */
  const takeOut = async (d: Doc) => {
    const { trashed } = await api<{ trashed: boolean }>(`collections/${cid}/documents/${d.id}`, { method: "DELETE" });
    return { trashed, undo: () => (trashed ? api(`trash/${d.id}/restore`, { method: "POST" }) : api(`collections/${encodeURIComponent(others(d)[0])}/documents/${d.id}/add-to`, { method: "POST", body: { collection: c.id } })) };
  };
  const remove = async (d: Doc) => {
    let out: Awaited<ReturnType<typeof takeOut>>;
    try { out = await takeOut(d); } catch (e) { toast({ kind: "failed", message: "Could not remove: " + (e as Error).message }); return; }
    toast({
      message: out.trashed ? `Moved “${d.name}” to the Trash` : `Removed “${d.name}” from this collection`, action: "Undo",
      onAction: async () => {
        try { await out.undo(); } catch { toast({ kind: "failed", message: "Could not undo. Restore it from Trash." }); }
        await after();
      },
    });
    await after();
  };
  const removeThese = async (list: Doc[]) => {
    const done: (() => Promise<unknown>)[] = [], missed: string[] = [];
    for (const [n, d] of list.entries()) {
      setRemoving(`Removing ${n + 1} of ${list.length}: ${d.name}`);
      try { done.push((await takeOut(d)).undo); } catch (e) { missed.push(`${d.name}: ${(e as Error).message}`); }
    }
    setRemoving("");
    await after();
    if (!done.length) { toast({ kind: "failed", message: "Could not remove: " + missed[0] }); return; }
    toast({
      kind: missed.length ? "failed" : "ok", action: "Undo", ms: 10000,
      message: `${missed.length ? `Removed ${done.length} of ${list.length}; could not remove ${missed[0]}` : `Removed ${plural(done.length, "document")}`}.`,
      onAction: async () => {
        let bad = 0;
        for (const undo of done) { try { await undo(); } catch { bad++; } }
        if (bad) toast({ kind: "failed", message: `Could not put ${plural(bad, "document")} back. Restore from the Trash.` });
        await after();
      },
    });
  };
  const removeAll = () => {
    const list = [...docs], shared = list.filter((d) => others(d).length).length, only = list.length - shared;
    ask({
      title: "Remove all documents", confirm: `Remove ${list.length}`,
      message: `Remove all ${list.length} documents from “${c.name}”? ${only ? `${plural(only, "document")} only in this collection go${only === 1 ? "es" : ""} to the Trash, where you can restore ${only === 1 ? "it" : "them"}. ` : ""}${shared ? `${plural(shared, "document")} also in another collection stay${shared === 1 ? "s" : ""} there. ` : ""}Nothing else changes.`,
      run: async () => { removeThese(list); },   // the dialog goes, and the drop area says how far it is
    });
  };

  return (
    <>
      <Drop busy={busy} add={(files) => addFiles(c.id, files, reload)} />
      <IndexStrip index={index} mine={false} documents={docs.length} changed={reload} />
      {!!failed.length && (
        <Strip tone="bad" action={<Button variant="outline" size="sm" onClick={retryAll}><RotateCwIcon />Try again</Button>}>
          {plural(failed.length, "file")} could not be read. Each one says why below.
        </Strip>
      )}
      {docs.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="hint num">{plural(docs.length, "document")}</p>
          <Button variant="outline" size="sm" className="text-destructive-foreground" disabled={!!removing} onClick={removeAll}><Trash2Icon />Remove all</Button>
        </div>
      )}
      {!docs.length ? <Empty>No documents yet. Drop files above to add the first one.</Empty> : (
        <ul aria-label="Documents" className="panel overflow-hidden">
          {docs.map((d) => {
            const [word, tone] = d.status === "waiting" && index.state === "waiting_model" ? ["Waiting for a model", "plain" as Tone] : STATUS[d.status] ?? [d.status, "plain" as Tone];
            const progress = d.status === "indexing" ? index.progress?.docs?.[d.id] : undefined, percent = progress?.[1] ? Math.round((progress[0] / progress[1]) * 100) : null;
            const also = others(d).map((x) => names[x]).filter(Boolean);
            const line = [d.type.toUpperCase(), size(d.size), d.status === "ready" || (d.status === "indexing" && d.passages) ? plural(d.passages, "passage") : "", also.length ? `also in ${also.join(", ")}` : ""].filter(Boolean).join(" · ");
            return (
              <li key={d.id} data-row="hover" className="relative flex min-h-17 items-start gap-3 border-b px-4 py-3 transition-colors duration-120 ease-(--ease) last:border-b-0 hover:bg-(--hover) pointer-coarse:gap-5">
                <FileTextIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-(--soft) max-sm:hidden" strokeWidth={1.75} />
                <div className="flex min-w-0 flex-1 gap-3 max-sm:flex-col max-sm:gap-2">
                  <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1">
                    <a href={`${documentsHref(c.id)}/${encodeURIComponent(d.id)}`} data-name={d.id} title="Open this document" className="min-w-0 justify-self-start rounded-sm font-semibold text-base [overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2">{d.name}</a>
                    <p data-meta="" className="hint num [overflow-wrap:anywhere]">{line}</p>
                    {d.status === "failed" && d.error && <p data-error="" className="font-medium text-(--bad) text-sm [overflow-wrap:anywhere]">{d.error}</p>}
                    {!!d.warnings?.length && <p data-warnings="" className="hint [overflow-wrap:anywhere]">{d.warnings.join(" · ")}</p>}
                  </div>
                  <State word={word} tone={tone} percent={percent} label={`Indexing ${d.name}`} />
                </div>
                <Menu modal={false}>
                  <MenuTrigger render={<Button size="icon-xs" variant="ghost" className="relative z-1 size-6.5 shrink-0 text-(--soft) sm:size-6.5" aria-label="More" title="More" />}><EllipsisIcon /></MenuTrigger>
                  <MenuPopup align="end" className="w-65">
                    <MenuItem className="cursor-pointer gap-2.5 px-2.5" onClick={() => { setRenaming(d); setNaming(true); }}><PencilIcon />Rename</MenuItem>
                    <MenuItem className="cursor-pointer gap-2.5 px-2.5" onClick={() => reindex(d)}><RotateCwIcon />Re-index</MenuItem>
                    <MenuItem className="cursor-pointer gap-2.5 px-2.5" onClick={() => addTo(d)}><FolderPlusIcon />Add to another collection</MenuItem>
                    <MenuSeparator />
                    <MenuItem variant="destructive" className="cursor-pointer gap-2.5 px-2.5" onClick={() => remove(d)}><Trash2Icon />Remove from this collection</MenuItem>
                  </MenuPopup>
                </Menu>
              </li>
            );
          })}
        </ul>
      )}
      <RenameDocument of={renaming} shared={!!renaming && others(renaming).length > 0} open={naming} close={() => setNaming(false)} renamed={reload} />
      <AddTo of={sharing} from={c.id} names={names} open={choosing} close={() => setChoosing(false)} added={reload} />
      {question}
    </>
  );
}

/** A button that opens the file chooser; files can also be dropped on it. */
function Drop({ busy, add }: { busy: string; add: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null), [over, setOver] = useState(false);
  return (
    <>
      <button
        type="button" data-drop="" aria-label="Add documents" aria-describedby="drop-words" onClick={() => input.current?.click()}
        onDragEnter={(e) => { e.preventDefault(); setOver(true); }} onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
        onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]); }}
        className={`panel grid cursor-pointer justify-items-center gap-1 px-4 py-6 text-center transition-colors duration-120 ease-(--ease) focus-visible:outline-2 focus-visible:outline-offset-2 ${over ? "border-(--ink)! bg-(--hover)!" : "border-(--line-strong)! hover:bg-(--hover)!"}`}
      >
        <UploadIcon aria-hidden="true" className="size-6 text-(--soft)" strokeWidth={1.75} />
        <span id="drop-words" className="grid gap-1">
          <strong role="status" className="font-semibold [overflow-wrap:anywhere]">{busy || "Drop files here, or choose them"}</strong>
          <span className="hint">Markdown, text, PDF, JSON and JSONL. A file that cannot be read is kept with the reason, and never stops the others.</span>
        </span>
      </button>
      <input ref={input} type="file" multiple hidden onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
    </>
  );
}
