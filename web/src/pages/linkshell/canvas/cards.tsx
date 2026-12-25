// The blocks: a coloured tile with the type's icon, the title, chips, a status badge (Prompt and the Brief: a click makes it Done or To do), a ⋯ button (the menu; not on the Brief)
// and four ports (drag from one to link). They are plain elements the canvas finds by their data attributes (input.ts); none of them is a tab stop: the Outline is the keyboard way to build.
// Colours are roles (variables), so a change of theme redraws nothing.
import { CheckIcon, EllipsisIcon, FileIcon, FileTextIcon, FlagIcon, ImageIcon, LinkIcon, MinusIcon, PlayIcon, StickyNoteIcon, TerminalIcon } from "lucide-react";
import { type ReactNode, memo } from "react";
import { RenameField } from "./rename";
import { cn } from "@/lib/utils";
import { hiddenIn } from "./geometry";
import type { Derived } from "./geometry";
import type { Block, BlockType, Plan, Side, Status } from "./types";

const ICON = { prompt: TerminalIcon, spec: FileTextIcon, reference: ImageIcon, start: FlagIcon, note: StickyNoteIcon };
const TILE: Record<BlockType, string> = { prompt: "bg-(--inf-bg) text-(--inf)", spec: "bg-(--link-bg) text-(--link)", reference: "bg-(--warn-bg) text-(--warn)", start: "bg-(--ok-bg) text-(--ok)", note: "bg-(--plain) text-(--soft)" };
export const TYPE_LABEL: Record<BlockType, string> = { prompt: "Prompt", spec: "Spec", reference: "Reference", start: "Brief", note: "Note" };
export const STATUS_LABEL: Record<Status, string> = { done: "Done", ready: "Ready", todo: "To do", skipped: "Skipped" };
export const PORT_AT: Record<Side, string> = { t: "-top-1 left-1/2 -ml-1", r: "-right-1 top-1/2 -mt-1", b: "-bottom-1 left-1/2 -ml-1", l: "-left-1 top-1/2 -mt-1" };
export const SIDES: Side[] = ["t", "r", "b", "l"];

const chip = "inline-flex h-5 max-w-full shrink-0 items-center gap-1 rounded-md bg-(--plain) px-1.5 font-medium text-(--soft) text-[12px] leading-none";
function Chips({ b, ctx }: { b: Block; ctx: number }) {
  const out: ReactNode[] = [];
  if (b.type === "prompt") { out.push(<span key="a" className={chip}>{b.agent || "claude"}</span>); if (ctx) out.push(<span key="c" className={cn(chip, "num")}>{ctx} ctx</span>); }
  else if (b.type === "reference") {
    const files = [...new Set([...(b.asset ? [b.asset] : []), ...(b.assets || [])])], links = [...new Set([...(b.url ? [b.url] : []), ...(b.urls || [])])];
    const many = (n: number, what: string, icon: ReactNode) => <span key={what} title={`${n} ${what}s`} className={cn(chip, "num")}>{icon}{n}</span>;
    if (files.length > 1) out.push(many(files.length, "file", <FileIcon className="size-2.5" aria-hidden="true" />));
    else if (files.length) out.push(<span key="f" className={chip}>{files[0].split(".").pop()!.toLowerCase().slice(0, 5) || "file"}</span>);
    if (links.length > 1) out.push(many(links.length, "link", <LinkIcon className="size-2.5" aria-hidden="true" />));
    else if (links.length) out.push(<span key="l" className={chip}>link</span>);
    if (!out.length) out.push(<span key="e" className={chip}>empty</span>);
  } else out.push(<span key="t" className={chip}>{b.chip || b.type}</span>);
  return <div className="flex min-w-0 flex-wrap gap-1 pe-5">{out}</div>;
}

const BADGE = {
  done: "border-(--ok) bg-(--ok) text-(--card)", ready: "border-(--inf) bg-(--inf-bg) text-(--inf)",
  todo: "border-(--line-strong) text-(--soft)", skipped: "border-(--line-strong) text-(--soft)",
};
const BADGE_TITLE: Record<Status, string> = { done: "Done. Click to mark To do.", ready: "Ready. Click to mark Done.", skipped: "Skipped. Click to mark Done.", todo: "To do. Click to mark Done." };
function Badge({ status }: { status: Status }) {
  return (
    <button type="button" tabIndex={-1} data-status-btn="" title={BADGE_TITLE[status]} aria-label={BADGE_TITLE[status]} className={cn("absolute top-2 right-2 grid size-5 cursor-pointer place-items-center rounded-full border-[1.5px] p-0 hover:brightness-95", BADGE[status])}>
      {status === "ready" ? <PlayIcon className="size-2.5 fill-current" /> : status === "skipped" ? <MinusIcon className="size-3" strokeWidth={2.5} /> : <CheckIcon className="size-3" strokeWidth={2.5} />}
    </button>
  );
}
/** The four ports of a block or frame: a side with a link is solid; the others show while the card is under the pointer or chosen, or while a link is dragged over it (a frame shows them when chosen). */
export function Ports({ used, frame = false }: { used?: Set<Side>; frame?: boolean }) {
  return SIDES.map((s) => (
    <span key={s} data-port={s} data-used={used?.has(s) || undefined}
      className={cn("absolute size-2 rounded-full border-[1.5px] border-(--line-strong) bg-(--card) after:absolute after:-inset-2 after:content-[''] data-near:border-(--koi) data-near:bg-(--koi)", frame ? "pointer-events-auto" : "", PORT_AT[s],
        used?.has(s) ? "border-(--soft) bg-(--soft)" : frame ? "hidden group-data-selected/frame:block group-data-drop/frame:block" : "hidden group-hover/card:block group-data-selected/card:block group-data-drop/card:block")} />
  ));
}

type Props = { b: Block; status: Status; ctx: number; used?: Set<Side>; selected: boolean; renaming: boolean; onRenamed: (text: string | null) => void };
const Card = memo(function Card({ b, status, ctx, used, selected, renaming, onRenamed }: Props) {
  const Icon = ICON[b.type], step = b.type === "prompt" || b.type === "start", note = b.type === "note";
  return (
    <div
      data-block={b.id} data-type={b.type} data-status={step ? status : undefined} data-selected={selected || undefined} role="group"
      aria-label={`${TYPE_LABEL[b.type]}: ${b.title}${step ? `, ${STATUS_LABEL[status]}` : ""}`}
      className={cn("group/card absolute overflow-visible rounded-lg border bg-(--card) shadow-(--sh-sm) data-selected:outline-2 data-selected:outline-offset-1 data-selected:outline-(--koi)", note ? "border-(--line) bg-(--plain)" : "border-(--line-strong)")}
      style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
    >
      {note ? (
        <div className="px-3 py-2.5 pe-7">
          {renaming ? <RenameField value={b.title} label="Sticky note text" className="font-medium text-[14px] leading-[1.35] text-(--text)" onDone={onRenamed} />
            : <p data-title="" className="line-clamp-3 font-medium text-[14px] leading-[1.35] text-(--text) [overflow-wrap:anywhere]">{b.title}</p>}
        </div>
      ) : (
        <div className="flex h-full items-start gap-2.5 p-3">
          <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", TILE[b.type])}><Icon className="size-4" aria-hidden="true" /></span>
          <div className="grid min-w-0 flex-1 content-between gap-1 self-stretch">
            {renaming ? <RenameField value={b.title} label="Block title" className="font-semibold text-[14px] leading-[1.3] text-(--text)" onDone={onRenamed} />
              : <p data-title="" className="line-clamp-2 pe-5 font-semibold text-[14px] leading-[1.3] text-(--text) [overflow-wrap:anywhere]">{b.title}</p>}
            <Chips b={b} ctx={ctx} />
          </div>
        </div>
      )}
      {step && <Badge status={status} />}
      {b.type === "start"
        ? <EllipsisIcon aria-hidden="true" className="absolute right-1.5 bottom-1.5 size-4 text-(--soft)" />
        : <button type="button" tabIndex={-1} data-more="" title="Card menu" aria-label="Card menu" className="absolute right-0.5 bottom-0.5 grid size-6 cursor-pointer place-items-center rounded-md p-0 text-(--soft) hover:bg-(--plain) hover:text-(--text)"><EllipsisIcon aria-hidden="true" className="size-4" /></button>}
      {!note && <Ports used={used} />}
    </div>
  );
});

export const Cards = memo(function Cards({ plan, d, selected, renaming, onRenamed }: { plan: Plan; d: Derived; selected: ReadonlySet<string>; renaming: string; onRenamed: (text: string | null) => void }) {
  return (
    <div>
      {plan.blocks.filter((b) => !hiddenIn(d.ix, b)).map((b) => <Card key={b.id} b={b} status={d.status.get(b.id) ?? "todo"} ctx={d.attached.get(b.id) ?? 0} used={d.used.get(b.id)} selected={selected.has(b.id)} renaming={b.id === renaming} onRenamed={onRenamed} />)}
    </div>
  );
});
