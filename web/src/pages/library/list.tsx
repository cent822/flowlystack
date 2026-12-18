// The Prompt Library: every captured prompt as a paged list, with search, filters, tags and sorting, all kept in the address.
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { rememberList } from "@/lib/backhome";
import { readAddress, replaceAddress, useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { refreshTrash } from "@/lib/trash";
import { useConfirm } from "@/shared/confirm";
import { useListKeys } from "@/shared/list-keys";
import { Empty, Failed, Loading, PageHead } from "@/shared/page";
import { Pager } from "@/shared/pager";
import { type Filters, type List, type Prompt, type Sort, listAddress, listPath, readFilters, sortedBy } from "./data";
import { FilterRow } from "./filters";
import { Rows, promptHref } from "./rows";
import { CaptureSetup } from "./setup";

/** The filters as the address has them now: for code that runs later than the drawing it was made in. */
const now = () => readFilters(readAddress(location.hash).query);

export default function Library() {
  const client = useQueryClient(), { query } = useAddress(), filters = readFilters(query);
  // "Updated at, newest first" leaves nothing in the address, so that it was chosen is kept here: a search then stays in that order.
  const [plain, setPlain] = useState(false), f: Filters = { ...filters, chosen: filters.chosen || plain };
  const set = (patch: Partial<Filters>) => replaceAddress(listAddress({ ...now(), chosen: now().chosen || plain, page: 1, ...patch }));

  // Not when it is drawn once with a prompt's address, just before the editor takes its place: that would forget the filters
  const address = listAddress(f), here = useAddress().parts.length === 0;
  useEffect(() => { if (here) rememberList(address); }, [address, here]);
  // The list. Each address has its own answer, so a slow, older one never replaces a newer one; the old rows stay meanwhile.
  const path = listPath(f);
  const list = useQuery({ queryKey: ["library", "list", path], queryFn: ({ signal }) => api<List>(path, { signal }), placeholderData: keepPreviousData });
  // New or changed files load the list again, but not under an open menu or question.
  const [menu, setMenu] = useState(false), [asking, setAsking] = useState(false), held = useRef<{ path: string; data?: List }>({ path: "" });
  if (!((menu || asking) && held.current.path === path)) held.current = { path, data: list.data };
  const data = held.current.data, items = data?.items ?? [];
  const failed = useRef(false);
  if (list.data || list.isError) failed.current = !list.data;   // stays true while "Try again" is asking
  useEffect(() => {   // a page that no longer exists becomes the last one
    if (list.data && !list.isPlaceholderData && list.data.page !== now().page) replaceAddress(listAddress({ ...now(), page: list.data.page }));
  }, [list.data, list.isPlaceholderData]);

  // Search as you type
  const [text, setText] = useState(f.q), timer = useRef(0);
  useEffect(() => setText(f.q), [f.q]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const search = (q: string) => {
    setText(q);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => set({ q }), 150);
  };

  // ⌘K "Capture setup" and old bookmarks: open the card, then drop the flag from the address
  const [open, setOpen] = useState(false), card = useRef<HTMLElement>(null), wanted = query.has("setup");
  useEffect(() => {
    if (!wanted) return;
    setOpen(true);
    replaceAddress(listAddress(now()));
    requestAnimationFrame(() => card.current?.scrollIntoView({ block: "start" }));
  }, [wanted]);

  const rows = useRef<HTMLUListElement>(null), field = useRef<HTMLInputElement>(null), title = useRef<HTMLHeadingElement>(null);
  const keys = useListKeys(rows, items.map((o) => o.id), (id) => { location.hash = promptHref(id); }, field);

  const reload = () => Promise.all([client.invalidateQueries({ queryKey: ["library"] }), refreshTrash(client)]);
  const [ask, question] = useConfirm();
  const trash = (o: Prompt) => {
    setAsking(true);
    ask({
      title: "Move to trash", message: "Move this prompt to the trash? You can restore it from Trash.", confirm: "Move to trash",
      gone: () => setAsking(false),
      run: async () => {
        const id = encodeURIComponent(o.id), order = items.map((x) => x.id), i = order.indexOf(o.id);
        try { await api("prompts/" + id, { method: "DELETE" }); } catch (e) {
          if (!(e instanceof ApiError && e.status === 404)) { toast({ kind: "failed", message: "Couldn't move to Trash" }); return; }
          await reload();   // it had gone already
          return title.current;
        }
        toast({
          message: "Moved to trash.", action: "Undo",
          onAction: async () => {
            try { await api(`trash/${id}/restore`, { method: "POST" }); } catch { toast({ kind: "failed", message: "Could not undo. Restore it from Trash." }); }
            await reload();
          },
        });
        setAsking(false);
        await reload();
        const next = [order[i + 1], order[i - 1]].filter(Boolean).map((x) => rows.current?.querySelector<HTMLElement>(`[data-name="${CSS.escape(x)}"]`)).find(Boolean);
        return next ?? title.current;
      },
    });
  };

  const sorted = sortedBy(f);
  const column = (sort: Sort, label: string) => {
    const on = sorted === sort, Arrow = f.dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
    const choose = () => {
      const dir = sort === "relevance" ? f.dir : on ? (f.dir === "asc" ? "desc" : "asc") : sort === "title" ? "asc" : "desc";
      setPlain(sort === "updated" && dir === "desc");
      set({ sort, dir, chosen: true });
    };
    return (
      <Button variant="ghost" size="sm" aria-pressed={on} onClick={choose}>
        {label}{on && sort !== "relevance" && <><Arrow /><span className="sr-only">{f.dir === "asc" ? "ascending" : "descending"}</span></>}
      </Button>
    );
  };
  const page = (n: number) => {
    set({ page: n });
    title.current?.closest("main")?.scrollTo({ top: 0 });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-6 max-sm:p-4">
      <PageHead title="Prompt Library" titleRef={title}>Every prompt you submit, saved as files on this machine. Open one to rewrite it, tag it and keep its version history.</PageHead>
      <CaptureSetup open={open} setOpen={setOpen} card={card} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <FilterRow filters={f} data={data} text={text} search={search} field={field} set={set} opened={setMenu} />
        {!data ? (failed.current ? <Failed retry={() => list.refetch()}>The prompts could not be loaded.</Failed> : <Loading />)
          : !items.length ? <Empty>{data.total ? "Nothing matches these filters." : "No prompts saved yet. Open Capture setup to turn on Live sync, install the hook or import past prompts."}</Empty>
          : (
            <section aria-label="Prompts" className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <div role="group" aria-label="Sort by" className="flex flex-wrap items-center gap-1 pointer-coarse:gap-4">
                {column("title", "Title")}
                {f.q && column("relevance", "Relevance")}
                <span className="ms-auto">{column("updated", "Updated at")}</span>
              </div>
              <Rows items={items} list={rows} at={keys.at} marked={keys.marked} onPointerMove={keys.onPointerMove} trash={trash} />
              <Pager page={data.page} pages={data.pages} go={page} />
            </section>
          )}
      </div>
      {question}
    </div>
  );
}
