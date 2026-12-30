// The notices after login, once per app load (this lives in the shell, which exists only for a signed-in tab): the What's new window first,
// then the update toast. The toast starts, and is marked as told, only when it really appears: after the window has gone and while no other
// dialog is open (L10-R4). Each is told to the server at the moment it shows, so a reload, a second tab or a new login does not show it again.
// The app only tells: updating is the user's own two commands. Everything is silent when an answer fails or says there is nothing.
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { go } from "@/lib/leave";
import { usePending, useUpdate } from "@/lib/notices";
import { next, toastDue, toastWords, watching, windowDue } from "@/lib/notices-rules";
import { toast } from "@/lib/toast";
import { UpdateBody } from "./update-toast";
import { WhatsNewDialog } from "./whatsnew-dialog";

const anyDialog = () => !!document.querySelector("[data-slot=dialog-popup]");

export function Notices() {
  const update = useUpdate(), pending = usePending();
  const [open, setOpen] = useState(false), [gone, setGone] = useState(false), [shown, setShown] = useState({ window: false, toast: false });
  const [dialogOpen, setDialogOpen] = useState(anyDialog);
  const fired = useRef({ window: false, toast: false });
  const ready = !update.isPending && !pending.isPending;
  const win = windowDue(pending.data), due = toastDue(update.data);
  const act = next({ ready, window: win, windowShown: shown.window, windowGone: gone, toast: due, toastShown: shown.toast, dialogOpen });
  const watch = watching(act);
  useEffect(() => {   // another dialog (the sign-out question, a Library question) holds the toast back until it has closed; once nothing is left to wait for the watcher is gone (L10-R5)
    if (!watch) return;
    setDialogOpen(anyDialog());
    const observer = new MutationObserver(() => setDialogOpen(anyDialog()));
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [watch]);
  useEffect(() => {
    if (act === "window" && !fired.current.window) {
      fired.current.window = true;
      api("about/whatsnew/seen", { method: "POST", body: { version: pending.data!.version } }).catch(() => {});   // once per version, even if it is closed at once
      setShown((s) => ({ ...s, window: true }));
      setOpen(true);
    }
    if (act === "toast" && !fired.current.toast) {
      fired.current.toast = true;
      const u = update.data!, w = toastWords(u);
      toast({ message: w.message, kind: "info", body: <UpdateBody hint={w.hint} lines={w.lines} />, action: w.action, onAction: () => { go("#/whatsnew"); }, ms: w.ms });
      api("update/dismiss", { method: "POST", body: { version: u.latest } }).catch(() => {});   // once per version
      setShown((s) => ({ ...s, toast: true }));
    }
  }, [act]);   // eslint-disable-line react-hooks/exhaustive-deps -- each runs once, by the guard above
  return pending.data && win ? <WhatsNewDialog data={pending.data} open={open} onOpenChange={setOpen} gone={() => setGone(true)} /> : null;
}
