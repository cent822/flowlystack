// The controls card (step 2): everything that decides what is drawn: the type checkboxes, the Collections picker with Only, the five line switches, the two Similar sliders,
// "Hide items with no connection", Select all / Deselect all and the three picture buttons. Words, order and numbers are today's (../frontend/js/lattice/home.js); the parts are
// CossUI's (Checkbox, Slider, ScrollArea, Button). The filters live in the store outside the page; the pure rules are in subset.ts.
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import { ORDER, TYPE_LABEL } from "./colours";
import type { Snapshot } from "./data";
import { TypeMark } from "./legend";
import { LayoutRow } from "./layout-row";
import { Search } from "./search";
import { editFilters, engine, useFilters } from "./store";
import { type LineSwitch, type Subset, anyOn, collectionCounts, withAll, withCollection, withOnly, withType } from "./subset";

const LINES: { key: LineSwitch; name: string; hint: string }[] = [
  { key: "explicit", name: "Explicit", hint: "(collection, tag, project, derived from)" },
  { key: "session", name: "Session order", hint: "(next prompt of a session)" },
  { key: "refs", name: "Shared references", hint: "(files, links, ticket ids)" },
  { key: "sametext", name: "Same text", hint: "(identical prompts)" },
  { key: "similar", name: "Similar in meaning", hint: "(estimated)" },
];

const Head = ({ children }: { children: ReactNode }) => <h3 className="font-semibold text-[15px] leading-[1.35]">{children}</h3>;
/** One row: a checkbox, what it is and (at the right) a number. The whole row is the label. */
function Row({ checked, onChange, mark, children, count, data }: { checked: boolean; onChange: (on: boolean) => void; mark?: ReactNode; children: ReactNode; count?: number; data: Record<string, string> }) {
  return (
    <label className="flex min-w-0 cursor-pointer items-center gap-2 py-0.5 font-medium text-[14px] leading-[1.35]">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(!!v)} {...data} />
      {mark}{children}
      {count !== undefined && <span className="small num ms-auto shrink-0 ps-2">{count.toLocaleString("en-US")}</span>}
    </label>
  );
}

export function Controls({ snap, sub, refresh }: { snap: Snapshot; sub: Subset; refresh: () => Promise<unknown> }) {
  const f = useFilters(), [busy, setBusy] = useState(false);
  const on = anyOn(f, snap), counts = snap.counts, owned = collectionCounts(snap);
  const collections = snap.nodes.filter((n) => n.t === "collection");
  const words = snap.method === "tfidf-svd";
  return (
    <section aria-label="Controls" data-lattice-controls="" className="panel flex min-h-0 flex-col overflow-hidden max-[1099px]:order-2">
      <ScrollArea scrollbarGutter>
        <div className="grid content-start gap-5 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-[17px] leading-[1.35]">Filters</h2>
            <Button variant="outline" size="sm" data-select-all="" title={on ? "Untick every filter below, then tick only what you want to see" : "Tick every filter below"}
              onClick={() => editFilters((now) => withAll(now, snap, !on))}>{on ? "Deselect all" : "Select all"}</Button>
          </div>

          <LayoutRow snap={snap} />

          <Search snap={snap} sub={sub} />

          <div className="grid gap-1">
            <Head>Show</Head>
            {ORDER.filter((t) => counts[t]).map((t) => (
              <Row key={t} data={{ "data-type": t }} checked={f.types[t] !== false} onChange={(v) => editFilters((now) => withType(now, snap, t, v))} mark={<TypeMark type={t} />} count={counts[t]}>{TYPE_LABEL[t]}s</Row>
            ))}
            <p className="small">The numbers count everything in the picture, whatever is ticked.</p>
          </div>

          {collections.length > 0 && (
            <div className="grid gap-1" data-collections="">
              <Head>Collections</Head>
              {collections.map((c) => (
                <div key={c.id} className="flex min-w-0 items-center gap-2">
                  <div className="min-w-0 flex-1"><Row data={{ "data-col": c.id }} checked={f.cols[c.id] !== false} onChange={(v) => editFilters((now) => withCollection(now, c.id, v))} mark={<TypeMark type="collection" />} count={owned.get(c.id) ?? 0}>
                    <span className="min-w-0 truncate" title={c.n}>{c.n}</span>
                  </Row></div>
                  <Button variant="outline" size="xs" data-only={c.id} aria-label={`Show only ${c.n}`} onClick={() => editFilters((now) => withOnly(now, snap, c.id))}>Only</Button>
                </div>
              ))}
              <p className="small">Pick which collections to draw. A collection takes its documents with it; one that is also in another picked collection stays.</p>
            </div>
          )}

          <div className="grid gap-1">
            <Head>Connections</Head>
            {LINES.map((l) => (
              <Row key={l.key} data={{ "data-line": l.key }} checked={f[l.key]} onChange={(v) => editFilters((now) => ({ ...now, [l.key]: v }))}>
                <span className="min-w-0">{l.name} <span className="small">{l.hint}</span></span>
              </Row>
            ))}
          </div>

          {!!snap.edge_counts?.similar && (
            <div className="grid gap-3" data-similar="">
              <Head>Similar lines</Head>
              <div className="grid gap-1.5">
                <div className="flex items-baseline justify-between font-medium text-[14px]"><span>Closest per item</span><output data-out="k" className="num">{f.k}</output></div>
                <Slider data-slider="k" min={1} max={12} step={1} value={f.k} getAriaLabel={() => "Closest per item"} onValueChange={(v) => editFilters((now) => ({ ...now, k: Array.isArray(v) ? v[0] : v }))} />
              </div>
              <div className="grid gap-1.5">
                <div className="flex items-baseline justify-between font-medium text-[14px]"><span>Minimum score</span><output data-out="floor" className="num">{f.floor.toFixed(2)}</output></div>
                <Slider data-slider="floor" min={0.2} max={0.8} step={0.05} value={f.floor} getAriaLabel={() => "Minimum score"} onValueChange={(v) => editFilters((now) => ({ ...now, floor: Array.isArray(v) ? v[0] : v }))} />
              </div>
              <p className="small" data-sim-note="">{snap.method === "none" ? "Nothing to compare yet."
                : `Estimated from ${words ? "shared words (there are no stored vectors for most items: no embedding model is set, or indexing is not finished)" : "meaning (the stored embeddings)"}. These lines are guesses, not facts.`}</p>
            </div>
          )}

          <Row data={{ "data-lone": "" }} checked={f.hideLone} onChange={(v) => editFilters((now) => ({ ...now, hideLone: v }))}>
            <span className="min-w-0">Hide items with no connection{sub.lone ? <> <span className="small" data-lone-n="">({sub.lone.toLocaleString("en-US")})</span></> : null}</span>
          </Row>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => engine.relayout()}>Re-layout</Button>
            <Button variant="outline" size="sm" onClick={() => engine.recenter()}>Recenter</Button>
            <Button variant="outline" size="sm" loading={busy} onClick={async () => { setBusy(true); try { await refresh(); } finally { setBusy(false); } }}>Refresh</Button>
          </div>

          <p className="hint" data-later="">Not rebuilt yet: Edit colours, Entities, Entity kinds, Build with an agent and Build with a local model.</p>
        </div>
      </ScrollArea>
    </section>
  );
}
