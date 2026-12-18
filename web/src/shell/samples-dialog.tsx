import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { closeSamplesQuestion, useSamplesQuestion } from "@/lib/samples";

/** The question before sample content is added or removed (lib/samples.ts). The button keeps working until it is done. Afterwards the focus
 *  goes back to the button that asked, or to the one that took its place (Add and Remove swap), or else where it was before. */
export function SamplesDialog() {
  const q = useSamplesQuestion(), yes = useRef<HTMLButtonElement>(null), from = useRef<Element | null>(null), [busy, setBusy] = useState(false);
  if (q.open && !from.current) from.current = document.activeElement;
  const go = async () => {
    if (busy) return;
    setBusy(true);
    await q.run();
    setBusy(false);
    closeSamplesQuestion();
  };
  const back = () => {
    const was = from.current;
    from.current = null;
    if (was instanceof HTMLElement && was.isConnected && was !== document.body) return was;
    return document.querySelector<HTMLElement>("[data-samples-button]") ?? true;
  };
  return (
    <Dialog open={q.open} onOpenChange={(open) => { if (!open && !busy) closeSamplesQuestion(); }}>
      <DialogPopup role="alertdialog" className="max-w-120" showCloseButton={false} initialFocus={yes} finalFocus={back}>
        <DialogHeader>
          <DialogTitle>{q.title}</DialogTitle>
          <DialogDescription>{q.message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={closeSamplesQuestion}>Cancel</Button>
          <Button ref={yes} variant={q.danger ? "destructive" : "default"} loading={busy} onClick={go}>{q.confirm}</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
