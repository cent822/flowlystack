// The Trash: one list of everything that was deleted, whatever page it came from. Look into an item, put it back, or delete it for good.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { ago } from "@/lib/time";
import { toast } from "@/lib/toast";
import { TRASH_LIST, refreshTrash } from "@/lib/trash";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/shared/confirm";
import { useListKeys } from "@/shared/list-keys";
import { Empty, Failed, Loading, PageHead } from "@/shared/page";

type Item = {
  id: string; title: string; preview: string; project: string; tags: string[]; edited: boolean;
  store: "library" | "studio" | "linkshell" | "collections"; kind?: "collection" | "document";
  deleted_at: number; purge_at: number | null;   // seconds; null: stays until it is removed by hand
};
type List = { days: number; items: Item[] };

const VERSIONS = "Its files and all its saved versions are removed";
const KINDS = {
  library: { chip: "Library", word: "prompt", home: "the Prompt Library", gone: VERSIONS },
  studio: { chip: "Studio", word: "prompt", home: "Prompt Studio", gone: VERSIONS },
  linkshell: { chip: "Linkshell project", word: "project", home: "Linkshell", gone: VERSIONS },
  collection: { chip: "Collection", word: "collection", home: "Collections", gone: "Its documents and saved conversations are removed too" },
  document: { chip: "Document", word: "document", home: "Collections", gone: "Its file and passages are removed" },
};
const kindOf = (o: Item) => KINDS[o.store === "collections" ? o.kind ?? "collection" : o.store] ?? KINDS.library;

function about(o: Item) {
  const days = o.purge_at ? Math.ceil((o.purge_at - Date.now() / 1000) / 86400) : 0;
  return [
    o.store === "library" && (o.project || "unknown"), `deleted ${ago(o.deleted_at)}`, o.edited && "edited",
    o.purge_at && `deleted for good ${days <= 1 ? "within a day" : `in ${days} days`}`,
  ].filter(Boolean).join(" · ");
}
const status = (e: unknown) => (e instanceof ApiError ? e.status : 0);
const RUNNING = "Check that FlowlyStack is running.";

export default function Trash() {
  const client = useQueryClient(), title = useRef<HTMLHeadingElement>(null), rows = useRef<HTMLUListElement>(null);
  const list = useQuery({ queryKey: TRASH_LIST, queryFn: () => api<List>("trash"), gcTime: 0 });   // always asked when the page is opened
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set()), [busy, setBusy] = useState<ReadonlySet<string>>(new Set()), working = useRef(new Set<string>());
  const [ask, question] = useConfirm(), failed = useRef(false);
  if (list.data || list.isError) failed.current = !list.data;   // stays true while "Try again" is asking
  const items = list.data?.items ?? [], days = list.data?.days;
  const toggle = (id: string, on = !shown.has(id)) => setShown((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const keys = useListKeys(rows, items.map((o) => o.id), toggle);

  /** Loads the list and the count again. For an item that has left the Trash: closes it and returns what gets the focus, which is the name of
   *  the next item, else of the one before, else the page title. */
  const after = async (id: string, gone: boolean) => {
    const order = items.map((o) => o.id), i = order.indexOf(id);
    await refreshTrash(client);
    if (!gone && client.getQueryData<List>(TRASH_LIST)?.items.some((o) => o.id === id)) return null;
    toggle(id, false);
    client.setQueryData<List>(TRASH_LIST, (d) => (d?.items.some((o) => o.id === id) ? { ...d, items: d.items.filter((o) => o.id !== id) } : d));   // when the list could not be loaded again
    const left = new Set(client.getQueryData<List>(TRASH_LIST)?.items.map((o) => o.id));
    const next = [...order.slice(i + 1), ...order.slice(0, i).reverse()].find((x) => left.has(x));
    return rows.current?.querySelector<HTMLElement>(`[data-name="${CSS.escape(next ?? "")}"]`) ?? title.current;
  };

  const restore = async (o: Item, button: HTMLElement) => {
    if (working.current.has(o.id)) return;
    const { word, home } = kindOf(o), row = button.closest("li"), mark = () => setBusy(new Set(working.current));
    working.current.add(o.id);
    mark();
    let code = 200;
    try {
      await api(`trash/${encodeURIComponent(o.id)}/restore`, { method: "POST" });
      toast({ message: `Restored to ${home}.` });
    } catch (e) {
      code = status(e);
      toast({ kind: "failed", message: code !== 409 ? `Could not restore this ${word}.` : `Can't restore: ${o.store === "collections" ? (e as Error).message : `a ${word} with this id already exists`}.` });
    }
    const next = await after(o.id, code === 200 || code === 404);
    working.current.delete(o.id);
    mark();
    const at = document.activeElement;
    if (at && at !== document.body && !row?.contains(at)) return;   // the user has gone on to something else meanwhile
    if (next) next.focus(); else requestAnimationFrame(() => button.focus());   // the button can take the focus again once it is drawn as ready
  };

  const purge = (o: Item) => {
    const { word, gone } = kindOf(o);
    ask({
      title: "Delete forever", confirm: "Delete forever", message: `Delete this ${word} for good? ${gone} and can't be restored.`,
      run: async () => {
        let code = 200;
        try { await api(`trash/${encodeURIComponent(o.id)}`, { method: "DELETE" }); } catch (e) { code = status(e); }
        const left = code === 200 || code === 404;   // 404: it was already gone, so there is nothing to report
        if (!left) toast({ kind: "failed", message: `Couldn't delete this ${word}. ${RUNNING}` });
        return after(o.id, left);
      },
    });
  };

  const again = async () => {
    await refreshTrash(client);
    if (client.getQueryData(TRASH_LIST)) title.current?.focus();   // the button that had it is gone
  };

  const empty = () => ask({
    title: "Empty trash", confirm: "Empty trash",
    message: `Delete ${items.length} item${items.length === 1 ? "" : "s"} for good? This can't be undone, and their saved versions, documents and conversations are removed too.`,
    run: async () => {
      try { await api("trash", { method: "DELETE" }); } catch {
        toast({ kind: "failed", message: `Couldn't empty the trash. ${RUNNING}` });
        await refreshTrash(client);
        return;
      }
      setShown(new Set());
      client.setQueryData<List>(TRASH_LIST, (d) => d && { ...d, items: [] });
      await refreshTrash(client);
      return title.current;
    },
  });

  return (
    <div className="grid gap-6 p-6 max-sm:p-4">
      <PageHead title="Trash" titleRef={title}>
        {days !== undefined && `Deleted prompts, projects, collections and documents stay here ${days ? `for ${days} days, then are removed for good` : "until you remove them"}. Restore one to bring it back to where it came from.`}
      </PageHead>
      {!list.data ? (failed.current ? <Failed retry={again}>Could not load the trash.</Failed> : <Loading />)
        : !items.length ? <Empty>The trash is empty.</Empty>
        : (
          <section className="grid gap-3" aria-label="Deleted items">
            <div className="flex items-center justify-between gap-3">
              <p className="hint num">{items.length} in trash</p>
              <Button variant="destructive-outline" onClick={empty}>Empty trash</Button>
            </div>
            <ul ref={rows} className="panel overflow-hidden" onPointerMove={keys.onPointerMove}>
              {items.map((o, i) => (
                <Row
                  key={o.id} item={o} open={shown.has(o.id)} busy={busy.has(o.id)} lit={keys.at === i} still={keys.marked}
                  toggle={() => toggle(o.id)} restore={(button) => restore(o, button)} purge={() => purge(o)}
                />
              ))}
            </ul>
          </section>
        )}
      {question}
    </div>
  );
}

type RowProps = { item: Item; open: boolean; busy: boolean; lit: boolean; still: boolean; toggle: () => void; restore: (button: HTMLElement) => void; purge: () => void };

/** The name is the button that opens the row; it answers to the whole text beside Restore and Delete forever. */
function Row({ item: o, open, busy, lit, still, toggle, restore, purge }: RowProps) {
  const { chip, word, home } = kindOf(o), name = `trash-name-${o.id}`;
  const text = useQuery({ queryKey: ["trash-text", o.id], queryFn: () => api<{ text: string }>(`trash/${encodeURIComponent(o.id)}`), enabled: open });
  const full = open ? text.data?.text ?? (text.isError && !text.isFetching ? `Could not load this ${word}.` : null) : null;
  return (
    <li
      data-row={lit ? "lit" : still ? undefined : "hover"}
      className={cn("flex min-h-17 items-center gap-x-6 gap-y-3 border-b px-4 py-3 transition-colors duration-120 ease-(--ease) last:border-b-0 max-sm:flex-col max-sm:items-stretch", lit ? "bg-(--selected)" : !still && "hover:bg-(--hover)")}
    >
      <div className="relative grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <button
            type="button" id={name} data-name={o.id} aria-expanded={open} onClick={toggle}
            className="min-w-0 cursor-pointer rounded-sm text-left font-semibold text-base [overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2"
          >{o.title}</button>
          <Badge data-tone="plain">{chip}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="hint num [overflow-wrap:anywhere]">{about(o)}</p>
          {o.tags.map((t) => <Badge key={t} data-tone="plain" className="max-w-full"><span className="truncate">{t}</span></Badge>)}
        </div>
        {full === null
          ? <p className="line-clamp-2 [overflow-wrap:anywhere]">{o.preview}</p>
          : <div data-text className="relative z-1 mt-1 max-h-90 cursor-text overflow-y-auto whitespace-pre-wrap rounded-lg border bg-(--sunken) px-3 py-2.5 text-base leading-[1.55] [overflow-wrap:anywhere]">{full}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2 pointer-coarse:gap-4.5">
        <Button size="xs" variant="outline" className="h-6.5 px-2 sm:h-6.5" loading={busy} aria-describedby={name} title={`Restore to ${home}`} onClick={(e) => restore(e.currentTarget)}><RotateCcwIcon />Restore</Button>
        <Button size="icon-xs" variant="destructive-outline" className="size-6.5 sm:size-6.5" disabled={busy} aria-label="Delete forever" aria-describedby={name} title="Delete forever" onClick={purge}><Trash2Icon /></Button>
      </div>
    </li>
  );
}
