// One row for each collection. The row is a link to it, so ⌘ or Ctrl opens it in a new tab; the star and ⋯ sit above that link.
import { BookOpenIcon, EllipsisIcon, PencilIcon, StarIcon, Trash2Icon } from "lucide-react";
import type { PointerEvent, RefObject } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { ago } from "@/lib/time";
import { cn } from "@/lib/utils";
import { type Collection, type Status, hrefOf, plural } from "./data";

const STATE: Record<Status, [word: string, tone: "ok" | "info" | "plain" | "bad"]> = {
  ready: ["Ready", "ok"], preparing: ["Preparing", "info"], waiting_model: ["Waiting for a model", "plain"],
  keyword: ["Keyword search", "plain"], empty: ["Add documents", "plain"], failed: ["Failed", "bad"],
};
/** A word and a dot; while preparing also how far it is, with a bar. */
function State({ c }: { c: Collection }) {
  const [word, tone] = STATE[c.status] ?? [c.status, "plain"], percent = c.status === "preparing" ? Math.round((c.progress || 0) * 100) : null;
  return (
    <div data-state className="grid justify-items-end gap-1.5 max-sm:justify-items-start">
      <Badge data-tone={tone}><span aria-hidden="true" className="size-2 rounded-full bg-current" />{word}{percent !== null && <span className="num">{percent}%</span>}</Badge>
      {percent !== null && <span aria-hidden="true" className="block h-2 w-28 overflow-hidden rounded-sm bg-(--plain)"><span className="block h-full bg-(--ink)" style={{ width: `${percent}%` }} /></span>}
    </div>
  );
}

const meta = (c: Collection) => (c.builtin
  ? `Library + Studio · ${plural(c.prompts ?? 0, "prompt")} · ${c.status === "keyword" ? "searched by keyword" : "always in sync"}`
  : [plural(c.documents, "document"), plural(c.passages, "passage"), c.failed ? `${c.failed} failed` : "", `edited ${ago(c.updated_at)}`].filter(Boolean).join(" · "));

const ACTION = "relative z-1 size-6.5 shrink-0 text-(--soft) sm:size-6.5";

type Props = {
  items: Collection[]; list: RefObject<HTMLUListElement | null>; at: number; marked: boolean; onPointerMove: (e: PointerEvent) => void;
  star: (c: Collection) => void; rename: (c: Collection) => void; remove: (c: Collection) => void;
};

export function Rows({ items, list, at, marked, onPointerMove, star, rename, remove }: Props) {
  return (
    <ul ref={list} className="panel overflow-hidden" onPointerMove={onPointerMove}>
      {items.map((c, i) => (
        <li
          key={c.id}
          data-row={at === i ? "lit" : marked ? undefined : "hover"}
          className={cn("relative flex min-h-17 items-start gap-3 border-b px-4 py-3 transition-colors duration-120 ease-(--ease) last:border-b-0 pointer-coarse:gap-5", at === i ? "bg-(--selected)" : !marked && "hover:bg-(--hover)")}
        >
          <BookOpenIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-(--soft) max-sm:hidden" strokeWidth={1.75} />
          <div className="flex min-w-0 flex-1 gap-3 max-sm:flex-col max-sm:gap-2">
            <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <a href={hrefOf(c.id)} data-name={c.id} className="min-w-0 max-w-full truncate rounded-sm font-semibold text-base max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2">{c.name}</a>
                {c.builtin && <Badge data-tone="plain" className="shrink-0">built in</Badge>}
              </div>
              <p data-meta className="hint num [overflow-wrap:anywhere]">{meta(c)}</p>
              {c.description && !c.builtin && <p data-description className="truncate">{c.description}</p>}
              {!!c.tags.length && <p data-tags className="flex flex-wrap gap-1.5">{c.tags.map((t, n) => <Badge key={n} data-tone="plain" className="max-w-full"><span className="truncate">{t}</span></Badge>)}</p>}
            </div>
            <State c={c} />
          </div>
          <Button data-star="" size="icon-xs" variant="ghost" aria-pressed={c.star} aria-label={c.star ? "Remove star" : "Star"} title={c.star ? "Remove star" : "Star"} className={cn(ACTION, c.star && "text-(--star)")} onClick={() => star(c)}>
            <StarIcon className={cn(c.star && "fill-current")} />
          </Button>
          <Menu modal={false}>
            <MenuTrigger render={<Button size="icon-xs" variant="ghost" className={ACTION} aria-label="More" title="More" />}><EllipsisIcon /></MenuTrigger>
            <MenuPopup align="end" className="w-55">
              <MenuItem className="cursor-pointer gap-2.5 px-2.5" onClick={() => rename(c)}><PencilIcon />Rename</MenuItem>
              {!c.builtin && <><MenuSeparator /><MenuItem variant="destructive" className="cursor-pointer gap-2.5 px-2.5" onClick={() => remove(c)}><Trash2Icon />Delete</MenuItem></>}
            </MenuPopup>
          </Menu>
        </li>
      ))}
    </ul>
  );
}
