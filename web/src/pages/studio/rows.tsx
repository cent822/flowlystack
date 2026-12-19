// The list view: one row for each prompt. A row is a link to its prompt, so ⌘ or Ctrl opens it in a new tab.
import type { PointerEvent, RefObject } from "react";
import { Badge } from "@/components/ui/badge";
import { ago } from "@/lib/time";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/shared/copy-button";
import { Marked } from "@/shared/marked";
import { type Prompt, lineOf, promptHref } from "./data";
import { type Acts, Found, Star, StatusChip, TrashButton, here } from "./parts";

type Props = Acts & { items: Prompt[]; list: RefObject<HTMLUListElement | null>; at: number; marked: boolean; onPointerMove: (e: PointerEvent) => void };

export function Rows({ items, list, at, marked, onPointerMove, star, trash, opened }: Props) {
  return (
    <ul ref={list} className="panel overflow-hidden" onPointerMove={onPointerMove}>
      {items.map((o, i) => (
        <li
          key={o.id}
          data-row={at === i ? "lit" : marked ? undefined : "hover"}
          className={cn("relative flex min-h-17 items-center gap-3 border-b px-4 py-3 transition-colors duration-120 ease-(--ease) last:border-b-0 pointer-coarse:gap-5", at === i ? "bg-(--selected)" : !marked && "hover:bg-(--hover)")}
        >
          <Star on={o.meta.starred} toggle={() => star(o)} />
          <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <a
                href={promptHref(o.id)} data-name={o.id} onClick={(e) => { if (here(e)) opened(); }}
                className="min-w-0 max-w-full truncate rounded-sm font-semibold text-base after:absolute after:inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2"
              >{o.hl?.title ? <Marked text={o.hl.title} /> : o.title}</a>
              <StatusChip status={o.meta.status} />
              <span className="hint num min-w-0 [overflow-wrap:anywhere]">
                {[ago(o.updated), o.variables && `${o.variables} variable${o.variables === 1 ? "" : "s"}`, o.meta.target, o.derived_from && "from the Library"].filter(Boolean).join(" · ")}
              </span>
              {(o.hl?.tags ?? o.meta.tags).map((t, n) => <Badge key={n} data-tone="plain" className="max-w-full"><span className="truncate"><Marked text={t} /></span></Badge>)}
            </div>
            <p data-preview className="truncate"><Marked text={lineOf(o)} /></p>
            <Found o={o} />
          </div>
          <span className="relative z-1 shrink-0"><CopyButton text={o.text} name="Copy prompt" /></span>
          <TrashButton trash={() => trash(o)} />
        </li>
      ))}
    </ul>
  );
}
