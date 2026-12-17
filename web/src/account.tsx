import { useQuery } from "@tanstack/react-query";
import { LogOutIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";
import { AlertDialog, AlertDialogClose, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogPopup, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { signOut, useSession } from "@/lib/session";

type List = { items: unknown[] };

/** Proof that login and real answers work. The sidebar's account menu replaces it. */
export function Account() {
  const session = useSession().data!;
  const data = useQuery({
    queryKey: ["counts"],
    queryFn: async () => {
      const [library, studio] = await Promise.all([api<List>("prompts"), api<List>("studio")]);
      return { library: library.items.length, studio: studio.items.length };
    },
  });
  return (
    <section className="panel grid gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-[17px] leading-[1.35]">{session.enabled ? `Signed in as ${session.username}` : "Login is turned off"}</h2>
        {session.enabled && <SignOut />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {data.isError
          ? <p className="font-medium text-(--bad) text-sm" role="alert">Couldn't load your prompts. {data.error.message}</p>
          : <p className="hint num">{data.data ? `${data.data.library} prompts in the Library, ${data.data.studio} in Prompt Studio` : "Loading"}</p>}
        <Button variant="outline" loading={data.isFetching} onClick={() => data.refetch()}><RefreshCwIcon />Load again</Button>
      </div>
    </section>
  );
}

function SignOut() {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const leave = async () => {
    setBusy(true);
    setError(false);
    try { await signOut(); } catch { setError(true); setBusy(false); }
  };
  return (
    <AlertDialog open={open} onOpenChange={(v) => { setOpen(v); setError(false); }}>
      <Button variant="outline" onClick={() => setOpen(true)}><LogOutIcon />Sign out</Button>
      <AlertDialogPopup className="max-w-120">
        <AlertDialogHeader>
          <AlertDialogTitle>Sign out?</AlertDialogTitle>
          <AlertDialogDescription>You will need your username and password to log in again.</AlertDialogDescription>
          {error && <p className="font-medium text-(--bad) text-sm" role="alert">Couldn't reach FlowlyStack, so you are still signed in. Check that it is running.</p>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="outline" />}>Cancel</AlertDialogClose>
          <Button loading={busy} onClick={leave}>Sign out</Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}
