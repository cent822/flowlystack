// Linkshell: the list of projects, with search, Show, tags, sorting and the page kept in the address, and New project, Import, star, Duplicate,
// Export and Delete. A project's own page is not rebuilt yet. The list does not refresh by itself when files change: there is no signal for it.
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon, SearchIcon, UploadIcon } from "lucide-react";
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
import { useConfirm } from "@/shared/confirm";
import { useListKeys } from "@/shared/list-keys";
import { Empty, Failed, Loading, PageHead } from "@/shared/page";
import { Pager } from "@/shared/pager";
import { SortRow } from "@/shared/sort-row";
import { TagChips, TagPanel } from "@/shared/tags";
import { COLUMNS, type Filters, type List, PAGE_SIZE, type Project, SHOWS, hrefOf, listAddress, listPath, plural, readFilters, remember, sortedBy } from "./data";
import { NewProject } from "./forms";
import { Rows } from "./rows";

const now = () => readFilters(readAddress(location.hash).query);
const shows = Object.entries(SHOWS).map(([value, label]) => ({ value, label }));

export default function Linkshell() {
  const client = useQueryClient(), { query } = useAddress(), f = readFilters(query);
  const set = (patch: Partial<Filters>) => replaceAddress(listAddress({ ...now(), page: 1, ...patch }));
  const address = listAddress(f);
  useEffect(() => { rememberList(address); }, [address]);

  // Each set of filters has its own answer, so a slow, older one never replaces a newer one; the old list stays meanwhile.
  const path = listPath(f);
  const list = useQuery({ queryKey: ["linkshell", "list", path], queryFn: ({ signal }) => api<List>(path, { signal }), placeholderData: keepPreviousData });
  const data = list.data, items = data?.items ?? [], pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  useEffect(() => { if (data) remember(data.items); }, [data]);
  const failed = useRef(false);
  if (data || list.isError) failed.current = !data;   // stays true while "Try again" is asking
  useEffect(() => {   // a page that no longer exists becomes the last one
    if (data && !list.isPlaceholderData && now().page > pages) replaceAddress(listAddress({ ...now(), page: pages }));
  }, [data, list.isPlaceholderData, pages]);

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
  const keys = useListKeys(ul, items.map((p) => p.id), (id) => { location.hash = hrefOf(id); }, field);

  const reload = () => Promise.all([client.invalidateQueries({ queryKey: ["linkshell", "list"] }), refreshTrash(client)]);
  /** Shows a change at once, in every answer that is kept. */
  const change = (id: string, star: boolean) => client.setQueriesData<List>({ queryKey: ["linkshell", "list"] }, (d) => d && { ...d, items: d.items.map((p) => (p.id === id ? { ...p, star } : p)) });
  const star = async (p: Project) => {
    const on = !p.star;
    change(p.id, on);
    try { await api("linkshell/" + encodeURIComponent(p.id), { method: "PATCH", body: { star: on } }); } catch {
      change(p.id, !on);
      toast({ kind: "failed", message: "Could not save the star." });
    }
    await reload();
  };
  const duplicate = async (p: Project) => {
    try {
      const c = await api<{ project: { name: string } }>("linkshell", { method: "POST", body: { duplicate_of: p.id } });
      await reload();
      toast({ message: `Duplicated as “${c.project.name}”` });
    } catch (e) { toast({ kind: "failed", message: "Could not duplicate: " + (e as Error).message }); }
  };
  const [ask, question] = useConfirm();
  const remove = (p: Project) => ask({
    title: "Move to trash", message: "Move this project to the trash? You can restore it from Trash.", confirm: "Move to trash",
    run: async () => {
      const id = encodeURIComponent(p.id), order = items.map((x) => x.id), i = order.indexOf(p.id);
      try { await api("linkshell/" + id, { method: "DELETE" }); } catch (e) {
        toast({ kind: "failed", message: "Could not delete: " + (e as Error).message });
        return;
      }
      toast({
        message: `Deleted “${p.name}”`, action: "Undo",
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

  // Import: a file of Export JSON becomes a NEW project, which then opens
  const picker = useRef<HTMLInputElement>(null);
  const importFile = async (file: File) => {
    let data: unknown;
    try { data = JSON.parse(await file.text()); } catch { toast({ kind: "failed", message: "That file is not a Linkshell export (not valid JSON)." }); return; }
    try {
      const p = await api<{ project: { id: string; name: string } }>("linkshell/import", { method: "POST", body: data });
      toast({ message: `Imported as “${p.project.name}”.` });
      await reload();
      location.hash = hrefOf(p.project.id);
    } catch (e) { toast({ kind: "failed", message: "Could not import: " + (e as Error).message }); }
  };

  const [adding, setAdding] = useState(false), filtered = !!f.q || f.show !== "all" || !!f.tags.length;
  const tags = Object.entries(data?.tags ?? {}).map(([name, n]) => ({ name, n })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-6 max-sm:p-4">
      <PageHead title="Linkshell" titleRef={title}>Plan a project as linked prompt blocks before you build, then follow it step by step.</PageHead>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <section aria-label="Filters" className="flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
          <InputGroup className="w-full sm:max-w-85 [&_input]:h-7.5">
            <InputGroupInput ref={field} type="search" data-search="linkshell" aria-label="Search projects and blocks" title={`Search (${searchKey})`} placeholder="Search projects and blocks" spellCheck={false} value={text} onChange={(e) => search(e.target.value)} />
            <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
            <InputGroupAddon align="inline-end"><Kbd aria-hidden="true">{searchKey}</Kbd></InputGroupAddon>
          </InputGroup>
          <Select items={shows} value={f.show} onValueChange={(v) => set({ show: ((v as string | null) ?? "all") as Filters["show"] })}>
            <SelectTrigger aria-label="Show" className="min-h-8 w-auto min-w-36"><SelectValue /></SelectTrigger>
            <SelectPopup alignItemWithTrigger={false}>{shows.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectPopup>
          </Select>
          <TagPanel page="linkshell" chosen={f.tags} all={tags} set={(t) => set({ tags: t })} />
          <TagChips chosen={f.tags} set={(t) => set({ tags: t })} />
          <div className="ms-auto flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
            {data && <p role="status" className="hint num">{plural(data.total, "project")}</p>}
            <Button variant="outline" className="h-8" title="Import a Linkshell JSON file (from Export JSON) as a new project. Your existing projects are not changed." onClick={() => picker.current?.click()}><UploadIcon />Import</Button>
            <Button className="h-8" data-hotkey="new" data-new-project="" title={`New project (${newKey})`} onClick={() => setAdding(true)}><PlusIcon />New project<Kbd aria-hidden="true">{newKey}</Kbd></Button>
            <input ref={picker} type="file" accept=".json,application/json" hidden aria-hidden="true" tabIndex={-1} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) importFile(file); }} />
          </div>
        </section>
        {!data ? (failed.current ? <Failed retry={() => list.refetch()}>Could not load the projects.</Failed> : <Loading />)
          : !items.length ? <Empty>{filtered ? "Nothing matches these filters." : "No projects yet. Press New project to plan your first one."}</Empty>
          : (
            <section aria-label="Projects" className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <SortRow columns={COLUMNS} sorted={sortedBy(f)} dir={f.dir} choose={({ sort, dir }) => set({ sort, dir, chosen: true })} />
              <Rows items={items} list={ul} at={keys.at} marked={keys.marked} onPointerMove={keys.onPointerMove} star={star} duplicate={duplicate} remove={remove} />
              <Pager page={data.page} pages={pages} go={(n) => { set({ page: n }); title.current?.closest("main")?.scrollTo({ top: 0 }); }} />
            </section>
          )}
      </div>
      <NewProject open={adding} close={() => setAdding(false)} made={reload} />
      {question}
    </div>
  );
}
