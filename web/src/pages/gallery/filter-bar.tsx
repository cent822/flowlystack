// The filter bar: a chip for each agent (each file type in Documents mode), in Documents mode a chip for each collection when there are two or more (a document in two
// collections counts in both), then one removable chip for each filter that is set. It crosses the slides.
import { XIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { Button } from "@/components/ui/button";
import { agentColour, groupColour } from "./chart-parts";
import { type Snapshot, isDocs } from "./data";
import { wordsOf } from "./mode";
import { type Filters, clearAll, clearFilter, filtered, toggleAgent, toggleCol } from "./store";
import { day, plural } from "./text";

const Dot = ({ colour }: { colour: string }) => <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: colour }} />;

export function FilterBar({ snap, filters, shown }: { snap: Snapshot; filters: Filters; shown: number }) {
  const words = wordsOf(snap), collections = isDocs(snap) && snap.collections.length > 1 ? snap.collections : [];
  const bar = useRef<HTMLDivElement>(null);
  // a chip that clears itself is gone: the focus goes to the first agent chip, so a keyboard user keeps their place
  const clear = (what: "range" | "word" | "cluster" | "sel" | "all") => {
    if (what === "all") clearAll(); else clearFilter(what);
    requestAnimationFrame(() => bar.current?.querySelector<HTMLElement>("[data-agent]")?.focus({ preventScroll: true }));
  };
  const set = (what: "range" | "word" | "cluster" | "sel", label: ReactNode, text: string, dot?: string) => (
    <Button key={what} size="xs" variant="outline" data-clear={what} title={what === "sel" ? "Clear this selection" : "Clear this filter"} onClick={() => clear(what)}>
      {dot && <Dot colour={dot} />}<span>{label}{text}</span><XIcon aria-hidden="true" />
    </Button>
  );
  return (
    <div ref={bar} role="region" aria-label="Filters" className="flex flex-wrap items-center gap-x-2 gap-y-2 border-y py-2">
      <span className="small me-1 uppercase tracking-wider">{words.type}</span>
      {snap.agents.map((a) => (
        <Button key={a} size="xs" variant="outline" data-agent={a} aria-pressed={filters.agents.includes(a)} onClick={() => toggleAgent(a)}>
          <Dot colour={agentColour(a)} />{a}
        </Button>
      ))}
      {collections.length > 0 && <span className="small ms-2 me-1 uppercase tracking-wider">Collection</span>}
      {collections.map((c) => (
        <Button key={c.id} size="xs" variant="outline" data-col={c.id} aria-pressed={filters.cols.includes(c.id)} title={plural(c.n, "document")} className="max-w-full" onClick={() => toggleCol(c.id)}>
          <span className="truncate">{c.name}</span>
        </Button>
      ))}
      {filters.range && set("range", "", `${day(new Date(filters.range[0]))} – ${day(new Date(filters.range[1]))}`)}
      {filters.word && set("word", "word: ", filters.word)}
      {filters.cluster != null && set("cluster", "", snap.clusters[filters.cluster]?.label || "group", groupColour(filters.cluster))}
      {filters.sel && set("sel", "", filters.sel.label)}
      <span className="ms-auto flex items-center gap-2">
        <span data-count="" className="small num">{shown.toLocaleString("en-US")} of {plural(snap.n, words.noun)}</span>
        {filtered(filters) && <Button size="xs" variant="outline" onClick={() => clear("all")}>Clear all</Button>}
      </span>
    </div>
  );
}
