import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { signOut } from "@/lib/session";

export const ASK_SIGN_OUT = "flowlystack-sign-out";
/** For a part outside the frame (the Sign out row of Settings): the frame's question opens. */
export const askSignOut = () => dispatchEvent(new Event(ASK_SIGN_OUT));

/** Every way to sign out asks first. Enter signs out; Cancel, Esc and a click outside do not. */
export function SignOutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(false), go = useRef<HTMLButtonElement>(null);
  const leave = async () => {
    setBusy(true);
    setError(false);
    try { await signOut(); onOpenChange(false); } catch { setError(true); }   // closes by itself: with something unsaved the browser asks, and the user may stay
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); setError(false); }}>
      <DialogPopup role="alertdialog" className="max-w-120" showCloseButton={false} initialFocus={go}>
        <DialogHeader>
          <DialogTitle>Sign out?</DialogTitle>
          <DialogDescription>You will need your username and password to log in again.</DialogDescription>
          {error && <p className="font-medium text-(--bad) text-sm" role="alert">Couldn't reach FlowlyStack, so you are still signed in. Check that it is running.</p>}
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button ref={go} loading={busy} onClick={leave}>Sign out</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
