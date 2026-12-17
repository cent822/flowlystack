import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { NotRebuilt } from "./pages/not-rebuilt";
import { Shell } from "./shell/shell";

// The text appears in its own font, not in another one first. A font that is slow or missing holds the page back for 1.2 seconds at most.
const fonts = Promise.race([document.fonts.load("500 15px Figtree").catch(() => {}), new Promise((r) => setTimeout(r, 1200))]);

export function App() {
  const session = useSession(), [ready, setReady] = useState(false);
  useEffect(() => { fonts.then(() => setReady(true)); }, []);
  if (session.isError) return <Unreachable busy={session.isFetching} retry={() => session.refetch()} />;
  return session.data && ready ? <Shell><NotRebuilt /></Shell> : null;   // empty until the server has said who this is
}

function Unreachable({ busy, retry }: { busy: boolean; retry: () => void }) {
  return (
    <main className="mx-auto max-w-120 p-4 sm:pt-24">
      <section className="panel grid justify-items-start gap-3 p-4" role="alert">
        <h1 className="font-semibold text-[17px] leading-[1.35]">Couldn't reach FlowlyStack</h1>
        <p className="hint">Check that it is running, then try again.</p>
        <Button loading={busy} onClick={retry}>Try again</Button>
      </section>
    </main>
  );
}
