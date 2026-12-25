// The Find window (step 3): the Search key (Settings > Keyboard > Search) opens it in the middle of the screen, like ⌘K, over EVERY item of the graph, drawn or not, also in Full view
// (where the box is hidden) and not over another dialog. Ranked as ⌘K ranks (a name that starts with the word first), by name and by the type's word. Enter or a click chooses the item,
// which shows it again if a filter hid it (pick.ts). The count is read aloud on every keystroke. Built on CossUI's Command and lib/rank.ts.
import { useEffect, useMemo, useState } from "react";
import { Command, CommandDialog, CommandDialogPopup, CommandEmpty, CommandFooter, CommandInput, CommandItem, CommandList, CommandPanel } from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { dialogOpen, matches } from "@/lib/hotkeys";
import { type Findable, rank } from "@/lib/rank";
import { TYPE_LABEL, isType } from "./colours";
import type { Snapshot } from "./data";
import { NodeMark } from "./legend";
import { pick } from "./pick";

const TOP = 40;
type Item = Findable & { id: string; t: string; c?: [string, string]; word: string };

/** Mounted while the picture is shown; it listens for the Search key. */
export function Finder({ snap }: { snap: Snapshot }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || dialogOpen() || !matches(e, "search")) return;
      e.preventDefault();
      setOpen(true);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandDialogPopup aria-label="Find an item in Lattice"><Body snap={snap} done={(id) => { setOpen(false); pick(snap, id); }} /></CommandDialogPopup>
    </CommandDialog>
  );
}

const keys = "flex items-center gap-1 [&>kbd]:bg-(--card)";
function Body({ snap, done }: { snap: Snapshot; done: (id: string) => void }) {
  const items = useMemo<Item[]>(() => snap.nodes.map((n) => {
    const word = n.t === "entity" ? n.kl! : isType(n.t) ? TYPE_LABEL[n.t] : n.t;   // an entity says its kind ("Person"), not just "Entity"
    return { id: n.id, t: n.t, c: n.c, word, label: n.n || "", where: "", keywords: n.t === "entity" ? `entity ${word} ${(n.al || []).join(" ")}` : word };
  }), [snap]);
  const [text, setText] = useState(""), all = useMemo(() => (text.trim() ? rank(items, text) : []), [items, text]), shown = all.slice(0, TOP);
  const count = !text.trim() ? "" : all.length > TOP ? `${all.length.toLocaleString("en-US")} results · top ${TOP} shown` : `${all.length.toLocaleString("en-US")} result${all.length === 1 ? "" : "s"}`;
  return (
    <Command items={shown} mode="none" value={text} onValueChange={(v, { reason }) => { if (reason !== "item-press") setText(v); }} itemToStringValue={(c) => (c as Item).label}>
      <CommandInput
        aria-label="Find an item in Lattice" placeholder="Find a prompt, document, collection or tag…" spellCheck={false}
        onKeyDown={(e) => { if (e.key === "Tab") e.preventDefault(); if (e.key === "Home" || e.key === "End" || e.nativeEvent.isComposing || e.keyCode === 229) e.preventBaseUIHandler(); }}
      />
      <CommandPanel>
        <CommandEmpty>{text.trim() ? `Nothing matches “${text.trim()}”.` : `Type to search ${items.length.toLocaleString("en-US")} items, collections and tags.`}</CommandEmpty>
        <CommandList>
          {(c: Item) => (
            <CommandItem key={c.id} value={c} onClick={() => done(c.id)} className="min-h-8 cursor-pointer gap-2.5 px-2.5 font-medium data-highlighted:bg-(--selected) pointer-coarse:min-h-11 sm:min-h-8">
              <NodeMark n={c} />
              <span className="truncate" title={c.label}>{c.label}</span>
              <span className="small ms-auto shrink-0">{c.word}</span>
            </CommandItem>
          )}
        </CommandList>
      </CommandPanel>
      <CommandFooter className="relative justify-start gap-4 px-4 py-2.5 font-medium">
        <span className={keys}><Kbd>↑</Kbd><Kbd>↓</Kbd> move</span>
        <span className={keys}><Kbd>↵</Kbd> show it in the graph</span>
        <span className={keys}><Kbd>esc</Kbd> close</span>
        <span className="small ms-auto" data-count="" role="status" aria-live="polite">{count}</span>
      </CommandFooter>
    </Command>
  );
}
