// The rows that are typed into: one line of text, a number, a large text. A number stays the text that was typed until Save, so "0." and an
// empty field can be typed; what it means is decided here, in one place.
import { CircleAlertIcon, InfoIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import type { NumberRow, Row } from "./sections";

/** Why this can't be saved as the number of this row, or "". A browser gives an empty text for something like "1e". */
export function wrongNumber(r: NumberRow, typed: unknown) {
  const text = String(typed ?? "").trim(), n = Number(text);
  if (text && n >= r.min && n <= r.max && (!r.whole || Number.isInteger(n))) return "";
  return `Type a ${r.whole ? "whole " : ""}number between ${r.min.toLocaleString("en-US")} and ${r.max.toLocaleString("en-US")}.`;
}
/** What a row's field means, to compare with what is saved: "0.40" is 0.4, and instructions of only spaces are none. A wrong number stays as typed. */
export function meaning(r: Row, typed: unknown) {
  if (r.kind === "number") return wrongNumber(r, typed) ? String(typed) : Number(typed);
  if (r.kind === "textarea") return String(typed).trim() ? typed : "";
  return typed;
}

/** The reason under a field, with an icon, read out at once. */
export const Reason = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="flex items-start gap-1.5 font-medium text-(--bad) text-xs [overflow-wrap:anywhere]"><CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span className="min-w-0">{children}</span></p>
);

// Leaving a field by pressing something else: the reason waits until that press is over, or it would move the button away under the mouse.
let pressed = false;
addEventListener("pointerdown", () => { pressed = true; }, true);
for (const over of ["pointerup", "pointercancel"]) addEventListener(over, () => { pressed = false; }, true);
const afterPress = (f: () => void) => { if (pressed) addEventListener("pointerup", () => setTimeout(f), { once: true }); else setTimeout(f); };

type Field = { id: string; describedBy: string; value: unknown; locked: boolean; error?: string; edit: (value: string) => void };
const BOX = "grid w-full max-w-90 gap-1.5 @2xl:w-90";

export function LineField({ row: r, id, describedBy, value, locked, error, edit, refuse }: Field & { row: Extract<Row, { kind: "text" | "number" }>; refuse: (why: string) => void }) {
  const number = r.kind === "number" ? r : undefined;
  return (
    <div className={BOX}>
      <Input
        data-field="" aria-labelledby={`${id}-name`} aria-describedby={`${describedBy}${error ? ` ${id}-why` : ""}`} aria-invalid={error ? true : undefined}
        value={String(value ?? "")} disabled={locked} spellCheck={false} autoComplete="off" onChange={(e) => edit(e.target.value)}
        {...(number ? { type: "number", min: number.min, max: number.max, step: number.step, className: "num", onBlur: (e) => { const why = wrongNumber(number, e.target.value); if (why) afterPress(() => refuse(why)); } }
          : { placeholder: (r as { placeholder?: string }).placeholder })}
      />
      {error && <Reason id={`${id}-why`}>{error}</Reason>}
    </div>
  );
}

/** Empty means the built-in text, shown in grey. The line beside Reset follows the field (S7). */
export function AreaField({ id, describedBy, value, locked, error, edit, builtIn }: Field & { builtIn?: string }) {
  const own = !!String(value ?? "").trim();
  return (
    <div className="grid gap-2">
      <Textarea
        data-field="" aria-labelledby={`${id}-name`} aria-describedby={`${describedBy}${error ? ` ${id}-why` : ""}`} aria-invalid={error ? true : undefined}
        className="sm:text-[15px]" style={{ minHeight: "10.25rem", maxHeight: "60dvh", padding: "10px 12px" }}
        value={String(value ?? "")} disabled={locked} spellCheck={false} placeholder={builtIn || "The built-in instructions are used."} onChange={(e) => edit(e.target.value)}
      />
      {error && <Reason id={`${id}-why`}>{error}</Reason>}
      <div className="flex min-h-6.5 flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" disabled={locked} onClick={() => edit("")}>Reset to default</Button>
        <span role="status" className="hint">{own ? "" : "Using the built-in text."}</span>
      </div>
    </div>
  );
}

/** A longer explanation behind a small "i". A tooltip opens for the mouse and the keyboard; a click or a tap opens it too, and then it stays
 *  until something else is pressed (or, by touch, the "i" again). */
export function Info({ about, children }: { about: string; children: string }) {
  const [open, setOpen] = useState(false), button = useRef<HTMLButtonElement>(null), popup = useRef<HTMLDivElement>(null), kept = useRef(false);
  useEffect(() => {
    if (!open) { kept.current = false; return; }
    const press = (e: PointerEvent) => { if (!button.current?.contains(e.target as Node) && !popup.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("pointerdown", press, true);
    return () => removeEventListener("pointerdown", press, true);
  }, [open]);
  return (
    <>
      <Tooltip open={open} onOpenChange={(v, why) => { if (v || why.reason === "escape-key" || why.reason === "trigger-focus" || !kept.current) setOpen(v); }}>
        <TooltipTrigger
          closeOnClick={false}
          render={<Button
            ref={button} variant="ghost" size="icon-xs" aria-label={`More about ${about}`} aria-describedby="set-tip"
            onClick={(e) => { const touch = (e.nativeEvent as PointerEvent).pointerType === "touch"; setOpen(!(touch && kept.current)); kept.current = true; }}
          />}
        ><InfoIcon /></TooltipTrigger>
        <TooltipPopup ref={popup} className="max-w-90 text-wrap"><span className="block whitespace-pre-line leading-normal">{children.replaceAll("\n", "\n\n")}</span></TooltipPopup>
      </Tooltip>
      <span id="set-tip" hidden>{children}</span>
    </>
  );
}
