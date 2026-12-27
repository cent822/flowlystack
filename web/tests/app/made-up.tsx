// Only in the test build, on a made-up Linkshell address (#/linkshell/<not a real project id>): the one part that no real page has. It shows whether the live connection to the
// server is up ("Connected to the server" / "Not connected"), for tests/live.mjs, and holds a text field, to prove that typed text survives the server being away and back.
// Everything else that this folder once held (made-up pages, shortcuts, toasts, look samples) moved to real pages: docs/react-stage9-part6b-table.md.
import { Textarea } from "@/components/ui/textarea";
import { useConnected } from "@/lib/live";

export function MadeUpLive() {
  const connected = useConnected();
  return (
    <section className="panel grid max-w-2xl gap-2 p-4" aria-label="Live connection">
      <h2 className="font-semibold text-[17px] leading-[1.35]">For testing only: live connection</h2>
      <p className="hint" role="status">{connected ? "Connected to the server" : "Not connected. Trying again every 3 seconds"}</p>
      <Textarea aria-label="Unsaved text" placeholder="Type here, then stop the server" />
    </section>
  );
}
