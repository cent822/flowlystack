// The block panel: a 380px column over the right edge of the canvas (the whole canvas below about 640px), for the one block that is chosen: a Prompt, Spec, Reference, Note or the Brief. It is a named
// region, not a modal; the canvas keys wait while a field in it has the focus. Everything that changes the plan goes through the store's `edit` (graph fields), everything that changes text goes through
// Save (text-editor.tsx). The panel follows the choice and closes with it (the store sees to that); Esc leaves a field (the app's own Esc), Esc again clears the choice and so closes the panel.
import { ArrowDownToLineIcon, ArrowUpFromLineIcon, CheckIcon, CopyIcon, EllipsisIcon, FileTextIcon, FlagIcon, ImageIcon, StickyNoteIcon, TerminalIcon, XIcon } from "lucide-react";
import { type ComponentType, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { useHotkeyLabel } from "@/lib/hotkeys";
import { cn } from "@/lib/utils";
import type { Actions } from "../actions";
import { TYPE_LABEL as LABEL } from "../cards";
import { setFields } from "../panel-edit.ts";
import { type Store, useStore } from "../store";
import type { Block, BlockType } from "../types";
import { Context, StatusAgent } from "./fields";
import { NoteText } from "./note";
import { ReferencePanel } from "./reference";
import { type Ed, EditorDialogs, TextEditor, useTextEditor } from "./text-editor";

const ICON: Record<BlockType, ComponentType<{ className?: string }>> = { prompt: TerminalIcon, spec: FileTextIcon, reference: ImageIcon, start: FlagIcon, note: StickyNoteIcon };
const TILE: Record<BlockType, string> = { prompt: "bg-(--inf-bg) text-(--inf)", spec: "bg-(--link-bg) text-(--link)", reference: "bg-(--warn-bg) text-(--warn)", start: "bg-(--ok-bg) text-(--ok)", note: "bg-(--plain) text-(--soft)" };
export const PANEL_WIDTH = "w-95";

export function Panel({ store, actions }: { store: Store; actions: Actions | null }) {
  const { plan, panel } = useStore(store), b = plan.blocks.find((x) => x.id === panel);
  if (!b) return null;
  return <Open key={b.id} store={store} actions={actions} b={b} />;
}

function Open({ store, actions, b }: { store: Store; actions: Actions | null; b: Block }) {
  const { plan, panelSaid, focus, locked } = useStore(store), ed = useTextEditor(store, b, actions), top = useRef<HTMLInputElement>(null);
  const frame = plan.frames.find((f) => f.id === b.frame)?.title || "", text = b.type === "prompt" || b.type === "spec" || b.type === "start";
  const Icon = ICON[b.type];
  useEffect(() => {   // opened with the keyboard (Enter): the cursor goes to the title, or to the note's text
    if (!focus) return;
    store.focused();
    requestAnimationFrame(() => { if (b.type === "note") document.querySelector<HTMLTextAreaElement>("[data-note-text]")?.focus(); else { top.current?.focus(); top.current?.select(); } });
  }, [focus]);   // eslint-disable-line react-hooks/exhaustive-deps
  const meta = b.type === "note" ? "Sticky note" : [LABEL[b.type], frame, ed.versioned && ed.versions?.length ? `v${ed.versions.length}` : ""].filter(Boolean).join(" · ");
  return (
    <aside
      data-ctl="" data-panel={b.id} data-panel-type={b.type} aria-label={`${LABEL[b.type]} panel: ${b.title}`} role="region"
      className={cn("absolute inset-y-0 right-0 z-20 flex max-w-full flex-col border-l bg-(--card) shadow-(--sh-sm) max-sm:w-full", PANEL_WIDTH)}
    >
      <header className="flex items-start gap-2.5 border-b px-3 py-2.5">
        <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-md", TILE[b.type])}><Icon className="size-4" aria-hidden="true" /></span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          {b.type !== "note" && <Title store={store} b={b} field={top} />}
          <p data-panel-meta="" className="hint num truncate">{meta}</p>
        </div>
        {b.type !== "start" && (
          <Menu modal={false}>
            <MenuTrigger render={<Button size="icon-sm" variant="ghost" data-panel-more="" aria-label="More" title="More" />}><EllipsisIcon /></MenuTrigger>
            <MenuPopup align="end" className="w-48">
              <MenuItem data-panel-item="duplicate" disabled={locked} className="cursor-pointer gap-2.5 px-2.5" onClick={() => void actions?.duplicate(b.id)}>Duplicate block</MenuItem>
              <MenuItem data-panel-item="delete" disabled={locked} className="cursor-pointer gap-2.5 px-2.5" onClick={() => { actions?.choose([b.id]); actions?.remove(); }}>Delete block</MenuItem>
            </MenuPopup>
          </Menu>
        )}
        <Button size="icon-sm" variant="ghost" data-panel-close="" aria-label="Close panel" title="Close" onClick={() => { actions?.choose(); actions?.focus(); }}><XIcon /></Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3" data-panel-body="">
        {b.type === "prompt" && <StatusAgent store={store} b={b} />}
        {b.type === "note" ? <NoteText store={store} b={b} /> : b.type === "reference" ? <ReferencePanel store={store} b={b} /> : <TextEditor b={b} ed={ed} />}
        {b.type === "prompt" && <Context store={store} b={b} />}
      </div>
      <Footer store={store} b={b} ed={ed} text={text} said={panelSaid} />
      {text && <EditorDialogs b={b} ed={ed} />}
    </aside>
  );
}

function Title({ store, b, field }: { store: Store; b: Block; field: React.RefObject<HTMLInputElement | null> }) {
  const [value, setValue] = useState(b.title), { locked } = useStore(store);
  useEffect(() => { setValue(b.title); }, [b.title]);   // a rename on the canvas, or an Undo
  const keep = () => { const v = value.trim(); if (v && v !== b.title) store.edit((p) => setFields(p, b.id, { title: v }), "Renamed"); else setValue(b.title); };
  return (
    <input
      ref={field} data-panel-title="" aria-label="Title" spellCheck={false} disabled={locked} value={value} onChange={(e) => setValue(e.target.value)} onBlur={keep}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
      className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-semibold text-[15px] leading-[1.3] hover:border-(--line-strong) focus-visible:border-(--line-strong) focus-visible:outline-2 focus-visible:-outline-offset-1"
    />
  );
}

function Footer({ store, b, ed, text, said }: { store: Store; b: Block; ed: Ed; text: boolean; said: string }) {
  const copyKey = useHotkeyLabel("lscopy"), saveKey = useHotkeyLabel("save"), doneKey = useHotkeyLabel("paneldone"), { locked } = useStore(store);
  const studio = b.type === "prompt" || b.type === "spec";
  return (
    <footer className="grid gap-2 border-t px-3 py-2.5">
      {studio && (
        <div className="flex flex-wrap gap-2">
          {b.type === "prompt" && <Button size="sm" variant="outline" data-from-studio="" disabled={locked} onClick={ed.fromStudio} title="Load a Studio prompt into this block"><ArrowDownToLineIcon /><span>From Studio</span></Button>}
          <Button size="sm" variant="outline" data-to-studio="" onClick={() => void ed.toStudio()} title="Save this text to Prompt Studio"><ArrowUpFromLineIcon /><span>Save to Studio</span></Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <p data-panel-status="" role="status" aria-live="polite" className="hint min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]">{said}</p>
        <div className="ms-auto flex flex-wrap items-center gap-2">
        {b.type === "prompt" && (
          <Button size="sm" variant="outline" data-copy="" data-hotkey="lscopy" title={`Copy the prompt with its context (${copyKey})`} onClick={(e) => void ed.copy(e.currentTarget)}>
            {ed.copied ? <CheckIcon className="text-(--ok)" /> : <CopyIcon />}<span>Copy</span><Kbd aria-hidden="true">{copyKey}</Kbd>
          </Button>
        )}
        {b.type === "reference" && (
          <Button size="sm" variant="outline" data-panel-done="" data-hotkey="paneldone" title={`Close this panel (${doneKey})`} onClick={() => store.select({ blocks: new Set(), link: "", frame: "" })}>Done<Kbd aria-hidden="true">{doneKey}</Kbd></Button>
        )}
        {text && !ed.shown && <Button size="sm" variant="outline" data-panel-save="" data-hotkey="save" title={`Save (${saveKey})`} onClick={ed.save}>Save<Kbd aria-hidden="true">{saveKey}</Kbd></Button>}
        </div>
      </div>
    </footer>
  );
}
