// The cards view: a cover, the other pictures, title, tags, the prompt with its own Copy, and status, link and Trash. The whole card opens
// the prompt through its title link; a thumbnail only changes the cover on screen, and nothing is saved by it.
import { FileTextIcon, ImageIcon } from "lucide-react";
import { type PointerEvent, type RefObject, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/shared/copy-button";
import { Marked } from "@/shared/marked";
import { imageUrl } from "@/shared/pictures";
import { type Prompt, lineOf, promptHref } from "./data";
import { type Acts, Found, Star, StatusChip, TrashButton, here } from "./parts";

/** Without a picture the cover is one of four soft tints, chosen by the first tag. */
const TINTS = ["bg-(--inf-bg) text-(--inf)", "bg-(--link-bg) text-(--link)", "bg-(--warn-bg) text-(--warn)", "bg-(--plain) text-(--soft)"];
const tint = (name: string) => TINTS[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];
const SHOWN = 4;

type CardsProps = Acts & { items: Prompt[]; list: RefObject<HTMLUListElement | null>; at: number; marked: boolean; onPointerMove: (e: PointerEvent) => void };

export function Cards({ items, list, at, marked, onPointerMove, ...acts }: CardsProps) {
  return (
    <ul ref={list} onPointerMove={onPointerMove} className="grid grid-cols-[repeat(auto-fill,minmax(max(min(100%,270px),calc((100%-32px)/3)),1fr))] gap-4">
      {items.map((o, i) => <Card key={o.id} o={o} lit={at === i} marked={marked} {...acts} />)}
    </ul>
  );
}

function Card({ o, lit, marked, star, trash, opened }: Acts & { o: Prompt; lit: boolean; marked: boolean }) {
  const [shown, show] = useState("");
  const pictures = o.cover ? [o.cover, ...o.images.filter((x) => x !== o.cover)] : [];
  const cover = pictures.includes(shown) ? shown : pictures[0];
  const tags = o.hl?.tags ?? o.meta.tags;
  return (
    <li
      data-row={lit ? "lit" : marked ? undefined : "hover"}
      className={cn("panel relative flex min-w-0 scroll-my-9 flex-col overflow-hidden transition-[border-color,box-shadow] duration-120 ease-(--ease)", lit ? "border-(--focus)! outline-2 outline-(--focus)" : !marked && "hover:border-input! hover:shadow-(--sh-md)!")}
    >
      <div className={cn("aspect-video", !cover && cn("grid place-items-center", tint(o.meta.tags[0] ?? o.id)))}>
        {cover ? <img src={imageUrl(o.id, cover)} alt="" loading="lazy" className="size-full object-cover" /> : <FileTextIcon aria-hidden="true" className="size-8" strokeWidth={1.5} />}
      </div>
      {pictures.length > 0 && (
        <span data-count-pictures className="absolute top-2 left-2 inline-flex h-5.5 items-center gap-1 rounded-md border bg-(--card) px-1.5 font-medium text-(--soft) text-xs" title={`${pictures.length} picture${pictures.length === 1 ? "" : "s"}`}>
          <ImageIcon aria-hidden="true" className="size-3.5" />{pictures.length}
        </span>
      )}
      <Star on={o.meta.starred} toggle={() => star(o)} className="absolute! top-2 right-2 border-(--line)! bg-(--card)!" />
      {pictures.length > 1 && (
        <div className="flex gap-1.5 px-4 pt-3 pointer-coarse:gap-2">
          {pictures.slice(0, SHOWN).map((p, k) => (
            <button
              key={p} type="button" aria-label={`Show picture ${k + 1} of ${pictures.length}`} aria-pressed={p === cover} onClick={() => show(p)}
              className={cn("relative z-1 h-9 w-12 cursor-pointer overflow-hidden rounded-md border focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:h-11", p === cover && "outline-2 outline-(--ink)")}
            ><img src={imageUrl(o.id, p)} alt="" loading="lazy" className="size-full object-cover" /></button>
          ))}
          {pictures.length > SHOWN && <span className="hint num grid h-9 w-10 place-items-center">+{pictures.length - SHOWN}</span>}
        </div>
      )}
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_1fr_auto] gap-2 px-4 pt-3.5 pb-4">
        <h2 className="font-semibold text-[17px] leading-[1.35] [overflow-wrap:anywhere]">
          <a href={promptHref(o.id)} data-name={o.id} onClick={(e) => { if (here(e)) opened(); }} className="line-clamp-3 rounded-sm after:absolute after:inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:after:outline-2">
            {o.hl?.title ? <Marked text={o.hl.title} /> : o.title}
          </a>
        </h2>
        <div className="grid min-w-0 content-start gap-1">
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.slice(0, 3).map((t, n) => <Badge key={n} data-tone="plain" className="max-w-full"><span className="truncate"><Marked text={t} /></span></Badge>)}
              {tags.length > 3 && <Badge data-tone="plain">+{tags.length - 3}</Badge>}
            </div>
          )}
          <Found o={o} />
        </div>
        <div data-prompt className="grid content-start gap-1 rounded-lg border bg-(--page) p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="small">Prompt</span>
            <span className="relative z-1"><CopyButton text={o.text} className="h-6.5 gap-1.5 text-xs sm:h-6.5" /></span>
          </div>
          <p data-preview className={cn("text-(--soft) text-sm [overflow-wrap:anywhere]", cover ? "line-clamp-3" : "line-clamp-6")}><Marked text={lineOf(o)} /></p>
        </div>
        <div className="flex min-h-7 items-center gap-2">
          <StatusChip status={o.meta.status} />
          {o.link?.url && (
            <a href={o.link.url} target="_blank" rel="noopener noreferrer" title={o.link.title || o.link.url} className="relative z-1 min-w-0 truncate rounded-sm font-medium text-(--link) text-[13px] hover:underline pointer-coarse:py-3">{o.link.domain} ↗</a>
          )}
          <span className="ms-auto" />
          <TrashButton trash={() => trash(o)} />
        </div>
      </div>
    </li>
  );
}
