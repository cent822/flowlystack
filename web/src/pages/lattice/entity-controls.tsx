// The entity parts of the controls card (step 5a): the Entities switch, the Entity kinds, the Entity runs with their actions, the explanation and "Build with an agent (MCP)". Words are
// today's (../frontend/js/lattice/home.js, `entityControls()`, `runAction()`). Nothing here sends text anywhere: an action changes a run on the server, and the page reads the layer again.
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ago } from "@/lib/time";
import { toast } from "@/lib/toast";
import { CopyButton } from "@/shared/copy-button";
import { useConfirm } from "@/shared/confirm";
import type { Snapshot } from "./data";
import { type Batch, activeKinds, entityActions, useEntities, useKinds } from "./entities";
import { KindMark } from "./legend";
import { EditKinds } from "./kinds-dialog";
import { Head, Row } from "./rows";
import { editFilters, useFilters } from "./store";
import { entityNodes, kindsOf } from "./subset";

/** What an agent should do first (today's `AGENT_PROMPT`): nothing is added until the user says yes in the chat. */
export const AGENT_PROMPT = "Use the flowlystack MCP tools to add entities to my Lattice. First call graph_unprocessed and tell me how many prompts and documents have not been read yet. Then read about 10 of them (library_get, studio_get or collections_search) and show me the entities and links you would add, each with the exact quote it comes from. Only after I say yes, call graph_start_run once and then graph_add. Every link needs the item id and a quote copied exactly from that item.";

/** The row in Connections: disabled and unticked while there are no entities, with one sentence under it. */
export function EntitySwitch() {
  const f = useFilters(), layer = useEntities().data, n = layer?.entities.length ?? 0, runs = layer?.batches.length ?? 0;
  return (
    <>
      <Row data={{ "data-entities": "" }} checked={n ? f.entities : false} onChange={(v) => editFilters((now) => ({ ...now, entities: v }))} count={n || undefined} disabled={!n}>
        <span className="min-w-0">Entities <span className="small">(made by an agent)</span></span>
      </Row>
      {!n && !runs && (
        <p className="small" data-entities-none="">Nothing yet. An agent with a write token can add entities (people, tools, concepts), each with a quote from its source: see <a href="#/settings" className="rounded-sm text-(--link) underline underline-offset-2">Settings &gt; MCP</a> and the setup guide.</p>
      )}
    </>
  );
}

/** One box for each kind that has entities (a deleted kind counts under Other); the kind's word has its hint as a title. */
export function EntityKinds({ snap }: { snap: Snapshot }) {
  const f = useFilters(), kinds = useKinds().data?.kinds, nodes = entityNodes(snap);
  const order = activeKinds(kinds).map((k) => k.slug), slugs = kindsOf(snap).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  return (
    <div className="grid gap-1" data-entity-kinds="">
      <div className="flex items-center justify-between gap-2"><Head>Entity kinds</Head><EditKinds /></div>
      {slugs.map((slug) => {
        const of = nodes.filter((n) => n.k === slug), hint = kinds?.find((k) => k.slug === slug)?.hint;
        return (
          <Row key={slug} data={{ "data-kind": slug }} checked={f.kinds[slug] !== false} onChange={(v) => editFilters((now) => ({ ...now, kinds: { ...now.kinds, [slug]: v } }))} mark={<KindMark c={of[0].c} />} count={of.length}>
            <span className="min-w-0 truncate" title={hint || undefined}>{of[0].kl}</span>
          </Row>
        );
      })}
    </div>
  );
}

const who = (b: Batch) => `${b.by || "unknown"}${b.via === "local" && !/local/i.test(b.by) ? " (local model)" : ""}`;
const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** The runs: Hide or Show, Undo or Restore, Delete. Hide keeps a run but takes it out of the picture; Undo takes it out everywhere and can be reversed; Delete is for good, with an Undo for a moment. */
export function EntityRuns() {
  const layer = useEntities().data, qc = useQueryClient(), [ask, question] = useConfirm(), runs = layer?.batches ?? [];
  if (!runs.length) return null;
  const reload = () => qc.invalidateQueries({ queryKey: ["kgraph", "entities"], exact: true });
  const failed = (e: unknown) => toast({ message: e instanceof Error ? e.message : String(e), kind: "failed", ms: 5000 });
  const act = entityActions(reload, failed);
  const bad = layer?.damaged.length ?? 0;
  return (
    <div className="grid gap-2" data-entity-runs="">
      <Head>Entity runs</Head>
      <ul className="grid gap-2">
        {runs.map((b) => {
          const state = b.undone ? "Undone" : b.hidden ? "Hidden" : "", name = b.note || "this run";
          const btn = (label: string, run: () => void, key: string) => <Button key={key} variant="outline" size="xs" data-run={key} data-id={b.id} onClick={run}>{label}</Button>;
          return (
            <li key={b.id} data-run-row={b.id} className="grid gap-1 rounded-lg border p-2.5">
              <div className="flex flex-wrap items-center gap-2 font-semibold text-[14px] leading-[1.35]">
                <span className="min-w-0 break-words">{b.note || (b.run ? "Run" : "Addition")}</span>
                {state && <span className="rounded border px-1.5 text-[12px] font-semibold uppercase leading-[1.5]" data-state="">{state}</span>}
              </div>
              <p className="small">{count(b.entities, "entity", "entities")} · {count(b.edges, "link", "links")} · by {who(b)} · {ago(b.updated)}</p>
              <div className="flex flex-wrap gap-1.5">
                {b.undone ? btn("Restore", () => act.reinstate(b.id, name), "reinstate") : <>{btn(b.hidden ? "Show" : "Hide", () => act.hide(b.id, !b.hidden, name), b.hidden ? "show" : "hide")}{btn("Undo", () => act.undo(b.id, name), "undo")}</>}
                {btn("Delete", () => ask({
                  title: "Delete this run?", message: `“${name}” (${b.entities} entities, ${b.edges} links) will be deleted. You can undo it for a few seconds.`, confirm: "Delete",
                  run: async () => { await act.remove(b.id, name); },
                }), "delete")}
              </div>
            </li>
          );
        })}
        {bad > 0 && <li className="small" data-damaged="">{count(bad, "file", "files")} in the entity folder could not be read and {bad === 1 ? "was" : "were"} left alone.</li>}
      </ul>
      <p className="small">Hide keeps a run but removes it from the picture. Undo removes it everywhere and can be reversed. Delete is for good (with an Undo for a moment).</p>
      {question}
    </div>
  );
}

/** The explanation, and the way in by an agent: the starter prompt as text, Copy and a link to Settings > MCP. */
export function EntityAgent() {
  return (
    <>
      <p className="small" data-entities-what=""><b>Entities (optional):</b> the people, tools and concepts found inside your items, drawn as triangles linked to the items that mention them. Add them with an agent or a local model; each item is read once.</p>
      <div className="grid gap-2" data-agent="">
        <Head>Build with an agent (MCP)</Head>
        <p className="small">Connect Claude Code or another MCP client with a write token, then ask it to add entities. The agent reads your items itself, and nothing is added until you agree in the chat. FlowlyStack checks every link's quote against the item. One run, one Undo.</p>
        <p className="rounded-lg border bg-(--sunken) p-2.5 text-[13px] leading-[1.5] text-(--soft)" data-starter="">{AGENT_PROMPT}</p>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={AGENT_PROMPT} />
          <Button variant="outline" size="sm" render={<a href="#/settings" />}>Settings &gt; MCP</Button>
        </div>
      </div>
    </>
  );
}
