// The window after an update: the notes of every release since the last one shown (the server decides which), the newest first. Close has the
// focus; Esc and a click outside close it too; All releases closes it and opens the What's new page. The notes are bundled: no network here.
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { go } from "@/lib/leave";
import { type Pending, windowTitle } from "@/lib/notices-rules";
import { ReleaseNotes } from "@/shared/release";

type Props = { data: Pending; open: boolean; onOpenChange: (open: boolean) => void; gone: () => void };

export function WhatsNewDialog({ data, open, onOpenChange, gone }: Props) {
  const close = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} onOpenChangeComplete={(v) => { if (!v) gone(); }}>
      <DialogPopup className="max-w-180" showCloseButton={false} initialFocus={close}>
        <DialogHeader><DialogTitle>{windowTitle(data)}</DialogTitle></DialogHeader>
        <DialogPanel>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
            {data.releases.map((r) => (
              <section key={r.version} className="grid grid-cols-[minmax(0,1fr)] gap-2">
                <h3 className="num font-semibold text-[17px] leading-[1.35] [overflow-wrap:anywhere]">v{r.version}{r.date && <span className="ml-2 font-normal text-(--soft) text-sm">{r.date}</span>}</h3>
                <ReleaseNotes release={r} />
              </section>
            ))}
          </div>
        </DialogPanel>
        <DialogFooter className="sm:justify-between">
          <Button variant="outline" onClick={() => { onOpenChange(false); go("#/whatsnew"); }}>All releases</Button>
          <Button ref={close} onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
