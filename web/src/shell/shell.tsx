// The frame around every page: the sidebar, the top bar and the part that scrolls.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { pageOf, useHash } from "@/lib/route";
import { Sidebar } from "./sidebar";
import { SignOutDialog } from "./sign-out";
import { TopBar } from "./top-bar";

export function Shell({ children }: { children: ReactNode }) {
  const hash = useHash(), page = pageOf(hash), main = useRef<HTMLElement>(null);
  const [pinned, setPinned] = useState(false);   // for this visit only: every start is the strip again
  const [leaving, setLeaving] = useState(false), ask = () => setLeaving(true);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [hash]);   // braces: newer browsers return a promise here, which React would call as a cleanup
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar page={page} pinned={pinned} unpin={() => setPinned(false)} signOut={ask} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar page={page} pinned={pinned} setPinned={setPinned} signOut={ask} />
        <main ref={main} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">{children}</main>
      </div>
      <SignOutDialog open={leaving} onOpenChange={setLeaving} />
    </div>
  );
}
