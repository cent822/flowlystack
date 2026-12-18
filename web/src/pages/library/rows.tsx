// The rows of the Library list. A row is a link to its prompt, so ⌘ or Ctrl opens it in a new tab.
import { StarIcon, Trash2Icon } from "lucide-react";
import type { PointerEvent, RefObject } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ago } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Marked } from "@/shared/marked";
import type { Prompt } from "./data";

export const promptHref = (id: string) => "#/prompts/" + encodeURIComponent(id);

type Props = {
  items: Prompt[]; list: RefObject<HTMLUListElement | null>; at: number; marked: boolean;
  onPointerMove: (e: PointerEvent) => void; trash: (prompt: Prompt) => void;
};

export function Rows({ items, list, at, marked, onPointerMove, trash }: Props) {
  return (
    <ul ref={list} className="panel overflow-hidden" onPointerMove={onPointerMove}>
      {items.map((o, i) => (
        <li
          key={o.id}
          data-row={at === i ? "lit" : marked ? undefined : "hover"}
          className={cn("relative flex min-h-17 items-center gap-4 border-b px-4 py-3 transition-colors duration-120 ease-(--ease) last:border-b-0", at === i ? "bg-(--selected)" : !marked && "hover:bg-(--hover)")}
        >
          <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="flex min-w-0 max-w-full items-center gap-1.5">
                {o.meta.starred && <StarIcon role="img" aria-label="Starred" className="size-4 shrink-0 fill-(--star) text-(--star)" />}
                <a
                  href={promptHref(o.id)} data-name={o.id}
                  className="truncate rounded-sm font-semibold text-base after:absolute after:inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2"
                >{o.hl?.title ? <Marked text={o.hl.title} /> : o.title}</a>
              </span>
              <Badge data-tone="plain">{o.agent || "claude"}</Badge>
              <span className="hint num min-w-0 [overflow-wrap:anywhere]">{[o.project || o.model || "unknown", ago(o.updated), o.edited && "edited"].filter(Boolean).join(" · ")}</span>
              {(o.hl?.tags ?? o.meta.tags).map((t, n) => <Badge key={n} data-tone="plain" className="max-w-full"><span className="truncate"><Marked text={t} /></span></Badge>)}
            </div>
            <p data-preview className="truncate">{o.hl?.snippet ? <Marked text={o.hl.snippet} /> : o.preview}</p>
            {o.hl?.note && <p data-note className="hint truncate"><strong className="font-semibold">Note </strong><Marked text={o.hl.note} /></p>}
          </div>
          <Button
            size="icon-xs" variant="ghost" className="relative z-1 size-6.5 shrink-0 text-(--soft) hover:text-(--bad) sm:size-6.5"
            aria-label="Move to trash" title="Move to trash" onClick={() => trash(o)}
          ><Trash2Icon /></Button>
        </li>
      ))}
    </ul>
  );
}
