// The zoom bar, bottom left: smaller, the zoom as a number (press it for 100%), larger, fit. Tidy up, Undo and Redo come with editing (step 3).
import { MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Store, useView } from "./store";
import type { Zoom } from "./zoom";

export function ZoomBar({ store, zoom }: { store: Store; zoom: Zoom | null }) {
  const { k } = useView(store);
  return (
    <div data-ctl="" role="group" aria-label="Zoom" className="absolute bottom-3 left-3 z-10 flex items-center gap-1 rounded-lg border bg-(--card) p-1 shadow-(--sh-sm) max-sm:bottom-2 max-sm:left-2">
      <Button variant="ghost" size="icon-sm" aria-label="Zoom out" title="Zoom out" onClick={() => zoom?.by(1 / 1.25)}><MinusIcon /></Button>
      <Button variant="ghost" size="sm" className="num min-w-12 px-1.5" aria-label={`Zoom ${Math.round(k * 100)}%, press for 100%`} title="Reset to 100%" onClick={() => zoom?.reset()}>{Math.round(k * 100)}%</Button>
      <Button variant="ghost" size="icon-sm" aria-label="Zoom in" title="Zoom in" onClick={() => zoom?.by(1.25)}><PlusIcon /></Button>
      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-(--line)" />
      <Button variant="ghost" size="icon-sm" data-fit="" aria-label="Fit to screen" title="Fit to screen (F)" onClick={() => zoom?.fit()}><MaximizeIcon /></Button>
    </div>
  );
}
