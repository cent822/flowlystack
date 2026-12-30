// The add toolbar, top left: Prompt, Spec, Reference, Sticky note, Frame. Each adds in the middle of what is on screen and the canvas keeps the focus, so its keys go on working.
import { FileTextIcon, FrameIcon, ImageIcon, StickyNoteIcon, TerminalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Hotkey, useHotkeyLabel } from "@/lib/hotkeys";
import type { Actions } from "./actions";
import type { AddType } from "./edit.ts";

function Key({ what, name, icon, run, hotkey }: { what: string; name: string; icon: React.ReactNode; run: () => void; hotkey?: Hotkey }) {
  const keys = useHotkeyLabel(hotkey ?? "lsadd");
  const title = `Add ${what}${hotkey ? ` (${keys})` : ""}`;
  return <Button variant="ghost" size="icon-sm" data-add={name} aria-label={title} title={title} onClick={run}>{icon}</Button>;
}

export function AddBar({ actions }: { actions: Actions | null }) {
  const at = (t: AddType) => () => { actions?.add(t); actions?.focus(); };
  return (
    <div data-ctl="" data-toolbar="" role="toolbar" aria-label="Add" aria-orientation="vertical" className="absolute top-3 left-3 z-10 flex flex-col gap-1 rounded-lg border bg-(--card) p-1 shadow-(--sh-sm) max-sm:top-2 max-sm:left-2">
      <Key what="a Prompt block" name="prompt" icon={<TerminalIcon />} hotkey="lsadd" run={at("prompt")} />
      <Key what="a Spec block" name="spec" icon={<FileTextIcon />} run={at("spec")} />
      <Key what="a Reference block" name="reference" icon={<ImageIcon />} hotkey="lsref" run={at("reference")} />
      <Key what="a sticky note" name="note" icon={<StickyNoteIcon />} hotkey="lsnote" run={at("note")} />
      <Key what="a frame" name="frame" icon={<FrameIcon />} hotkey="lsframe" run={() => { actions?.addFrame(); actions?.focus(); }} />
    </div>
  );
}
