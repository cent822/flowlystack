// The Lattice (#/lattice): how the user's prompts, Studio prompts and documents connect, drawn as a graph. The server builds the picture in the background with no model and no
// outside request (ids, titles and numbers, never text); this page only reads it. Step 1: the frame and the canvas; step 2: the controls and filters; step 3: the panel, Focus, search and
// the actions; step 4: the layouts; step 5a: the entities (read fresh on every look and joined to the snapshot in entities.ts). step 5b: Edit colours, Edit kinds, the picker and Build with a local model (the user's colours, kinds and the run are read in colours-data.ts, entities.ts and local-model.tsx).
// Words are today's (../frontend/js/lattice/home.js).
import { useDeferredValue, useEffect, useMemo, useRef } from "react";
import { replaceAddress, useAddress } from "@/lib/route";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { MIN_ITEMS, type Snapshot, rebuildKgraph, useKgraph } from "./data";
import { useColourData } from "./colours-data";
import { mergeEntities, useEntities, useKinds } from "./entities";
import { Frame } from "./frame";
import { Hero } from "./hero";
import { BuildError, Reading, Tiny } from "./notice";
import { Finder } from "./finder";
import { Panel } from "./panel";
import { pick } from "./pick";
import { Controls } from "./controls";
import { setSearch, useFilters, useFocus, useFull } from "./store";
import { type Subset, nodeIndex, subset } from "./subset";

export default function Lattice() {
  const q = useKgraph(), layer = useEntities(), kinds = useKinds(), colours = useColourData(), answer = q.data, base = answer?.snapshot ?? undefined, full = useFull();
  const retry = async () => { await rebuildKgraph().catch(() => {}); await Promise.all([q.refetch(), layer.refetch(), kinds.refetch()]); };
  const settled = !layer.isPending && !kinds.isPending && !colours.isPending;   // the entity layer, the kinds and the colours have answered (or failed: then the picture has no entities and the table's colours), so it is drawn once
  const ready = !!base && base.n_items >= MIN_ITEMS && !!answer && settled, built = answer?.status.built_at ?? 0;
  // A tick or a choice is shown at once (the checkbox, the buttons); the picture is cut and redrawn a moment later, so a big graph never holds the click back
  const filters = useDeferredValue(useFilters()), focus = useDeferredValue(useFocus());
  useEffect(() => () => setSearch(""), []);   // what was typed in the Search box is not kept across a visit
  const snap = useMemo(() => (base && ready ? mergeEntities(base, layer.data, kinds.data?.kinds) : base), [built, ready, layer.data, kinds.data]);   // the base picture with the entities joined
  const sub = useMemo(() => (snap && ready ? subset(snap, filters, focus) : null), [snap, ready, filters, focus]);   // a new picture when the server built a new one, the entities changed or a filter changed; the nodes that stay keep their places
  const link = useAddress().query.get("focus");   // #/lattice?focus=<id>: the link an agent gives; used once, then taken out of the address
  const used = useRef<string | null>(null);   // the link in hand: React runs an effect twice in development, and the address changes under it
  useEffect(() => {
    if (!link) { used.current = null; return; }
    if (!snap || !sub || used.current === link) return;
    used.current = link;
    replaceAddress("#/lattice");
    requestAnimationFrame(() => {   // after the picture has been made
      if (nodeIndex(snap).has(link)) pick(snap, link);
      else toast({ message: "That item is not in the picture (it may be hidden, deleted or from an undone run).", kind: "info", ms: 5000 });
    });
  }, [link, snap, !!sub]);
  return (
    <div className="@container mx-auto flex w-full max-w-440 flex-col gap-4 p-6 max-sm:p-4 min-[1100px]:h-full" data-lattice="" data-full={full || undefined}>
      {!(full && ready) && <Hero items={sub?.items} links={sub?.links.length} entities={sub?.entities} />}
      {snap && answer && settled ? (snap.n_items < MIN_ITEMS ? <Tiny snap={snap} /> : <Ready snap={snap} sub={sub!} refresh={retry} building={answer.status.state === "building"} stale={answer.status.stale} full={full} />)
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
