// The Gallery (#/gallery[/<slide>]): the user's own prompts as patterns. One page: the heading, a filter bar that crosses slides, a frame you
// slide through and the panel of the prompts behind the filters. It reads: only Tag and Promote save, after a dialog has asked, and nothing is sent. Words are today's
// (../frontend/js/gallery/home.js); Tag and Promote (step 3) are the only parts that write, after asking; Lifecycle is built in step 4.
import { useEffect, useMemo } from "react";
import { useTail } from "@/lib/crumbs";
import { useAddress } from "@/lib/route";
import { ChartTip } from "@/shared/chart-tip";
import { Failed } from "@/shared/page";
import { ActionsProvider } from "./actions/provider";
import { type Snapshot, type Status, rebuildGallery, useGallery } from "./data";
import { FilterBar } from "./filter-bar";
import { forSnapshot, adopt, useFilters } from "./store";
import { passer, wordRows } from "./filters";
import { Frame } from "./frame";
import { Hero, MIN_PROMPTS } from "./hero";
import { Panel } from "./panel";
import { SLIDES, slideAt } from "./slides";
import { ViewContext } from "./view";

export default function Gallery() {
  const q = useGallery(), { parts } = useAddress();
  const answer = q.data, snap = answer?.snapshot ?? undefined, at = slideAt(parts[0]);
  const charts = !!snap && snap.n >= MIN_PROMPTS;
  useTail(charts ? [{ label: SLIDES[at].title }] : []);   // named only while charts are on screen
  return (
    <div className="@container mx-auto flex w-full max-w-440 flex-col gap-4 p-6 max-sm:p-4 min-[1100px]:h-full" data-gallery={charts ? "charts" : ""}>
      <Hero snap={snap} />
      {snap && answer ? <Ready snap={snap} status={answer.status} at={at} charts={charts} />
        : q.isError ? <Failed retry={() => q.refetch()}>Could not load the Gallery. Is the server running?</Failed>
        : answer?.status.state === "error" ? <Failed retry={async () => { await rebuildGallery().catch(() => {}); await q.refetch(); }}>{`The Gallery could not be built. The server said: ${answer.status.error || "no reason given"}`}</Failed>
        : <p role="status" className="hint">Reading your prompts…</p>}
      <ChartTip />
    </div>
  );
}

function Ready({ snap, status, at, charts }: { snap: Snapshot; status: Status; at: number; charts: boolean }) {
  const f = useFilters(), id = status.built_at ?? 0;
  const words = useMemo(() => wordRows(snap), [snap]);
  useEffect(() => adopt(id, new Set(snap.terms.map((t) => t.w)), snap.clusters.length), [id, snap]);
  const filters = forSnapshot(f, id), pass = useMemo(() => passer(filters, words), [filters, words]);
  const kept = useMemo(() => snap.rows.filter((r) => pass(r)), [snap, pass]);
  const ids = useMemo(() => new Set(kept.map((r) => r.i)), [kept]);
  const view = useMemo(() => ({ snap, status, filters, pass, kept, ids }), [snap, status, filters, pass, kept, ids]);
  const how = snap.method === "embeddings" ? "stored embeddings (meaning)"
    : snap.method === "tfidf-svd" ? "word statistics, because no embedding model is set or the prompts are not indexed yet" : "";
  const map = snap.map?.kind !== "none" && snap.map?.shown != null && snap.map.shown < snap.n ? ` The map shows your newest ${snap.map.shown.toLocaleString("en-US")} prompts.` : "";
  return (
    <ViewContext.Provider value={view}>
      <ActionsProvider snap={snap}>
      {charts && <FilterBar snap={snap} filters={filters} shown={kept.length} />}
      <div className="grid gap-4 min-[1100px]:min-h-140 min-[1100px]:flex-1 min-[1100px]:grid-cols-[minmax(0,1fr)_340px]">
        {charts && <Frame at={at} n={snap.n} />}
        <Panel snap={snap} filters={filters} kept={kept} charts={charts} />
      </div>
      <p className="small">{`Everything here is computed on this machine from your Library; looking at this page saves and sends nothing.${how ? ` Groups and the map use ${how}.` : ""}${map}`}</p>
      <p className="sr-only" role="status" aria-live="polite">{`${kept.length.toLocaleString("en-US")} of ${snap.n.toLocaleString("en-US")} prompts match`}</p>
      </ActionsProvider>
    </ViewContext.Provider>
  );
}
