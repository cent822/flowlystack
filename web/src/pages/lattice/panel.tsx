// The selection panel (step 3): the chosen item's name and type, the buttons (Open, Focus on this, Tag, Add to collection) and what it connects to, grouped by kind. Words, groups and
// rules are today's (../frontend/js/lattice/home.js, `panel()`); the group names are one table in kinds.ts. It reads the snapshot, not the picture. Entities (their sources, "Also called",
// Delete entity) come with step 5. Text from the user's files is text only, cut with "…" with the whole name as a title.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/lib/toast";
import { AddDialog, TagDialog, readTags } from "./actions";
import { TYPE_LABEL, isType } from "./colours";
import type { GNodeRow, Snapshot } from "./data";
import { NodeMark, TypeMark } from "./legend";
import { Sources, useDeleteEntity } from "./entity-panel";
import { collectionsOfDocument, groupsOf, openHref } from "./kinds";
import { pick } from "./pick";
import { setFocus, useChosen, useFilters, useFocus } from "./store";
import { nodeIndex } from "./subset";

const plural = (n: number) => `${n.toLocaleString("en-US")} connection${n === 1 ? "" : "s"} stored`;

export function Panel({ snap, refresh }: { snap: Snapshot; refresh: () => Promise<unknown> }) {
  const chosen = useChosen(), f = useFilters(), focus = useFocus(), at = chosen ? nodeIndex(snap).get(chosen) : undefined, n: GNodeRow | undefined = at === undefined ? undefined : snap.nodes[at];
  const [tags, setTags] = useState<string[]>([]), [tagging, setTagging] = useState(false), [adding, setAdding] = useState(false), [kept, setKept] = useState<GNodeRow>();
  const mine = n && n.t === "document" ? collectionsOfDocument(snap, at!) : [];
  const others = snap.nodes.filter((c) => c.t === "collection" && !mine.some((m) => m.id === c.id));
  const addToCollection = () => {
    if (!mine.length) { toast({ message: "This document is not in a collection that can be copied from.", kind: "info", ms: 4000 }); return; }
    if (!others.length) { toast({ message: "It is already in every collection.", kind: "info", ms: 4000 }); return; }
    setKept(n); setAdding(true);
  };
  const tagIt = async () => { const t = await readTags(n!); if (t) { setKept(n); setTags(t); setTagging(true); } };
  const [del, question] = useDeleteEntity(), entity = n?.t === "entity";
  const href = n ? openHref(snap, n, at!) : "";
  const groups = n ? groupsOf(snap, at!, f) : [];
  return (
    <aside aria-label="Selected item" data-lattice-panel="" className="panel flex min-h-0 min-w-0 flex-col overflow-hidden max-[1099px]:order-3">
      <ScrollArea scrollbarGutter>
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-2 p-4">
          {n ? (
            <>
              <h2 className="break-words font-semibold text-[17px] leading-[1.35]" title={n.n}>{n.n}</h2>
              <p className="small" data-sub="">
                {entity ? <><span className="me-1.5 inline-flex align-middle"><NodeMark n={n} /></span>Entity · {n.kl}{n.kw ? ` (was ${n.kw}, deleted)` : ""} · made by an agent · {plural(n.d)}</>
                  : <>{isType(n.t) && <span className="me-1.5 inline-flex align-middle"><TypeMark type={n.t} id={n.id} /></span>}{isType(n.t) ? TYPE_LABEL[n.t] : n.t}{n.rk ? ` (${n.rk})` : ""} · {plural(n.d)}</>}
              </p>
              {entity && !!n.al?.length && <p className="text-[14px] leading-[1.5]" data-alias=""><span className="small">Also called</span> {n.al.join(", ")}</p>}
              {entity && n.note && <p className="text-[14px] leading-[1.5]" data-note="">{n.note}</p>}
              <div className="flex flex-wrap gap-2" data-buttons="">
                {href && <Button variant="outline" size="sm" render={<a href={href} />}>Open</Button>}
                {n.t !== "tag" && focus?.id !== n.id && <Button variant="outline" size="sm" data-act="focus" onClick={() => setFocus({ id: n.id, depth: 1 })}>Focus on this</Button>}
                {entity && <Button variant="outline" size="sm" data-act="delent" onClick={() => del(n.id, n.n)}>Delete entity</Button>}
                {(n.t === "prompt" || n.t === "studio") && <Button variant="outline" size="sm" data-act="tag" onClick={tagIt}>Tag</Button>}
                {n.t === "document" && <Button variant="outline" size="sm" data-act="add" onClick={addToCollection}>Add to collection</Button>}
              </div>
              {entity && <Sources snap={snap} id={n.id} />}
              {groups.length ? groups.map((g) => (
                <section key={g.key} data-group={g.key} className="grid grid-cols-[minmax(0,1fr)] gap-1">
                  <h3 className="mt-2 flex items-baseline gap-2 font-semibold text-[14px] leading-[1.35]">{g.label} <span className="small num" data-count="">{(g.rows.length + g.more).toLocaleString("en-US")}</span></h3>
                  <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                    {g.rows.map((r) => (
                      <li key={r.id}>
                        <button type="button" data-pick={r.id} title={r.n} onClick={() => pick(snap, r.id)}
                          className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-start font-medium text-[14px] leading-[1.35] hover:bg-(--hover) focus-visible:outline-2 focus-visible:outline-(--focus)">
                          <NodeMark n={r} /><span className="min-w-0 flex-1 truncate">{r.n}</span>{r.lab && <span className="small shrink-0">{r.lab}</span>}
                          {g.key === "similar" && <span className="small num shrink-0">{r.score.toFixed(2)}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {g.more > 0 && <p className="small">{g.more.toLocaleString("en-US")} more not listed.</p>}
                </section>
              )) : <p className="hint">Nothing visible is connected to this with the current settings.</p>}
              <p className="sr-only" role="status" aria-live="polite">{`Chosen: ${n.n}, ${isType(n.t) ? TYPE_LABEL[n.t] : n.t}, ${n.d} connections stored`}</p>
            </>
          ) : (
            <>
              <h2 className="font-semibold text-[17px] leading-[1.35]">Nothing chosen</h2>
              <p className="hint">Click a point, or search for an item, to see what it connects to. Drag a point to move it, drag the background to pan, scroll to zoom.</p>
            </>
          )}
        </div>
      </ScrollArea>
      {question}
      <TagDialog of={kept} tags={tags} open={tagging} close={() => setTagging(false)} saved={refresh} />
      <AddDialog of={kept} from={kept ? collectionsOfDocument(snap, nodeIndex(snap).get(kept.id) ?? 0) : []} others={kept ? snap.nodes.filter((c) => c.t === "collection" && !collectionsOfDocument(snap, nodeIndex(snap).get(kept.id) ?? 0).some((m) => m.id === c.id)) : []} open={adding} close={() => setAdding(false)} added={refresh} />
    </aside>
  );
}
