// The Lattice (#/lattice): how the user's prompts, Studio prompts and documents connect, drawn as a graph. The server builds the picture in the background with no model and no
// outside request (ids, titles and numbers, never text); this page only reads it. Step 1: the frame and the canvas. The controls and filters (step 2), the panel, Focus, search and
// the actions (step 3), the other layouts and motion controls (step 4) and the entity layer (step 5) are not rebuilt yet, and their places on the page say so.
// Words are today's (../frontend/js/lattice/home.js).
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { MIN_ITEMS, type Snapshot, rebuildKgraph, useKgraph } from "./data";
import { Frame } from "./frame";
import { Hero } from "./hero";
import { BuildError, Reading, Tiny } from "./notice";
import { TYPE_LABEL, isType } from "./colours";
import { TypeMark } from "./legend";
import { useChosen, useFull } from "./store";
import { DEFAULT_FILTERS, type Subset, subset } from "./subset";

export default function Lattice() {
  const q = useKgraph(), answer = q.data, snap = answer?.snapshot ?? undefined, full = useFull();
  const retry = async () => { await rebuildKgraph().catch(() => {}); await q.refetch(); };
  const ready = !!snap && snap.n_items >= MIN_ITEMS && !!answer, built = answer?.status.built_at ?? 0;
  const sub = useMemo(() => (snap && ready ? subset(snap, DEFAULT_FILTERS) : null), [built, ready]);   // a new picture only when the server built a new one, so a visit does not shuffle it
  return (
    <div className="@container mx-auto flex w-full max-w-440 flex-col gap-4 p-6 max-sm:p-4 min-[1100px]:h-full" data-lattice="" data-full={full || undefined}>
      {!(full && ready) && <Hero items={sub?.items} links={sub?.links.length} />}
      {snap && answer ? (snap.n_items < MIN_ITEMS ? <Tiny snap={snap} /> : <Ready snap={snap} sub={sub!} building={answer.status.state === "building"} stale={answer.status.stale} full={full} />)
        : q.isError ? <BuildError retry={retry} />
        : answer?.status.state === "error" ? <BuildError reason={answer.status.error} retry={retry} />
        : <Reading />}
    </div>
  );
}

function Ready({ snap, sub, building, stale, full }: { snap: Snapshot; sub: Subset; building: boolean; stale: boolean; full: boolean }) {
  const chosen = useChosen(), node = chosen ? snap.nodes.find((n) => n.id === chosen) : undefined;
  const foot = [snap.capped ? `Showing the newest ${snap.n_items.toLocaleString("en-US")} items; ${snap.capped.toLocaleString("en-US")} older ones are left out.` : "", building ? (stale ? "Updating the picture…" : "Building…") : ""].filter(Boolean).join(" ");
  return (
    <>
      <div className={cn("grid gap-4 min-[1100px]:min-h-140 min-[1100px]:flex-1", full ? "grid-cols-1" : "min-[1100px]:grid-cols-[248px_minmax(0,1fr)_280px]")}>
        {!full && (
          <section aria-label="Controls" className="panel grid content-start gap-2 p-4 max-[1099px]:order-2">
            <h2 className="font-semibold text-[17px] leading-[1.35]">Controls</h2>
            <p className="hint">This part is not rebuilt yet. Use the released app for it.</p>
          </section>
        )}
        <Frame snap={snap} sub={sub} building={building} />
        {!full && (
          <aside aria-label="Selected item" className="panel grid content-start gap-2 p-4 max-[1099px]:order-3">
            <h2 className="font-semibold text-[17px] leading-[1.35]">{node ? node.n : "Nothing chosen"}</h2>
            {node ? <p className="small inline-flex items-center gap-1.5">{isType(node.t) && <TypeMark type={node.t} />}{isType(node.t) ? TYPE_LABEL[node.t] : node.t} · {node.d} connection{node.d === 1 ? "" : "s"} stored</p>
              : <p className="hint">Click a point to choose it. Drag a point to move it, drag the background to pan, scroll to zoom.</p>}
            <p className="hint">The list of what it connects to, Focus, search and the actions are not rebuilt yet. Use the released app for them.</p>
          </aside>
        )}
      </div>
      {!full && foot && <p className="small" role="status">{foot}</p>}
    </>
  );
}
