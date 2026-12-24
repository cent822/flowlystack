// The Lattice (#/lattice): how the user's prompts, Studio prompts and documents connect, drawn as a graph. The server builds the picture in the background with no model and no
// outside request (ids, titles and numbers, never text); this page only reads it. Step 1: the frame and the canvas; step 2: the controls and filters. The panel, Focus, search and
// the actions (step 3), the other layouts and motion controls (step 4) and the entity layer (step 5) are not rebuilt yet, and their places on the page say so.
// Words are today's (../frontend/js/lattice/home.js).
import { useEffect, useMemo } from "react";
import { cn } from "@/lib/utils";
import { MIN_ITEMS, type Snapshot, rebuildKgraph, useKgraph } from "./data";
import { Frame } from "./frame";
import { Hero } from "./hero";
import { BuildError, Reading, Tiny } from "./notice";
import { Finder } from "./finder";
import { Panel } from "./panel";
import { Controls } from "./controls";
import { setSearch, useFilters, useFocus, useFull } from "./store";
import { type Subset, subset } from "./subset";

export default function Lattice() {
  const q = useKgraph(), answer = q.data, snap = answer?.snapshot ?? undefined, full = useFull();
  const retry = async () => { await rebuildKgraph().catch(() => {}); await q.refetch(); };
  const ready = !!snap && snap.n_items >= MIN_ITEMS && !!answer, built = answer?.status.built_at ?? 0;
  const filters = useFilters(), focus = useFocus();
  useEffect(() => () => setSearch(""), []);   // what was typed in the Search box is not kept across a visit
  const sub = useMemo(() => (snap && ready ? subset(snap, filters, focus) : null), [built, ready, filters, focus]);   // a new picture when the server built a new one or a filter changed; the nodes that stay keep their places
  return (
    <div className="@container mx-auto flex w-full max-w-440 flex-col gap-4 p-6 max-sm:p-4 min-[1100px]:h-full" data-lattice="" data-full={full || undefined}>
      {!(full && ready) && <Hero items={sub?.items} links={sub?.links.length} />}
      {snap && answer ? (snap.n_items < MIN_ITEMS ? <Tiny snap={snap} /> : <Ready snap={snap} sub={sub!} refresh={retry} building={answer.status.state === "building"} stale={answer.status.stale} full={full} />)
        : q.isError ? <BuildError retry={retry} />
        : answer?.status.state === "error" ? <BuildError reason={answer.status.error} retry={retry} />
        : <Reading />}
    </div>
  );
}

function Ready({ snap, sub, refresh, building, stale, full }: { snap: Snapshot; sub: Subset; refresh: () => Promise<unknown>; building: boolean; stale: boolean; full: boolean }) {
  const foot = [snap.capped ? `Showing the newest ${snap.n_items.toLocaleString("en-US")} items; ${snap.capped.toLocaleString("en-US")} older ones are left out.` : "", building ? (stale ? "Updating the picture…" : "Building…") : ""].filter(Boolean).join(" ");
  return (
    <>
      <div className={cn("grid gap-4 min-[1100px]:min-h-140 min-[1100px]:flex-1 min-[1100px]:grid-rows-[minmax(0,1fr)]", full ? "grid-cols-1" : "min-[1100px]:grid-cols-[248px_minmax(0,1fr)_280px]")}>
        {!full && <Controls snap={snap} sub={sub} refresh={refresh} />}
        <Frame snap={snap} sub={sub} building={building} />
        {!full && <Panel snap={snap} refresh={refresh} />}
      </div>
      <Finder snap={snap} />
      {!full && foot && <p className="small" role="status">{foot}</p>}
    </>
  );
}
