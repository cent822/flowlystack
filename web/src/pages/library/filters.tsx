// The row above the list: search, Show, Project, Agent, the Tags panel, the tags picked and how many match.
import { SearchIcon } from "lucide-react";
import type { RefObject } from "react";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { TagChips, TagPanel } from "@/shared/tags";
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
      <TagPanel page="prompts" chosen={f.tags} all={data?.tags ?? []} set={(tags) => set({ tags })} />
      <TagChips chosen={f.tags} set={(tags) => set({ tags })} />
      {data && <p role="status" className="hint num ms-auto">{`${data.matched} of ${data.total}`}</p>}
    </section>
  );
}
