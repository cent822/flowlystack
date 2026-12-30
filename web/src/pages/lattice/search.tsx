// The Search box in the controls card (step 3): live as you type, a list of up to 8 of the items that are DRAWN (a word in a title, or the type's word), "N more match" under it, and the
// matches lit in the picture (up to 200, the rest dimmed). Arrow keys move in the list, Enter chooses (the first by default), Esc clears the text, the list and the lighting (L8-R14),
// and nothing else. Names are cut with "…", the whole name is the title (L8-R13). The box carries no `data-search`: the Search key opens the Find window instead (Q1).
import { useEffect, useId, useMemo, useState } from "react";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { useHotkeyLabel } from "@/lib/hotkeys";
import type { Snapshot } from "./data";
import { type DrawNode, type Subset } from "./subset";
import { NodeMark } from "./legend";
import { pick } from "./pick";
import { setSearch, useSearch } from "./store";

export const LISTED = 8, LIT = 200;
/** The drawn items that match: a word in the title, or the type's word ("tag", "document"); an entity also by its aliases. */
export function findDrawn(sub: Subset, text: string): DrawNode[] {
  const q = text.trim().toLowerCase();
  return q ? sub.nodes.filter((n) => n.n.toLowerCase().includes(q) || n.t.includes(q) || !!n.al?.some((a) => a.toLowerCase().includes(q))) : [];
}

export function Search({ snap, sub }: { snap: Snapshot; sub: Subset }) {
  const text = useSearch(), id = useId(), key = useHotkeyLabel("search"), [active, setActive] = useState(0);
  const found = useMemo(() => findDrawn(sub, text), [sub, text]), hits = found.slice(0, LISTED), open = !!text.trim();
  useEffect(() => setActive(0), [text]);
  const choose = (n: DrawNode | undefined) => { if (n) pick(snap, n.id); };
  return (
    <div className="grid gap-1.5" data-search-box="">
      <label htmlFor={id} className="font-semibold text-[15px] leading-[1.35]">Search</label>
      <InputGroup>
        <InputGroupInput
          id={id} type="search" autoComplete="off" spellCheck={false} placeholder="Find an item…" value={text} title={`Search (${key}) opens a search window`}
          role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && hits.length ? `${id}-${active}` : undefined}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") { e.preventDefault(); setSearch(""); }
            else if (e.key === "Enter" && hits.length) { e.preventDefault(); choose(hits[active]); }
            else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && hits.length) { e.preventDefault(); setActive((active + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length); }
          }}
        />
        <InputGroupAddon align="inline-end"><Kbd aria-hidden="true">{key}</Kbd></InputGroupAddon>
      </InputGroup>
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label="Matches" data-hits="" className="grid gap-0.5">
          {hits.map((n, i) => (
            <li key={n.id} id={`${id}-${i}`} role="option" aria-selected={i === active} data-hit={n.id} title={n.n}
              onMouseDown={(e) => e.preventDefault()} onClick={() => choose(n)}
              className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 font-medium text-[14px] leading-[1.35] hover:bg-(--hover) aria-selected:bg-(--selected)">
              <NodeMark n={n} /><span className="min-w-0 flex-1 truncate">{n.n}</span>
            </li>
          ))}
          {!hits.length && <li className="small" data-none="">Nothing visible matches. A hidden type or a lone item may.</li>}
          {found.length > LISTED && <li className="small" data-more="">{(found.length - LISTED).toLocaleString("en-US")} more match</li>}
        </ul>
      )}
    </div>
  );
}
