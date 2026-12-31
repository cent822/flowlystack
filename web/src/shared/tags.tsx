// Filtering a list by tags: the button with its panel ("Find a tag"), and the chips of the tags picked. Prompt Library and Prompt Studio.
import { XIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { cn } from "@/lib/utils";

const CHIP = "h-5.5 max-w-full gap-1 rounded-md px-2 text-xs sm:h-5.5";

type Props = { chosen: string[]; set: (tags: string[]) => void };

/** Several tags can be picked while the panel stays open. A count is what you would get by adding that tag; 0 is dimmed.
 *  `page`: whose panel this is, for the ⌘K Tags entries. */
export function TagPanel({ chosen, all, set, page }: Props & { all: { name: string; n: number }[]; page: string }) {
  const [find, setFind] = useState(""), field = useRef<HTMLInputElement>(null), key = useHotkeyLabel("tags");
  const want = find.trim().toLowerCase(), shown = all.filter((t) => !want || t.name.toLowerCase().includes(want));
  return (
    <Popover>
      <PopoverTrigger data-tags-menu={page} title={`Tags (${key})`} render={<Button variant="outline" className="h-8" />}>
        {chosen.length ? `Tags · ${chosen.length}` : `Tags${all.length ? ` (${all.length})` : ""}`}<Kbd aria-hidden="true">{key}</Kbd>
      </PopoverTrigger>
      <PopoverPopup align="start" aria-label="Tags" className="w-80 max-w-[calc(100vw-32px)]" initialFocus={field}>
        <div className="grid w-full gap-3">
          <Input ref={field} type="search" aria-label="Find a tag" placeholder="Find a tag" spellCheck={false} value={find} onChange={(e) => setFind(e.target.value)} />
          {shown.length ? (
            <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto p-0.5 pointer-coarse:gap-5.5">
              {shown.map((t) => {
                const on = chosen.includes(t.name);
                return (
                  <Button key={t.name} variant="outline" size="xs" aria-pressed={on} className={cn(CHIP, !on && !t.n && "opacity-50")} onClick={() => set(on ? chosen.filter((x) => x !== t.name) : [...chosen, t.name])}>
                    <span className="truncate">{t.name}</span><span className="num text-(--soft)">{t.n}</span>
                  </Button>
                );
              })}
            </div>
          ) : <p className="hint">{all.length ? "No tag matches." : "No tags yet."}</p>}
        </div>
      </PopoverPopup>
    </Popover>
  );
}

/** The tags picked, each with ×; Clear from two on. */
export function TagChips({ chosen, set }: Props) {
  if (!chosen.length) return null;
  return (
    <div role="group" aria-label="Selected tags" className="flex min-w-0 flex-wrap items-center gap-2 pointer-coarse:gap-5.5">
      {chosen.map((t) => (
        <Button key={t} variant="outline" size="xs" className={cn(CHIP, "bg-(--selected)!")} title="Remove this tag filter" onClick={() => set(chosen.filter((x) => x !== t))}>
          <span className="truncate">{t}</span><XIcon />
        </Button>
      ))}
      {chosen.length > 1 && <Button variant="outline" size="xs" className={CHIP} title="Clear all tag filters" onClick={() => set([])}>Clear</Button>}
    </div>
  );
}
