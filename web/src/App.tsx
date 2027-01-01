import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { Component, type ComponentType, type ReactNode, useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PAGES, type PageId, useAddress } from "@/lib/route";
import { useSession } from "@/lib/session";
import { Failed, PageHead } from "@/shared/page";
import { NotRebuilt } from "./pages/not-rebuilt";
import { Shell } from "./shell/shell";

/** The first page is drawn with its data (or the app has said why it cannot be): the shell shows itself. Until then a refresh shows only the page colour (index.css, data-boot). */
const markReady = () => { document.documentElement.dataset.shown = "1"; };

/** Calls `done` once the page has asked for its data and every answer is in (or has failed), and nothing new was asked for 0.06 seconds (the time one answer needs to start the next request that depends on it). Returns the way to stop waiting. */
function whenQuiet(client: QueryClient, done: () => void) {
  let timer = 0;
  const look = () => { clearTimeout(timer); if (client.isFetching() === 0) timer = window.setTimeout(finish, 60); };
  const finish = () => { stop(); done(); };
  const unsubscribe = client.getQueryCache().subscribe(look);
  const stop = () => { clearTimeout(timer); unsubscribe(); };
  look();
  return stop;
}

/** A page is a file of its own, loaded when it is opened for the first time. Not React's lazy(): that holds back every first opening by 0.3 seconds. */
function page(load: () => Promise<{ default: ComponentType }>) {
  let Ready: ComponentType | undefined;
  function Opened() {
    const [, draw] = useState(false), [error, setError] = useState<unknown>();
    useEffect(() => { if (!Ready) load().then((m) => { Ready = m.default; draw(true); }, setError); }, []);
    const client = useQueryClient(), shown = !!Ready;
    useEffect(() => (shown && !document.documentElement.dataset.shown ? whenQuiet(client, markReady) : undefined), [shown, client]);   // the first page is drawn (hidden) and has its data: then the shell and the page appear together; the 3-second safety in index.css covers a slow server
    if (error) throw error;   // Broken, below, says so
    return Ready ? <Ready /> : null;
  }
  return Object.assign(Opened, { loadsItself: true });
}
const Prompt = page(() => import("./pages/library/prompt"));
const Project = page(() => import("./pages/linkshell/project"));
const OneCollection = page(() => import("./pages/collections/collection"));
const StudioPrompt = page(() => import("./pages/studio/prompt")), StudioNew = page(() => import("./pages/studio/new"));
const BUILT: Partial<Record<PageId, ComponentType>> = {
  studio: page(() => import("./pages/studio/list")),
  prompts: page(() => import("./pages/library/list")),
  dashboard: page(() => import("./pages/dashboard/dashboard")),
  collections: page(() => import("./pages/collections/list")),
  trash: page(() => import("./pages/trash/trash")),
  whatsnew: page(() => import("./pages/whatsnew/whatsnew")),
  settings: page(() => import("./pages/settings/settings")),
  gallery: page(() => import("./pages/gallery/gallery")),
  lattice: page(() => import("./pages/lattice/lattice")),
  linkshell: page(() => import("./pages/linkshell/list")),
};

// The text appears in its own font, not in another one first. A font that is slow or missing holds the page back for 1.2 seconds at most.
const fonts = Promise.race([document.fonts.load("500 15px Figtree").catch(() => {}), new Promise((r) => setTimeout(r, 1200))]);

export function App() {
  const session = useSession(), [ready, setReady] = useState(false);
  useEffect(() => { fonts.then(() => setReady(true)); }, []);
  useLayoutEffect(() => { if (session.isError) markReady(); }, [session.isError]);   // the "cannot reach the server" page is shown at once
  if (session.isError) return <Unreachable busy={session.isFetching} retry={() => session.refetch()} />;
  return session.data && ready ? <Shell><Page /></Shell> : null;   // empty until the server has said who this is
}

function Page() {
  const { page, parts } = useAddress();
  const one = !parts.length ? undefined : page === "prompts" ? Prompt : page === "studio" ? (parts[0] === "new" ? StudioNew : StudioPrompt) : page === "collections" ? OneCollection : page === "linkshell" ? Project : undefined;
  const Built = one ?? BUILT[page] ?? NotRebuilt;
  const loadsItself = !!(Built as { loadsItself?: boolean }).loadsItself;
  useLayoutEffect(() => { if (!loadsItself) markReady(); }, [loadsItself]);   // a page that is not loaded on demand (the "not rebuilt" one) is there at once
  return <Broken key={page} title={PAGES[page]}><Built /></Broken>;
}

/** A page whose file can't be loaded, or that fails, says so; the sidebar and the other pages go on working. */
class Broken extends Component<{ title: string; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidMount() { if (this.state.broken) markReady(); }
  componentDidUpdate() { if (this.state.broken) markReady(); }   // the message below is the first page drawn
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="grid gap-6 p-6 max-sm:p-4">
        <PageHead title={this.props.title} />
        <Failed retry={() => location.reload()}>Couldn't open this page. Check that FlowlyStack is running, then try again.</Failed>
      </div>
    );
  }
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
