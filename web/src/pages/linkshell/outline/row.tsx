// One row of the Outline: a block (status dot for a Prompt and the Brief, the type tile, the title as a text field, "+N more", a chip, Open on the canvas and Delete) or a phase heading (its title,
// done / steps, Add a prompt to this phase, Remove the phase). The title is typed into a field of its own: what is typed is kept here, and only a finished title goes to the plan (outline.tsx), so a
// redraw never takes the text from under the cursor. Colours are roles, so day and night need no redraw.
import { ExternalLinkIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ICON, STATUS_LABEL, TILE, TYPE_LABEL } from "../canvas/cards";
import type { Status } from "../canvas/types";
import { StatusDot } from "../follow/rail";
import type { Row } from "./outline-edit.ts";

const field = "h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 text-[15px] outline-none read-only:cursor-default hover:border-(--line) focus-visible:border-(--line-strong) focus-visible:outline-2 focus-visible:-outline-offset-1";
const chip = "inline-flex h-5 max-w-full shrink-0 items-center rounded-md bg-(--plain) px-1.5 font-medium text-(--soft) text-[12px] leading-none";
const LEVEL = 20;   // px of indent per level

/** The title field: shows the plan's title; keeps what is typed while it has the focus; an empty title is never kept (the old one comes back when the field is left). */
function Title({ id, title, label, locked, className, onType }: { id: string; title: string; label: string; locked: boolean; className?: string; onType: (id: string, v: string) => void }) {
  const [value, setValue] = useState(title), box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (document.activeElement !== box.current) setValue(title); }, [title]);   // a change from outside (an Undo, another view)
  return (
    <input ref={box} data-title="" type="text" value={value} readOnly={locked} aria-label={label} spellCheck={false} autoComplete="off" className={cn(field, className)}
      onChange={(e) => { setValue(e.target.value); onType(id, e.target.value); }}
      onBlur={() => { if (!value.trim()) setValue(title); }} />
  );
}

const DOT_LABEL = (st: Status) => `${STATUS_LABEL[st]}. Click to mark ${st === "done" ? "To do" : "Done"}.`;

type BlockRow = Extract<Row, { kind: "block" }>;
export const BlockRowView = memo(function BlockRowView({ r, status, picked, locked, onType }: { r: BlockRow; status: Status; picked: boolean; locked: boolean; onType: (id: string, v: string) => void }) {
  const { b, depth, also } = r, Icon = ICON[b.type], step = b.type === "prompt" || b.type === "start", word = TYPE_LABEL[b.type];
  return (
    <li data-row={b.id} data-type={b.type} data-role={r.role} data-picked={picked || undefined} aria-label={`${word}: ${b.title}${step ? `, ${STATUS_LABEL[status]}` : ""}${picked ? ", selected" : ""}`}
      style={{ paddingInlineStart: depth * LEVEL + 8 }} className="group/row flex min-h-9 items-center gap-2 rounded-md pe-2 hover:bg-(--hover) data-picked:bg-(--selected)">
      {step
        ? <button type="button" data-act="status" data-status={status} disabled={locked} aria-label={DOT_LABEL(status)} title={DOT_LABEL(status)} className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:outline-2 disabled:cursor-default"><StatusDot status={status} /></button>
        : <span aria-hidden="true" className="size-6 shrink-0" />}
      <span aria-hidden="true" className={cn("grid size-6 shrink-0 place-items-center rounded-md", TILE[b.type])}><Icon className="size-3.5" /></span>
      <Title id={b.id} title={b.title} label={`${word} title`} locked={locked} onType={onType} />
      {also.length > 0 && <span data-also="" title={`Also used by ${also.map((x) => x.title).join(", ")}`} className="hint shrink-0 max-sm:sr-only">+{also.length} more</span>}
      <span className={cn(chip, "max-sm:hidden")}>{b.type === "prompt" ? b.agent || "claude" : word.toLowerCase()}</span>
      <span className="flex shrink-0 items-center gap-0.5">
        <Button type="button" variant="ghost" size="icon-xs" data-act="open" aria-label="Open on the canvas" title="Open on the canvas to edit the text"><ExternalLinkIcon /></Button>
        {b.type !== "start" && <Button type="button" variant="ghost" size="icon-xs" data-act="delete" disabled={locked} aria-label="Delete" title="Delete"><Trash2Icon /></Button>}
      </span>
    </li>
  );
});

export const PhaseRowView = memo(function PhaseRowView({ r, locked, onType }: { r: Extract<Row, { kind: "phase" }>; locked: boolean; onType: (id: string, v: string) => void }) {
  const { f, total, done } = r;
  return (
    <li data-row={f.id} data-phase="" aria-label={`Phase: ${f.title}, ${total ? `${done} of ${total} done` : "empty"}`} className="mt-2 flex min-h-9 items-center gap-2 rounded-md bg-(--sunken) px-2 first:mt-0">
      <span aria-hidden="true" className="size-6 shrink-0" />
      <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-md bg-(--plain) text-(--soft)"><span className="size-3 rounded-[3px] border-[1.5px] border-current" /></span>
      <Title id={f.id} title={f.title} label="Phase title" locked={locked} className="font-semibold" onType={onType} />
      <span data-count="" className="hint num shrink-0">{total ? `${done}/${total}` : "empty"}</span>
      <span className="flex shrink-0 items-center gap-0.5">
        <Button type="button" variant="ghost" size="icon-xs" data-act="addin" disabled={locked} aria-label="Add a prompt to this phase" title="Add a prompt to this phase"><PlusIcon /></Button>
        <Button type="button" variant="ghost" size="icon-xs" data-act="delphase" disabled={locked} aria-label="Remove the phase" title="Remove the phase (its blocks stay)"><Trash2Icon /></Button>
      </span>
    </li>
  );
});
