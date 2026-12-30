// The Gallery (#/gallery[/<slide>][?source=documents]): the user's own prompts, or the documents they imported, as patterns. One page: the heading with the Prompts | Documents
// switch, a filter bar that crosses slides, a frame you slide through and the panel of the prompts (or documents) behind the filters. It reads: only Tag and Promote save, in
// Prompts mode, after a dialog has asked; nothing in Documents mode writes, and nothing is sent. Words are today's (../frontend/js/gallery/home.js).
// The two modes never share a snapshot, a filter, a selection or a slide: one query for each mode (data.ts), filters that belong to a mode (store.ts).
import { useEffect, useMemo } from "react";
import { useTail } from "@/lib/crumbs";
import { useAddress } from "@/lib/route";
import { ChartTip } from "@/shared/chart-tip";
import { Failed } from "@/shared/page";
import { ActionsProvider } from "./actions/provider";
import { type Snapshot, type Source, type Status, isDocs, rebuildGallery, useCounts, useGallery } from "./data";
import { FilterBar } from "./filter-bar";
import { forSnapshot, adopt, useFilters } from "./store";
import { passer, wordRows } from "./filters";
import { Frame } from "./frame";
import { Hero } from "./hero";
import { minStructure, useSource, wordsOf } from "./mode";
import { Panel } from "./panel";
import { slideAt, slidesFor } from "./slides";
import { ViewContext, type View } from "./view";

export default function Gallery() {
  const source = useSource(), q = useGallery(source), counts = useCounts().data, { parts } = useAddress();
  const answer = q.data, snap = answer?.snapshot ?? undefined, at = slideAt(source, parts[0]);
  const charts = !!snap && snap.n >= minStructure(snap);
  useTail(charts ? [{ label: slidesFor(source)[at].title }] : []);   // named only while charts are on screen
  return (
    <div className="@container mx-auto flex w-full max-w-440 flex-col gap-4 p-6 max-sm:p-4 min-[1100px]:h-full" data-gallery={charts ? "charts" : ""} data-source={source}>
      <Hero source={source} snap={snap} counts={counts} />
      {snap && answer ? <Ready key={source} source={source} snap={snap} status={answer.status} at={at} charts={charts} />
        : q.isError ? <Failed retry={() => q.refetch()}>Could not load the Gallery. Is the server running?</Failed>
        : answer?.status.state === "error" ? <Failed retry={async () => { await rebuildGallery(source).catch(() => {}); await q.refetch(); }}>{`The Gallery could not be built. The server said: ${answer.status.error || "no reason given"}`}</Failed>
        : <p role="status" className="hint">{source === "documents" ? "Reading your documents…" : "Reading your prompts…"}</p>}
      <ChartTip />
    </div>
  );
}

function Ready({ source, snap, status, at, charts }: { source: Source; snap: Snapshot; status: Status; at: number; charts: boolean }) {
  const f = useFilters(), id = status.built_at ?? 0, words = wordsOf(snap);
  const terms = useMemo(() => wordRows(snap), [snap]);
  useEffect(() => adopt(source, id, new Set(snap.terms.map((t) => t.w)), snap.clusters.length, isDocs(snap) ? snap.collections.map((c) => c.id) : []), [source, id, snap]);
  const filters = forSnapshot(f, source, id), pass = useMemo(() => passer(filters, terms), [filters, terms]);
  const kept = useMemo(() => (snap.rows as { i: number }[]).filter((r) => pass(r as never)), [snap, pass]);
  const ids = useMemo(() => new Set(kept.map((r) => r.i)), [kept]);
  const view = useMemo(() => ({ source, snap, status, filters, pass, kept, ids, words }) as View, [source, snap, status, filters, pass, kept, ids, words]);
  const how = snap.method === "embeddings" ? "stored embeddings (meaning)"
    : snap.method === "tfidf-svd" ? `word statistics, because no embedding model is set or the ${words.noun}s are not indexed yet` : "";
  const map = snap.map?.kind !== "none" && snap.map?.shown != null && snap.map.shown < snap.n ? ` The map shows your newest ${snap.map.shown.toLocaleString("en-US")} ${words.noun}s.` : "";
  const junk = isDocs(snap) && snap.junk ? ` ${snap.junk.toLocaleString("en-US")} ${snap.junk === 1 ? "document" : "documents"} made mostly of numbers or symbols ${snap.junk === 1 ? "is" : "are"} left out of the word charts.` : "";
  const body = (
    <>
      {charts && <FilterBar snap={snap} filters={filters} shown={kept.length} />}
      <div className="grid gap-4 min-[1100px]:min-h-140 min-[1100px]:flex-1 min-[1100px]:grid-cols-[minmax(0,1fr)_340px]">
        {charts && <Frame at={at} />}
        <Panel snap={snap} filters={filters} kept={kept as never} charts={charts} />
      </div>
      <p className="small">{`Everything here is computed on this machine from your ${words.from}; looking at this page saves and sends nothing.${how ? ` Groups and the map use ${how}.` : ""}${map}${junk}`}</p>
      <p className="sr-only" role="status" aria-live="polite">{`${kept.length.toLocaleString("en-US")} of ${snap.n.toLocaleString("en-US")} ${words.noun}s match`}</p>
    </>
  );
  return (
    <ViewContext.Provider value={view}>
      {isDocs(snap) ? body : <ActionsProvider snap={snap}>{body}</ActionsProvider>}
    </ViewContext.Provider>
  );
}
