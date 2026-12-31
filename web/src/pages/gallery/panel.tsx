// The prompts (or documents) behind the filters: the newest 60. Prompts: Open goes to the prompt; Tag and Promote ask first and then save (actions/). While a group of near-identical
// prompts is selected, "Promote as one template" sits above the list. Documents: Open only, to the document's page in its first collection; nothing in Documents mode writes.
// Text only, never HTML.
import { StarIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useActions } from "./actions/context";
import { agentColour } from "./chart-parts";
import { type DocRow, type DocSnapshot, type Row, type Snapshot, isDocs } from "./data";
import { wordsOf } from "./mode";
import { type Filters, filtered } from "./store";
import { day } from "./text";

const SHOWN = 60;
const href = (id: string) => "#/prompts/" + encodeURIComponent(id);
const docHref = (r: DocRow) => `#/collections/${encodeURIComponent(r.cols[0])}/documents/${encodeURIComponent(r.id)}`;
const dot = (a: string, className = "") => <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${className}`} style={{ background: agentColour(a) }} />;

export function Panel({ snap, filters, kept, charts }: { snap: Snapshot; filters: Filters; kept: (Row | DocRow)[]; charts: boolean }) {
  const words = wordsOf(snap), any = filtered(filters), rows = [...kept].sort((a, b) => b.t - a.t).slice(0, SHOWN);
  const sub = !charts ? "" : any ? (kept.length > SHOWN ? `Showing the newest ${SHOWN}.` : "") : "Click anything in the charts to narrow this list.";
  const empty = any ? "Nothing matches these filters. Clear one above." : words.panelEmpty;
  return (
    <section aria-label={`Selected ${words.noun}s`} className="panel flex min-h-0 flex-col">
      <header className="grid gap-0.5 border-b p-4">
        <h2 className="font-semibold text-[17px] leading-[1.35]">{any ? `${kept.length.toLocaleString("en-US")} ${words.noun}${kept.length === 1 ? "" : "s"} match` : `Newest ${words.noun}s`}</h2>
        {sub && <p className="small">{sub}</p>}
      </header>
      {isDocs(snap) ? <DocItems snap={snap} rows={rows as DocRow[]} empty={empty} /> : <PromptItems snap={snap} filters={filters} rows={rows as Row[]} empty={empty} />}
    </section>
  );
}

function DocItems({ snap, rows, empty }: { snap: DocSnapshot; rows: DocRow[]; empty: string }) {
  const name = new Map(snap.collections.map((c) => [c.id, c.name]));
  return rows.length ? (
    <ul aria-label="Documents" className="min-h-0 flex-1 overflow-y-auto">
      {rows.map((r) => (
        <li key={r.id} data-row={r.id} className="grid gap-1 border-b px-4 py-3 last:border-b-0">
          <p className="small num flex items-start gap-1.5">{dot(r.a, "mt-1.5")}<span className="min-w-0 [overflow-wrap:anywhere]">{r.a} · {day(new Date(r.t))} · {r.w.toLocaleString("en-US")} words{r.cols.length > 0 && <> · {name.get(r.cols[0]) ?? ""}{r.cols.length > 1 && ` +${r.cols.length - 1}`}</>}</span></p>
          <p className="line-clamp-3 font-medium [overflow-wrap:anywhere]">{r.title}</p>
          <div className="flex flex-wrap gap-2">
            {r.cols.length > 0 && <a href={docHref(r)} title="Open this document" className={buttonVariants({ variant: "outline", size: "xs" })} aria-label={`Open ${r.title.slice(0, 60)}`}>Open</a>}
          </div>
        </li>
      ))}
    </ul>
  ) : <p className="hint p-4">{empty}</p>;
}

function PromptItems({ snap, filters, rows, empty }: { snap: Snapshot; filters: Filters; rows: Row[]; empty: string }) {
  const actions = useActions(), group = filters.sel?.src === "group" ? (filters.sel.key as number) : null;
  return (
    <>
      {group != null && !isDocs(snap) && snap.repeats[group] && (
        <div className="border-b px-4 py-3">
          <Button size="xs" variant="outline" data-bulk="" title="Save one prompt of this group as a template in Prompt Studio" onClick={() => actions.template(group)}>Promote as one template</Button>
        </div>
      )}
      {rows.length ? (
        <ul aria-label="Prompts" className="min-h-0 flex-1 overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id} data-row={r.id} className="grid gap-1 border-b px-4 py-3 last:border-b-0">
              <p className="small num flex items-center gap-1.5">{dot(r.a)}{r.a} · {day(new Date(r.t))}
                {r.star && <> · <StarIcon role="img" aria-label="Starred" className="size-3.5 fill-(--star) text-(--star)" /></>}</p>
              <p className="line-clamp-3 font-medium [overflow-wrap:anywhere]">{r.title || r.s}</p>
              <div className="flex flex-wrap gap-2">
                <a href={href(r.id)} className={buttonVariants({ variant: "outline", size: "xs" })} aria-label={`Open ${(r.title || r.s).slice(0, 60)}`}>Open</a>
                <Button size="xs" variant="outline" data-tag={r.id} title="Edit this prompt's tags" aria-label={`Tag ${(r.title || r.s).slice(0, 60)}`} onClick={() => actions.tag(r)}>Tag</Button>
                <Button size="xs" variant="outline" data-promote={r.id} title="Save a copy as a reusable prompt in Prompt Studio" aria-label={`Promote ${(r.title || r.s).slice(0, 60)}`} onClick={() => actions.promote(r)}>Promote</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="hint p-4">{empty}</p>}
    </>
  );
}
