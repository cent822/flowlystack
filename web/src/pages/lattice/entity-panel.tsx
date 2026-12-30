// What the panel adds for an entity (step 5a): its Sources (every line that touches it, with the exact quote, the item it came from, who made it and when) and Delete entity. Words are
// today's (../frontend/js/lattice/home.js, `loadEvidence()`, `deleteEntity()`). Quotes, names and notes come from agents and models: they are text only, never HTML. The sources are read
// when an entity is chosen; each entity has its own query key, so a slow first answer can never show under the second choice.
import { useQueryClient } from "@tanstack/react-query";
import { ago } from "@/lib/time";
import { toast } from "@/lib/toast";
import type { Snapshot } from "./data";
import { type Evidence, entityActions, useEvidence } from "./entities";
import { openHref } from "./kinds";
import { pick } from "./pick";
import { choose, engine } from "./store";
import { nodeIndex } from "./subset";
import { useConfirm } from "@/shared/confirm";

const who = (x: Evidence) => `${x.by || "unknown"}${x.via === "local" ? (/local/i.test(x.by) ? "" : " (local model)") : " via MCP"}`;

export function Sources({ snap, id }: { snap: Snapshot; id: string }) {
  const q = useEvidence(id), index = nodeIndex(snap);
  if (q.isError) return <p className="small" data-sources-error="">Could not read the sources ({q.error instanceof Error ? q.error.message : "unknown"}).</p>;
  if (!q.data) return <p className="small" data-sources-loading="">Loading the sources…</p>;
  const rows = q.data.evidence;
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-1" data-sources="">
      <h3 className="mt-2 flex items-baseline gap-2 font-semibold text-[14px] leading-[1.35]">Sources <span className="small num">{rows.length.toLocaleString("en-US")}</span></h3>
      <ul className="grid gap-3">
        {rows.map((x, k) => {
          const at = index.get(x.item), nd = at === undefined ? null : snap.nodes[at], href = nd ? openHref(snap, nd, at!) : "";
          const src = x.source_gone ? <span data-gone="" className="font-semibold">source no longer exists</span>
            : nd ? <><button type="button" data-pick={x.item} onClick={() => pick(snap, x.item)} className="cursor-pointer rounded-sm text-start text-(--link) underline underline-offset-2">{nd.n}</button>{href && <> <a href={href} className="rounded-sm text-(--link) underline underline-offset-2">Open</a></>}</>
            : <span className="small">{x.item}</span>;
          const what = x.type === "mentions" ? "Mentioned in" : x.direction === "out" ? `Related to ${x.other?.name || "?"} (${x.label}), found in` : `${x.other?.name || "?"} is related to this (${x.label}), found in`;
          return (
            <li key={k} data-source="" className="grid gap-1">
              <blockquote className="border-s-2 border-(--line-strong) ps-2 text-[13px] leading-[1.5]">“{x.quote}”</blockquote>
              <p className="small">{what} {src}<br />by {who(x)} · {ago(x.when)}{x.run_note ? ` · ${x.run_note}` : ""}{x.hidden ? " · run hidden" : ""}</p>
            </li>
          );
        })}
      </ul>
      <p className="small">A source is the exact quote an agent gave; FlowlyStack checked it occurs in that item when it was added. It shows what the agent claimed, not that the claim is right.</p>
    </section>
  );
}

/** Delete entity: a question, then a toast with Undo. Returns the button's click handler and the question to put on the page. */
export function useDeleteEntity() {
  const [ask, question] = useConfirm(), qc = useQueryClient();
  const del = (id: string, name: string) => ask({
    title: "Delete this entity?", message: `“${name}” and every link that touches it will be deleted from all runs. You can undo it for a few seconds.`, confirm: "Delete entity",
    run: async () => {
      const reload = () => qc.invalidateQueries({ queryKey: ["kgraph", "entities"], exact: true });
      await entityActions(reload, (e) => toast({ message: e instanceof Error ? e.message : String(e), kind: "failed", ms: 5000 })).removeEntity(id, name);
      engine.select(null); choose(null);
    },
  });
  return [del, question] as const;
}
