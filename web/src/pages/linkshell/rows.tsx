// One row for each project. The row is a link to it, so ⌘ or Ctrl opens it in a new tab; the star and ⋯ sit above that link.
import { CheckIcon, CopyIcon, DownloadIcon, EllipsisIcon, StarIcon, Trash2Icon } from "lucide-react";
import type { PointerEvent, RefObject } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { ago } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Marked } from "@/shared/marked";
import { type Project, download, hrefOf, plural } from "./data";
import { Thumbnail } from "./thumb";

const ACTION = "relative z-1 size-6.5 shrink-0 text-(--soft) sm:size-6.5";
const EXPORTS = [
  ["md", "Export Markdown", "A spec pack to read or give to your own agent. Reference files are listed with their full paths on this computer."],
  ["json", "Export JSON", "The whole plan. Includes your reference files, and can be imported back as a new project."],
  ["zip", "Export to share (zip)", "To share: one zip with plan.md and an assets folder holding your reference files, with relative paths that work on any computer."],
] as const;

const meta = (p: Project) => [plural(p.blocks, "block"), p.frames ? plural(p.frames, "phase") : "", p.steps ? p.agents.join(", ") : "no prompts yet", `edited ${ago(p.updated_at)}`].filter(Boolean).join(" · ");

type Props = {
  items: Project[]; list: RefObject<HTMLUListElement | null>; at: number; marked: boolean; onPointerMove: (e: PointerEvent) => void;
  star: (p: Project) => void; duplicate: (p: Project) => void; remove: (p: Project) => void;
};

export function Rows({ items, list, at, marked, onPointerMove, star, duplicate, remove }: Props) {
  return (
    <ul ref={list} className="panel overflow-hidden" onPointerMove={onPointerMove}>
      {items.map((p, i) => {
        const finished = p.steps > 0 && p.done === p.steps, brief = p.hl?.snippet ? <Marked text={p.hl.snippet} /> : p.brief;
        return (
          <li
            key={p.id}
            data-row={at === i ? "lit" : marked ? undefined : "hover"}
            className={cn("relative grid min-h-17 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 border-b px-4 py-3 transition-colors duration-120 ease-(--ease) last:border-b-0 pointer-coarse:gap-x-5", at === i ? "bg-(--selected)" : !marked && "hover:bg-(--hover)")}
          >
            <Thumbnail thumb={p.thumb} className="sm:row-span-2" />
            <div className="grid min-w-0 gap-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <a href={hrefOf(p.id)} data-name={p.id} className="min-w-0 max-w-full truncate rounded-sm font-semibold text-base max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere] after:absolute after:inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2">
                  {p.hl?.title ? <Marked text={p.hl.title} /> : p.name}
                </a>
                {finished && <Badge data-tone="ok"><CheckIcon aria-hidden="true" />done</Badge>}
              </div>
              <p data-meta className="hint num [overflow-wrap:anywhere]">{meta(p)}</p>
            </div>
            <div className="flex items-center">
              <Button data-star="" size="icon-xs" variant="ghost" aria-pressed={p.star} aria-label={p.star ? "Remove star" : "Star"} title={p.star ? "Remove star" : "Star"} className={cn(ACTION, p.star && "text-(--star)")} onClick={() => star(p)}>
                <StarIcon className={cn(p.star && "fill-current")} />
              </Button>
              <Menu modal={false}>
                <MenuTrigger render={<Button size="icon-xs" variant="ghost" className={ACTION} aria-label="More" title="More" />}><EllipsisIcon /></MenuTrigger>
                <MenuPopup align="end" className="w-55">
                  <MenuItem className="cursor-pointer gap-2.5 px-2.5" onClick={() => duplicate(p)}><CopyIcon />Duplicate</MenuItem>
                  {EXPORTS.map(([format, name, title]) => <MenuItem key={format} title={title} className="cursor-pointer gap-2.5 px-2.5" onClick={() => download(p.id, format)}><DownloadIcon />{name}</MenuItem>)}
                  <MenuSeparator />
                  <MenuItem variant="destructive" className="cursor-pointer gap-2.5 px-2.5" onClick={() => remove(p)}><Trash2Icon />Delete</MenuItem>
                </MenuPopup>
              </Menu>
            </div>
            <div className="grid min-w-0 gap-1.5 max-sm:col-span-3 sm:col-span-2 sm:col-start-2">
              {p.steps > 0 && (
                <div data-progress className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <span aria-hidden="true" className="block h-1.5 w-28 shrink-0 overflow-hidden rounded-full bg-(--plain)"><span className="block h-full bg-(--ink)" style={{ width: `${Math.round((p.done / p.steps) * 100)}%` }} /></span>
                  <span className="hint num min-w-0 [overflow-wrap:anywhere]">{p.done} / {p.steps}{p.next && ` · next: ${p.next}`}</span>
                </div>
              )}
              {brief && <p data-brief className="truncate">{brief}</p>}
              {!!p.tags.length && <p data-tags className="flex flex-wrap gap-1.5">{p.tags.map((t, n) => <Badge key={n} data-tone="plain" className="max-w-full"><span className="truncate">{t}</span></Badge>)}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
