// The version menu of the editor: the saved versions, newest first, each with a trash icon except the current one. A prompt that was never
// edited has the one line "Original". It is a popover, not a menu, because a row holds two buttons.
import { ChevronDownIcon, Trash2Icon } from "lucide-react";
import { type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { ago } from "@/lib/time";
import { cn } from "@/lib/utils";

export type Version = { hash: string; short: string; message: string; ts: number };

type Props = {
  versions: Version[];
  /** When the prompt was captured: the age of "Original". */
  captured: number;
  /** The older version on screen; none while the editor is. */
  shown?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pick: (version: Version, current: boolean) => void;
  remove: (version: Version) => void;
  popup: RefObject<HTMLDivElement | null>;
};

const ROW = "grid min-h-8 w-full min-w-0 cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2.5 py-1 text-left text-sm hover:bg-(--hover) focus-visible:outline-2 focus-visible:-outline-offset-2 pointer-coarse:min-h-11";

export function VersionMenu({ versions, captured, shown, open, onOpenChange, pick, remove, popup }: Props) {
  const label = !versions.length ? "Original" : shown ?? `${versions[0].short} · current`;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger data-versions="" title="Versions" render={<Button variant="outline" />}>
        <span className="num">{label}</span><ChevronDownIcon />
      </PopoverTrigger>
      <PopoverPopup ref={popup} align="start" aria-label="Versions" className="w-110 max-w-[calc(100vw-32px)] [--viewport-inline-padding:--spacing(1)] *:py-1">
        <ul className="grid max-h-80 w-full gap-0.5 overflow-y-auto">
          {!versions.length && (
            <li className={cn(ROW, "cursor-default bg-(--selected) hover:bg-(--selected)")}>
              <code className="text-[13px]">original</code><span className="truncate font-medium">Captured prompt</span><span className="hint num text-[13px]">{ago(captured)}</span>
            </li>
          )}
          {versions.map((v, i) => {
            const on = shown ? shown === v.short : i === 0;
            return (
              <li key={v.hash} data-version={v.hash} className="flex items-center gap-1 pointer-coarse:gap-3">
                <button type="button" aria-current={on || undefined} className={cn(ROW, on && "bg-(--selected) hover:bg-(--selected)")} onClick={() => pick(v, i === 0)}>
                  <code className="text-[13px]">{v.short}</code>
                  <span className="truncate font-medium" title={v.message}>{v.message}</span>
                  <span className="num whitespace-nowrap font-medium text-(--soft) text-[13px]">{ago(v.ts)}{i === 0 && " · current"}</span>
                </button>
                {i > 0
                  ? <Button size="icon-sm" variant="ghost" className="shrink-0 text-(--soft) hover:text-(--bad)" aria-label={`Delete version ${v.short}`} title="Delete this version" onClick={() => remove(v)}><Trash2Icon /></Button>
                  : <span aria-hidden="true" className="size-8 shrink-0 sm:size-7" />}
              </li>
            );
          })}
        </ul>
      </PopoverPopup>
    </Popover>
  );
}
