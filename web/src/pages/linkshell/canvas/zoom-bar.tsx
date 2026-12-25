// The zoom bar, bottom left: smaller, the zoom as a number (press it for 100%), larger, fit; then Tidy up, Undo and Redo. In a narrow window it wraps to two rows so it stays clear of the minimap.
import { MaximizeIcon, MinusIcon, PlusIcon, Redo2Icon, Undo2Icon, WorkflowIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHotkeyLabel } from "@/lib/hotkeys";
import type { Actions } from "./actions";
import { type Store, useStore, useView } from "./store";
import type { Zoom } from "./zoom";

export function ZoomBar({ store, zoom, actions }: { store: Store; zoom: Zoom | null; actions: Actions | null }) {
  const { k } = useView(store), { canUndo, canRedo, locked } = useStore(store), tidyKey = useHotkeyLabel("lstidy");
  return (
    <div data-ctl="" role="group" aria-label="Zoom" className="absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-176px)] flex-wrap items-center gap-1 rounded-lg border bg-(--card) p-1 shadow-(--sh-sm) max-sm:bottom-2 max-sm:left-2 max-sm:max-w-[calc(100%-168px)]">
      <Button variant="ghost" size="icon-sm" aria-label="Zoom out" title="Zoom out" onClick={() => zoom?.by(1 / 1.25)}><MinusIcon /></Button>
      <Button variant="ghost" size="sm" className="num min-w-12 px-1.5" aria-label={`Zoom ${Math.round(k * 100)}%, press for 100%`} title="Reset to 100%" onClick={() => zoom?.reset()}>{Math.round(k * 100)}%</Button>
      <Button variant="ghost" size="icon-sm" aria-label="Zoom in" title="Zoom in" onClick={() => zoom?.by(1.25)}><PlusIcon /></Button>
      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-(--line)" />
      <Button variant="ghost" size="icon-sm" data-fit="" aria-label="Fit to screen" title="Fit to screen (F)" onClick={() => zoom?.fit()}><MaximizeIcon /></Button>
      <Button variant="ghost" size="icon-sm" data-tidy="" disabled={locked} aria-label="Tidy up" title={`Tidy up (${tidyKey})`} onClick={() => { actions?.tidy(); actions?.focus(); }}><WorkflowIcon /></Button>
      <Button variant="ghost" size="icon-sm" data-undo="" disabled={!canUndo || locked} aria-label="Undo" title="Undo" onClick={() => { actions?.undo(); actions?.focus(); }}><Undo2Icon /></Button>
      <Button variant="ghost" size="icon-sm" data-redo="" disabled={!canRedo || locked} aria-label="Redo" title="Redo" onClick={() => { actions?.redo(); actions?.focus(); }}><Redo2Icon /></Button>
    </div>
  );
}
