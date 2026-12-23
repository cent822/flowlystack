// The prompts behind the filters: the newest 60. Open goes to the prompt; Tag and Promote ask first and then save (actions/). While a group of near-identical prompts is
// selected, "Promote as one template" sits above the list. Text only, never HTML.
import { StarIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useActions } from "./actions/context";
import { agentColour } from "./chart-parts";
import type { Row, Snapshot } from "./data";
import { type Filters, filtered } from "./store";
import { day } from "./text";

const SHOWN = 60;
const href = (id: string) => "#/prompts/" + encodeURIComponent(id);

export function Panel({ snap, filters, kept, charts }: { snap: Snapshot; filters: Filters; kept: Row[]; charts: boolean }) {
  const actions = useActions(), group = filters.sel?.src === "group" ? (filters.sel.key as number) : null;
  const any = filtered(filters), rows = [...kept].sort((a, b) => b.t - a.t).slice(0, SHOWN);
  const sub = !charts ? "" : any ? (kept.length > SHOWN ? `Showing the newest ${SHOWN}.` : "") : "Click anything in the charts to narrow this list.";
  const empty = any ? "Nothing matches these filters. Clear one above." : "No prompts yet. Prompts you send to Claude, Codex or Open WebUI are captured here once the hook is set up.";
  return (
    <section aria-label="Selected prompts" className="panel flex min-h-0 flex-col">
      <header className="grid gap-0.5 border-b p-4">
        <h2 className="font-semibold text-[17px] leading-[1.35]">{any ? `${kept.length.toLocaleString("en-US")} ${kept.length === 1 ? "prompt" : "prompts"} match` : "Newest prompts"}</h2>
        {sub && <p className="small">{sub}</p>}
      </header>
      {group != null && snap.repeats[group] && (
        <div className="border-b px-4 py-3">
          <Button size="xs" variant="outline" data-bulk="" title="Save one prompt of this group as a template in Prompt Studio" onClick={() => actions.template(group)}>Promote as one template</Button>
        </div>
      )}
      {rows.length ? (
        <ul aria-label="Prompts" className="min-h-0 flex-1 overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id} data-row={r.id} className="grid gap-1 border-b px-4 py-3 last:border-b-0">
              <p className="small num flex items-center gap-1.5"><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: agentColour(r.a) }} />{r.a} · {day(new Date(r.t))}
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
    </section>
  );
}
