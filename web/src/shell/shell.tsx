// The frame around every page: the sidebar, the top bar and the part that scrolls.
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { useAgents } from "@/lib/agent";
import { loadHotkeys } from "@/lib/hotkeys";
import { startLive } from "@/lib/live";
import { useAddress } from "@/lib/route";
import { useSamples } from "@/lib/samples";
import { useNarrow } from "./auto-hide";
import { LeaveDialog } from "./leave-dialog";
import { Notices } from "./notices";
import { Palette } from "./palette";
import { SamplesDialog } from "./samples-dialog";
import { useScrollKeys } from "./scroll-keys";
import { Sidebar } from "./sidebar";
import { ASK_SIGN_OUT, SignOutDialog } from "./sign-out";
import { TopBar } from "./top-bar";

export function Shell({ children }: { children: ReactNode }) {
  const { page } = useAddress(), main = useRef<HTMLElement>(null);
  const [pinned, setPinned] = useState(false);   // for this visit only: every start is the strip again
  const [leaving, setLeaving] = useState(false), ask = () => setLeaving(true);
  const [search, setSearch] = useState(false), closeSide = useRef(() => {}), narrow = useNarrow();
  const client = useQueryClient();
  useEffect(() => { loadHotkeys(); }, []);
  useEffect(() => {
    const open = () => setLeaving(true);
    addEventListener(ASK_SIGN_OUT, open);
    return () => removeEventListener(ASK_SIGN_OUT, open);
  }, []);
  useSamples();   // read once at the start, so ⌘K offers the right sample action
  useAgents();   // the same for the agents
  useEffect(() => startLive(client), [client]);
  useScrollKeys(main);
  useEffect(() => {   // another address starts at the top; a filter that only rewrites the address (replaceAddress) reports no hashchange and stays
    const top = () => { main.current?.scrollTo(0, 0); };
    addEventListener("hashchange", top);
    return () => removeEventListener("hashchange", top);
  }, []);
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar page={page} pinned={pinned} unpin={() => setPinned(false)} signOut={ask} search={() => setSearch(true)} close={closeSide} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar pinned={pinned} setPinned={setPinned} signOut={ask} />
        <main ref={main} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">{children}</main>
      </div>
      <Palette
        open={search} setOpen={setSearch} pinned={pinned} setPinned={setPinned} signOut={ask}
        chosen={({ mouse, left }) => {
          closeSide.current();
          if (mouse && left && narrow && pinned) setPinned(false);   // like a click on a page link; Enter leaves it open
        }}
      />
      <SignOutDialog open={leaving} onOpenChange={setLeaving} />
      <LeaveDialog />
      <SamplesDialog />
      <Notices />
      <ToastProvider position="bottom-center" />
    </div>
  );
}
