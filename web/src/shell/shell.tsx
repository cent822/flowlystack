// The frame around every page: the sidebar, the top bar and the part that scrolls.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useAddress } from "@/lib/route";
import { LeaveDialog } from "./leave-dialog";
import { Sidebar } from "./sidebar";
import { SignOutDialog } from "./sign-out";
import { TopBar } from "./top-bar";

export function Shell({ children }: { children: ReactNode }) {
  const { page } = useAddress(), main = useRef<HTMLElement>(null);
  const [pinned, setPinned] = useState(false);   // for this visit only: every start is the strip again
  const [leaving, setLeaving] = useState(false), ask = () => setLeaving(true);
  useEffect(() => {   // another address starts at the top; a filter that only rewrites the address (replaceAddress) reports no hashchange and stays
    const top = () => { main.current?.scrollTo(0, 0); };
    addEventListener("hashchange", top);
    return () => removeEventListener("hashchange", top);
  }, []);
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar page={page} pinned={pinned} unpin={() => setPinned(false)} signOut={ask} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar pinned={pinned} setPinned={setPinned} signOut={ask} />
        <main ref={main} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">{children}</main>
      </div>
      <SignOutDialog open={leaving} onOpenChange={setLeaving} />
      <LeaveDialog />
    </div>
  );
}
