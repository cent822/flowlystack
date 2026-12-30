// The small outline button that opens one of the two managers (Edit colours, Edit kinds) and what both share (step 5b, L8-R23): after a MOUSE click the focus is NOT given back to the button when the
// dialog closes, so no ring is left on it (as the Layout button, L8-R16); after the keyboard the focus and its ring come back to it. `children` is the dialog, told whether it is open, what to do when
// it closes, what to pass as its `finalFocus`, and what to do when it has gone. (`mouse` is set by every click, so it is never reset: the focus is given back when the popup unmounts, which is AFTER it has gone.)
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function EditButton({ label, name, children }: { label: string; name: string; children: (p: { open: boolean; onClose: () => void; onGone: () => void; finalFocus: () => boolean }) => ReactNode }) {
  const [open, setOpen] = useState(false), btn = useRef<HTMLButtonElement>(null), mouse = useRef(false);
  return (
    <>
      <Button ref={btn} variant="outline" size="sm" aria-haspopup="dialog" data-edit={name} onClick={(e) => { mouse.current = e.detail > 0; setOpen(true); }}>{label}</Button>
      {children({ open, onClose: () => setOpen(false), onGone: () => {}, finalFocus: () => !mouse.current })}
    </>
  );
}
