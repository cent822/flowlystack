// Prompt Studio: the prompts you write on purpose. Cards that load as you scroll, or a paged list, with search, status, Starred, tags and
// sorting, all kept in the address. The list does not refresh by itself when files change.
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon, SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, api } from "@/lib/api";
import { rememberList } from "@/lib/backhome";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { readAddress, replaceAddress, useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { refreshTrash } from "@/lib/trash";
import { useConfirm } from "@/shared/confirm";
import { useListKeys } from "@/shared/list-keys";
import { Empty, Failed, Loading, PageHead } from "@/shared/page";
import { Pager } from "@/shared/pager";
import { type Order, SortRow } from "@/shared/sort-row";
import { TagChips, TagPanel } from "@/shared/tags";
import { Cards } from "./card";
import { type Filters, type List, type Prompt, STATUS, listAddress, listPath, promptHref, readFilters, sortedBy } from "./data";
import { QuickAdd } from "./quick";
import { Rows } from "./rows";

const BATCH = 12, PER_PAGE = 30, VIEW = "flowlystack-studio-view", PLACE = "flowlystack-studio-restore", KEPT_MS = 30 * 60 * 1000;
type View = "cards" | "list";
const savedView = (): View => { try { return localStorage.getItem(VIEW) === "list" ? "list" : "cards"; } catch { return "cards"; } };

/** The filters as the address has them now: for code that runs later than the drawing it was made in. */
const now = () => readFilters(readAddress(location.hash).query);

/** Where the list was when a prompt was opened from it: how many batches, and the scroll place. Read once. */
function takePlace(key: string) {
  try {
    const place = JSON.parse(sessionStorage.getItem(PLACE) || "null") as { key: string; batches: number; top: number; at: number } | null;
    sessionStorage.removeItem(PLACE);
    return place && place.key === key && Date.now() - place.at < KEPT_MS ? place : null;
  } catch { return null; }
}

export default function Studio() {
  const client = useQueryClient(), { query, parts } = useAddress(), filters = readFilters(query), here = parts.length === 0;
  // "Updated at, newest first" leaves nothing in the address, so that it was chosen is kept here: a search then stays in that order.
  const [plain, setPlain] = useState(false), f: Filters = { ...filters, chosen: filters.chosen || plain };
  const [view, setView] = useState(savedView), cards = view === "cards";
  const address = listAddress({ ...f, page: cards ? 1 : f.page });
  const set = (patch: Partial<Filters>) => {
    replaceAddress(listAddress({ ...now(), chosen: now().chosen || plain, page: 1, ...patch }));
    if (cards) title.current?.closest("main")?.scrollTo({ top: 0 });   // other cards start at the top
  };
  useEffect(() => { if (here) rememberList(address); }, [address, here]);
  // Coming back from a prompt: the same cards and the same place. Any other way in starts afresh
  const [place] = useState(() => {
    const kept = takePlace(view + "|" + address);
    if (!kept) client.removeQueries({ queryKey: ["studio"] });
    return kept;
  });

  // Each set of filters has its own answer, so a slow, older one never replaces a newer one; the old list stays meanwhile.
  const batches = useInfiniteQuery({
    queryKey: ["studio", "cards", listPath(f, 1, BATCH)], enabled: cards && here, initialPageParam: 1, gcTime: KEPT_MS, placeholderData: keepPreviousData,
    queryFn: ({ pageParam, signal }) => api<List>(listPath(f, pageParam, BATCH), { signal }),
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });
  const rows = useQuery({
    queryKey: ["studio", "rows", listPath(f, f.page, PER_PAGE)], enabled: !cards && here, gcTime: KEPT_MS, placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api<List>(listPath(f, f.page, PER_PAGE), { signal }),
  });
  const list = cards ? batches : rows;
  const data = cards ? batches.data?.pages.at(-1) : rows.data;
  // An edit between two batches can shift a page: never show a prompt twice
  const items = cards ? [...new Map((batches.data?.pages.flatMap((p) => p.items) ?? []).map((o) => [o.id, o])).values()] : data?.items ?? [];
  const loaded = batches.data?.pages.length ?? 0;
  const failed = useRef(false);
  if (data || list.isError) failed.current = !data;   // stays true while "Try again" is asking
  useEffect(() => {   // a page that no longer exists becomes the last one
    if (!cards && rows.data && !rows.isPlaceholderData && rows.data.page !== now().page) replaceAddress(listAddress({ ...now(), page: rows.data.page }));
  }, [cards, rows.data, rows.isPlaceholderData]);

  // Cards: the next 12 as the end of the list nears the screen. After a failed batch only the button asks again
  const more = () => { if (cards && batches.hasNextPage && !batches.isFetching && !batches.isPlaceholderData && !batches.isFetchNextPageError) batches.fetchNextPage(); };
  const askMore = useRef(more);
  askMore.current = more;
  const [end, setEnd] = useState<HTMLDivElement | null>(null);
  useEffect(() => {   // watched anew after each batch, so a tall window fills itself
    if (!end) return;
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) askMore.current(); }, { root: end.closest("main"), rootMargin: "0px 0px 600px 0px" });
    seen.observe(end);
    return () => seen.disconnect();
  }, [end, loaded, batches.isFetching]);

  // Back to the place: first as many batches as were there, then the scroll
  const title = useRef<HTMLHeadingElement>(null), back = useRef(place);
  useEffect(() => {
    const to = back.current;
    if (!to || !items.length) return;
    if (cards && loaded < to.batches && batches.hasNextPage) { if (!batches.isFetching && !batches.isError) batches.fetchNextPage(); return; }
    back.current = null;
    requestAnimationFrame(() => title.current?.closest("main")?.scrollTo({ top: to.top }));
  });
  const opened = () => {
    try { sessionStorage.setItem(PLACE, JSON.stringify({ key: view + "|" + address, batches: loaded || 1, top: title.current?.closest("main")?.scrollTop ?? 0, at: Date.now() })); } catch { /* Back then starts at the top */ }
  };

  const [far, setFar] = useState(false);   // Back to top, after a long scroll through cards
  useEffect(() => {
    const main = title.current?.closest("main");
    if (!main) return;
    const look = () => setFar(main.scrollTop > 700);
    look();
    main.addEventListener("scroll", look, { passive: true });
    return () => main.removeEventListener("scroll", look);
  }, []);

  // Search as you type
  const [text, setText] = useState(f.q), timer = useRef(0), field = useRef<HTMLInputElement>(null), searchKey = useHotkeyLabel("search"), newKey = useHotkeyLabel("new");
  useEffect(() => setText(f.q), [f.q]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const search = (q: string) => {
    setText(q);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => set({ q }), 150);
  };

  const ul = useRef<HTMLUListElement>(null);
  const keys = useListKeys(ul, items.map((o) => o.id), (id) => { opened(); location.hash = promptHref(id); }, field, cards ? { more } : undefined);

  const reload = () => Promise.all([client.invalidateQueries({ queryKey: ["studio"] }), refreshTrash(client)]);
  /** Changes one prompt in every answer that is kept, without asking the server. */
  const change = (id: string, starred: boolean) => {
    const one = (l: List) => ({ ...l, items: l.items.map((o) => (o.id === id ? { ...o, meta: { ...o.meta, starred } } : o)) });
    client.setQueriesData<List | { pages: List[] }>({ queryKey: ["studio"] }, (d) => d && ("items" in d ? one(d) : { ...d, pages: d.pages.map(one) }));
  };
  const star = async (o: Prompt) => {
    const on = !o.meta.starred;
    change(o.id, on);
    try {
      await api("studio/" + encodeURIComponent(o.id), { method: "PATCH", body: { starred: on } });
      await client.invalidateQueries({ queryKey: ["studio"], refetchType: f.starred ? "active" : "none" });   // in Starred the card now leaves
    } catch (e) {
      change(o.id, !on);
      toast({ kind: "failed", message: `Could not change the star: ${(e as Error).message}` });
    }
  };

  const [ask, question] = useConfirm();
  const trash = (o: Prompt) => ask({
    title: "Move to trash", message: "Move this prompt to the trash? You can restore it from Trash.", confirm: "Move to trash",
    run: async () => {
      const id = encodeURIComponent(o.id), order = items.map((x) => x.id), i = order.indexOf(o.id);
      try { await api("studio/" + id, { method: "DELETE" }); } catch (e) {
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
      await reload();
      const next = [order[i + 1], order[i - 1]].filter(Boolean).map((x) => ul.current?.querySelector<HTMLElement>(`[data-name="${CSS.escape(x)}"]`)).find(Boolean);
      return next ?? title.current;
    },
  });

  const choose = ({ sort, dir }: Order) => {
    setPlain(sort === "updated" && dir === "desc");
    set({ sort, dir, chosen: true });
  };
  const look = (to: View) => {
    if (to === view) return;
    try { localStorage.setItem(VIEW, to); } catch { /* a convenience only */ }
    setView(to);
    replaceAddress(listAddress({ ...now(), chosen: now().chosen || plain, page: 1 }));
    title.current?.closest("main")?.scrollTo({ top: 0 });
  };
  const added = () => { client.removeQueries({ queryKey: ["studio"], type: "inactive" }); client.resetQueries({ queryKey: ["studio"] }); title.current?.closest("main")?.scrollTo({ top: 0 }); };

  const statuses = [{ value: "", label: "All statuses" }, ...Object.entries(STATUS).map(([value, label]) => {
    const n = data?.statuses.find((s) => s.name === value)?.n;
    return { value, label: n === undefined ? label : `${label} (${n})` };
  })];
  const acts = { items, list: ul, at: keys.at, marked: keys.marked, onPointerMove: keys.onPointerMove, star, trash, opened };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-6 max-sm:p-4">
      <PageHead title="Prompt Studio" titleRef={title}>The prompts you write on purpose and rely on. Keep every version and mark each one Draft, Refined or Final.</PageHead>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <section aria-label="Filters" className="flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
          <InputGroup className="w-full sm:max-w-85 [&_input]:h-7.5">
            <InputGroupInput ref={field} type="search" data-search="studio" aria-label="Search Studio prompts" title={`Search (${searchKey})`} placeholder="Search Studio prompts" spellCheck={false} value={text} onChange={(e) => search(e.target.value)} />
            <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
            <InputGroupAddon align="inline-end"><Kbd aria-hidden="true">{searchKey}</Kbd></InputGroupAddon>
          </InputGroup>
          <Select items={statuses} value={f.status} onValueChange={(v) => set({ status: (v as string | null) ?? "" })}>
            <SelectTrigger aria-label="Status" className="min-h-8 w-auto min-w-36"><SelectValue /></SelectTrigger>
            <SelectPopup alignItemWithTrigger={false}>{statuses.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectPopup>
          </Select>
          <Button variant="outline" className="h-8" aria-pressed={f.starred} onClick={() => set({ starred: !f.starred })}>Starred</Button>
          <TagPanel page="studio" chosen={f.tags} all={data?.tags ?? []} set={(tags) => set({ tags })} />
          <TagChips chosen={f.tags} set={(tags) => set({ tags })} />
          <div className="ms-auto flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
            {data && <p role="status" className="hint num">{`${data.matched} of ${data.total}`}</p>}
            <SegmentedControl role="group" aria-label="View" size="sm">
              {(["cards", "list"] as const).map((v) => <SegmentedControlItem key={v} aria-pressed={view === v} data-pressed={view === v ? "" : undefined} onClick={() => look(v)}>{v === "cards" ? "Cards" : "List"}</SegmentedControlItem>)}
            </SegmentedControl>
            <Button className="h-8" data-hotkey="new" title={`New prompt (${newKey})`} render={<a href="#/studio/new" />}><PlusIcon />New prompt<Kbd aria-hidden="true">{newKey}</Kbd></Button>
          </div>
        </section>
        {cards && <QuickAdd added={added} />}
        {!data ? (failed.current ? <Failed retry={() => list.refetch()}>The prompts could not be loaded.</Failed> : <Loading />)
          : !items.length ? <Empty>{data.total ? "Nothing matches these filters." : "No Studio prompts yet. Press New prompt to write your first one."}</Empty>
          : (
            <section aria-label="Studio prompts" className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <SortRow sorted={sortedBy(f)} dir={f.dir} searching={!!f.q} choose={choose} />
              {cards ? <Cards {...acts} /> : <Rows {...acts} />}
              {!cards && <Pager page={data.page} pages={data.pages} go={(n) => { set({ page: n }); title.current?.closest("main")?.scrollTo({ top: 0 }); }} />}
              {cards && (batches.isFetchNextPageError && !batches.isFetchingNextPage
                ? <div role="alert" className="flex flex-wrap items-center justify-center gap-3"><p className="hint">Couldn't load more</p><Button variant="outline" onClick={() => batches.fetchNextPage()}>Try again</Button></div>
                : <div ref={setEnd} data-end role="status" className="hint min-h-6 py-2 text-center">{batches.isFetchingNextPage ? "Loading more…" : !batches.hasNextPage && items.length > BATCH ? `That's all ${data.matched} prompts.` : ""}</div>)}
            </section>
          )}
      </div>
      {cards && far && <Button variant="outline" className="fixed right-6 bottom-6 z-30 shadow-(--sh-md)!" onClick={() => title.current?.closest("main")?.scrollTo({ top: 0, behavior: "smooth" })}>Back to top</Button>}
      {question}
    </div>
  );
}
