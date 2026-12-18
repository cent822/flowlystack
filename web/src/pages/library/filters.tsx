// The row above the list: search, Show, Project, Agent, the Tags panel, the tags picked and how many match.
import { SearchIcon, XIcon } from "lucide-react";
import { useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { cn } from "@/lib/utils";
import type { Count, Filters, List, Show } from "./data";

type Choice = { value: string | null; label: string };
function Pick({ name, value, choices, set, opened }: { name: string; value: string | null; choices: Choice[]; set: (value: string | null) => void; opened: (open: boolean) => void }) {
  return (
    <Select items={choices} value={value} onValueChange={(v) => set(v as string | null)} onOpenChange={opened}>
      <SelectTrigger aria-label={name} className="min-h-8 w-auto max-w-60 min-w-28"><SelectValue /></SelectTrigger>
      <SelectPopup alignItemWithTrigger={false}>
        {choices.map((c) => <SelectItem key={c.value ?? ""} value={c.value}>{c.label}</SelectItem>)}
      </SelectPopup>
    </Select>
  );
}

const SHOW: Choice[] = [{ value: "all", label: "All" }, { value: "starred", label: "Starred" }, { value: "edited", label: "Edited" }];
/** "All …", each name with its count, and the one in the address even when no prompt has it any more. */
const named = (all: string, counts: Count[], chosen: string): Choice[] => [
  { value: null, label: all }, ...counts.map((c) => ({ value: c.name, label: `${c.name} (${c.n})` })),
  ...(chosen && !counts.some((c) => c.name === chosen) ? [{ value: chosen, label: `${chosen} (0)` }] : []),
];

type Props = {
  filters: Filters; data: List | undefined; text: string; search: (text: string) => void; field: RefObject<HTMLInputElement | null>;
  set: (patch: Partial<Filters>) => void; opened: (open: boolean) => void;
};

export function FilterRow({ filters: f, data, text, search, field, set, opened }: Props) {
  const key = useHotkeyLabel("search");
  return (
    <section aria-label="Filters" className="flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
      <InputGroup className="w-full sm:max-w-85 [&_input]:h-7.5">
        <InputGroupInput ref={field} type="search" data-search="" aria-label="Search prompts" title={`Search (${key})`} placeholder="Search prompts, notes, tags" spellCheck={false} value={text} onChange={(e) => search(e.target.value)} />
        <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
        <InputGroupAddon align="inline-end"><Kbd aria-hidden="true">{key}</Kbd></InputGroupAddon>
      </InputGroup>
      <Pick name="Show" value={f.show} choices={SHOW} set={(v) => set({ show: (v ?? "all") as Show })} opened={opened} />
      <Pick name="Project" value={f.project || null} choices={named("All projects", data?.projects ?? [], f.project)} set={(v) => set({ project: v ?? "" })} opened={opened} />
      {((data?.agents.length ?? 0) > 1 || f.agent) && <Pick name="Agent" value={f.agent || null} choices={named("All agents", data?.agents ?? [], f.agent)} set={(v) => set({ agent: v ?? "" })} opened={opened} />}
      <Tags chosen={f.tags} all={data?.tags ?? []} set={(tags) => set({ tags })} />
      {f.tags.length > 0 && (
        <div role="group" aria-label="Selected tags" className="flex min-w-0 flex-wrap items-center gap-2 pointer-coarse:gap-5.5">
          {f.tags.map((t) => (
            <Button key={t} variant="outline" size="xs" className={cn(CHIP, "bg-(--selected)!")} title="Remove this tag filter" onClick={() => set({ tags: f.tags.filter((x) => x !== t) })}>
              <span className="truncate">{t}</span><XIcon />
            </Button>
          ))}
          {f.tags.length > 1 && <Button variant="outline" size="xs" className={CHIP} title="Clear all tag filters" onClick={() => set({ tags: [] })}>Clear</Button>}
        </div>
      )}
      {data && <p role="status" className="hint num ms-auto">{`${data.matched} of ${data.total}`}</p>}
    </section>
  );
}

const CHIP = "h-5.5 max-w-full gap-1 rounded-md px-2 text-xs sm:h-5.5";

/** Several tags can be picked while the panel stays open. A count is what you would get by adding that tag; 0 is dimmed. */
function Tags({ chosen, all, set }: { chosen: string[]; all: Count[]; set: (tags: string[]) => void }) {
  const [find, setFind] = useState(""), field = useRef<HTMLInputElement>(null), key = useHotkeyLabel("tags");
  const want = find.trim().toLowerCase(), shown = all.filter((t) => !want || t.name.toLowerCase().includes(want));
  return (
    <Popover>
      <PopoverTrigger data-tags-menu="" title={`Tags (${key})`} render={<Button variant="outline" className="h-8" />}>
        {chosen.length ? `Tags · ${chosen.length}` : `Tags${all.length ? ` (${all.length})` : ""}`}<Kbd aria-hidden="true">{key}</Kbd>
      </PopoverTrigger>
      <PopoverPopup align="start" aria-label="Tags" className="w-80 max-w-[calc(100vw-32px)]" initialFocus={field}>
        <div className="grid w-full gap-3">
          <Input ref={field} type="search" aria-label="Find a tag" placeholder="Find a tag" spellCheck={false} value={find} onChange={(e) => setFind(e.target.value)} />
          {shown.length ? (
            <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto p-0.5 pointer-coarse:gap-5.5">
              {shown.map((t) => {
                const on = chosen.includes(t.name);
                return (
                  <Button key={t.name} variant="outline" size="xs" aria-pressed={on} className={cn(CHIP, !on && !t.n && "opacity-50")} onClick={() => set(on ? chosen.filter((x) => x !== t.name) : [...chosen, t.name])}>
                    <span className="truncate">{t.name}</span><span className="num text-(--soft)">{t.n}</span>
                  </Button>
                );
              })}
            </div>
          ) : <p className="hint">{all.length ? "No tag matches." : "No tags yet."}</p>}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
