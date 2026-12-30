// Collections: the list, with search, Show and sorting kept in the address, the setup card, and New, Rename, star and Delete.
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon, SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { rememberList } from "@/lib/backhome";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { readAddress, replaceAddress, useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { refreshTrash } from "@/lib/trash";
import { useListKeys } from "@/shared/list-keys";
import { Empty, Failed, Loading, PageHead } from "@/shared/page";
import { SortRow } from "@/shared/sort-row";
import { COLUMNS, type Collection, type Filters, type List, SHOWS, type Show, hrefOf, listAddress, listPath, plural, readFilters, remember, sortedBy } from "./data";
import { NewCollection, Rename } from "./forms";
import { Rows } from "./rows";
import { SetupCard } from "./setup";

const now = () => readFilters(readAddress(location.hash).query);
const shows = Object.entries(SHOWS).map(([value, label]) => ({ value, label }));

export default function Collections() {
  const client = useQueryClient(), { query, parts } = useAddress(), f = readFilters(query);
  const set = (patch: Partial<Filters>) => replaceAddress(listAddress({ ...now(), ...patch }));
  const address = listAddress(f), here = parts.length === 0;
  useEffect(() => { if (here) rememberList(address); }, [address, here]);

  // Each set of filters has its own answer, so a slow, older one never replaces a newer one. While anything is being prepared, ask again
  const path = listPath(f);
  const list = useQuery({
    queryKey: ["collections", "list", path], queryFn: ({ signal }) => api<List>(path, { signal }), enabled: here, placeholderData: keepPreviousData,
    refetchInterval: (q) => (q.state.data?.items.some((c) => c.status === "preparing") ? 2000 : false),
  });
  const data = list.data, items = data?.items ?? [];
  useEffect(() => { if (data) remember(data.items); }, [data]);
  const failed = useRef(false);
  if (data || list.isError) failed.current = !data;   // stays true while "Try again" is asking

  // Search as you type
  const [text, setText] = useState(f.q), timer = useRef(0), field = useRef<HTMLInputElement>(null);
  const searchKey = useHotkeyLabel("search"), newKey = useHotkeyLabel("new");
  useEffect(() => setText(f.q), [f.q]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const search = (q: string) => {
    setText(q);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => set({ q }), 150);
  };

  const ul = useRef<HTMLUListElement>(null), title = useRef<HTMLHeadingElement>(null);
  const keys = useListKeys(ul, items.map((c) => c.id), (id) => { location.hash = hrefOf(id); }, field);

  const reload = () => client.invalidateQueries({ queryKey: ["collections", "list"] });
  /** Shows a change at once, in every answer that is kept. */
  const change = (id: string, star: boolean) => client.setQueriesData<List>({ queryKey: ["collections", "list"] }, (d) => d && { ...d, items: d.items.map((c) => (c.id === id ? { ...c, star } : c)) });
  const star = async (c: Collection) => {
    const on = !c.star;
    change(c.id, on);
    try { await api("collections/" + encodeURIComponent(c.id), { method: "PATCH", body: { star: on } }); } catch {
      change(c.id, !on);
      toast({ kind: "failed", message: "Could not save the star." });
    }
    await reload();
  };
  // Delete asks nothing: the toast has Undo, as in the released app
  const remove = async (c: Collection) => {
    const id = encodeURIComponent(c.id), order = items.map((x) => x.id), i = order.indexOf(c.id);
    try { await api("collections/" + id, { method: "DELETE" }); } catch (e) { toast({ kind: "failed", message: "Could not delete: " + (e as Error).message }); return; }
    toast({
      message: `Deleted “${c.name}”`, action: "Undo",
      onAction: async () => {
        try { await api(`trash/${id}/restore`, { method: "POST" }); } catch { toast({ kind: "failed", message: "Could not undo. Restore it from Trash." }); }
        await Promise.all([reload(), refreshTrash(client)]);
      },
    });
    await Promise.all([reload(), refreshTrash(client)]);
    // The row is gone, and the button that had the focus with it
    requestAnimationFrame(() => {
      const next = [order[i + 1], order[i - 1]].filter(Boolean).map((x) => ul.current?.querySelector<HTMLElement>(`[data-name="${CSS.escape(x)}"]`)).find(Boolean);
      (next ?? title.current)?.focus();
    });
  };

  const [adding, setAdding] = useState(false), [renaming, setRenaming] = useState<Collection>(), [naming, setNaming] = useState(false);
  const filtered = !!f.q || f.show !== "all";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-6 max-sm:p-4">
      <PageHead title="Collections" titleRef={title}>Import documents and chat with them, together with your prompts.</PageHead>
      <SetupCard chosen={reload} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <section aria-label="Filters" className="flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
          <InputGroup className="w-full sm:max-w-85 [&_input]:h-7.5">
            <InputGroupInput ref={field} type="search" data-search="" aria-label="Search collections" title={`Search (${searchKey})`} placeholder="Search collections" spellCheck={false} value={text} onChange={(e) => search(e.target.value)} />
            <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
            <InputGroupAddon align="inline-end"><Kbd aria-hidden="true">{searchKey}</Kbd></InputGroupAddon>
          </InputGroup>
          <Select items={shows} value={f.show} onValueChange={(v) => set({ show: (v ?? "all") as Show })}>
            <SelectTrigger aria-label="Show" className="min-h-8 w-auto min-w-32"><SelectValue /></SelectTrigger>
            <SelectPopup alignItemWithTrigger={false}>{shows.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectPopup>
          </Select>
          <div className="ms-auto flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
            {data && <p role="status" className="hint num">{plural(data.total, "collection")}</p>}
            <Button className="h-8" data-hotkey="new" data-new-collection="" title={`New collection (${newKey})`} onClick={() => setAdding(true)}><PlusIcon />New collection<Kbd aria-hidden="true">{newKey}</Kbd></Button>
          </div>
        </section>
        {!data ? (failed.current ? <Failed retry={() => list.refetch()}>Could not load the collections.</Failed> : <Loading />)
          : !items.length ? <Empty>{filtered ? "Nothing matches these filters." : "No collections yet."}</Empty>
          : (
            <section aria-label="Collections" className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <SortRow columns={COLUMNS} sorted={sortedBy(f)} dir={f.dir} choose={({ sort, dir }) => set({ sort, dir, chosen: true })} />
              <Rows
                items={items} list={ul} at={keys.at} marked={keys.marked} onPointerMove={keys.onPointerMove}
                star={star} remove={remove} rename={(c) => { setRenaming(c); setNaming(true); }}
              />
            </section>
          )}
      </div>
      <NewCollection open={adding} close={() => setAdding(false)} made={reload} />
      <Rename of={renaming} open={naming} close={() => setNaming(false)} renamed={reload} />
    </div>
  );
}
