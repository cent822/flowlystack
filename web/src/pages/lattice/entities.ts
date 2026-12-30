// The entity layer (step 5a): the people, tools and concepts that agents (or a local model) found inside the user's items, each with the exact quote it came from. The server keeps them
// as runs (batches) of its own; this page reads them fresh on every look and after every action (no stream, Q6) and merges them into the snapshot, so `subset()`, the panel and the
// engine see one picture. Words and rules are today's (../frontend/js/lattice/home.js, `rebuild()`). Text from agents and models is text only, never HTML.
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import type { GNodeRow, Snapshot } from "./data";

export type Entity = { id: string; name: string; kind: string; aliases: string[]; note: string; batches: string[] };
export type EntityEdge = { type: "mentions" | "related"; from: string; to: string; label: string; item: string; batch: string; source_gone: boolean };
export type Batch = { id: string; ts: number; updated: number; by: string; via: "mcp" | "local"; note: string; entities: number; merged: number; edges: number; hidden: boolean; undone: number; run: boolean };
export type Layer = { entities: Entity[]; edges: EntityEdge[]; batches: Batch[]; damaged: string[] };
/** One of the user's entity kinds (kinds.json on the server). Colours are `#rrggbb`. A deleted kind is flagged, never removed. */
export type Kind = { slug: string; label: string; hint: string; light: string; dark: string; builtin: boolean; deleted: boolean };
export type KindsAnswer = { kinds: Kind[]; limits: { total: number; label: number; hint: number } };
/** One line of an entity's evidence (GET kgraph/entity/{id}). */
export type Evidence = { type: "mentions" | "related"; label: string; item: string; quote: string; source_gone: boolean; batch: string; by: string; via: string; when: number; run_note: string; hidden: boolean; direction: "out" | "in" | ""; other: { id: string; name: string; kind: string } | null };

export const OTHER = "other";
const GREY: [string, string] = ["#8a8f98", "#9aa0a8"];

/** Read on every look (agents add while the page is open); asked again after each action by the page that made it. */
export const useEntities = () => useQuery({ queryKey: ["kgraph", "entities"], queryFn: () => api<Layer>("kgraph/entities"), refetchOnMount: "always" });
/** The kinds are display data: read on every look too. */
export const KINDS_KEY = ["kgraph", "kinds"] as const;
export const useKinds = () => useQuery({ queryKey: KINDS_KEY, queryFn: () => api<KindsAnswer>("kgraph/kinds"), refetchOnMount: "always" });
/** The evidence of one entity; asked when it is chosen, and a later choice has its own key, so the first answer can never show under the second. */
export const useEvidence = (id: string) => useQuery({ queryKey: ["kgraph", "entity", id], queryFn: () => api<{ evidence: Evidence[] }>("kgraph/entity/" + encodeURIComponent(id)), refetchOnMount: "always", gcTime: 0, retry: false });

const find = (kinds: Kind[] | undefined, slug: string) => kinds?.find((k) => k.slug === slug);
/** The slug an entity is shown under: its own while that kind is active, else Other. */
export const shownKind = (kinds: Kind[] | undefined, slug: string) => { const k = find(kinds, slug); return k && !k.deleted ? slug : OTHER; };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const kindLabel = (kinds: Kind[] | undefined, slug: string) => find(kinds, shownKind(kinds, slug))?.label || cap(OTHER);
/** "Technology" for an entity whose kind is deleted, else "": the panel says "(was Technology, deleted)". */
export const wasLabel = (kinds: Kind[] | undefined, raw: string) => { const k = find(kinds, raw); return k && k.deleted ? k.label : ""; };
export const kindColours = (kinds: Kind[] | undefined, slug: string): [string, string] => { const k = find(kinds, shownKind(kinds, slug)); return k ? [k.light, k.dark] : GREY; };
export const activeKinds = (kinds: Kind[] | undefined) => (kinds ?? []).filter((k) => !k.deleted);

/** The snapshot with the entity layer joined to it: entities are nodes after the base ones, `mentions` goes from the item to the entity, `related` from entity to entity (the label, the batch
 *  and a "source gone" flag in the sixth part). A mention whose item is not in the picture (left out by the cap, or gone) is not drawn; it stays in the evidence. A node's `d` counts the lines drawn
 *  to it. With no entities the snapshot itself comes back, so nothing is made again. */
export function mergeEntities(base: Snapshot, layer: Layer | undefined, kinds: Kind[] | undefined): Snapshot {
  if (!layer?.entities.length) return base;
  const nodes: GNodeRow[] = base.nodes.slice(), edges = base.edges.slice(), at = new Map(base.nodes.map((n, i) => [n.id, i]));
  for (const e of layer.entities) {
    at.set(e.id, nodes.length);
    nodes.push({ id: e.id, t: "entity", n: e.name, d: 0, k: shownKind(kinds, e.kind), kl: kindLabel(kinds, e.kind), kw: wasLabel(kinds, e.kind), al: e.aliases || [], note: e.note || "", c: kindColours(kinds, e.kind) });
  }
  for (const x of layer.edges) {
    const a = at.get(x.type === "mentions" ? x.item : x.from), b = at.get(x.to);
    if (a === undefined || b === undefined) continue;
    edges.push([a, b, x.type, 1, 0, { l: x.label, b: x.batch, g: x.source_gone }]);
    if (nodes[a].t === "entity") nodes[a].d++;
    if (nodes[b].t === "entity") nodes[b].d++;
  }
  return { ...base, nodes, edges };
}

const enc = encodeURIComponent;
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** What the user can do to a run or an entity. Each action asks the server, says what happened in a toast (with an Undo or a Restore where there is one) and has the layer read again.
 *  `reload` reads it; `failed` shows a failure. Delete is for good on the server: the Undo is the toast's, from the raw rows the server gave back. */
export function entityActions(reload: () => unknown, failed: (e: unknown) => void) {
  const call = <T,>(method: string, path: string, body?: unknown) => api<T>(path, { method, body });
  const act = {
    async hide(id: string, hidden: boolean, name: string) {
      try { await call("PATCH", `kgraph/batches/${enc(id)}`, { hidden }); toast({ message: hidden ? `Hidden “${name}” from the picture.` : `“${name}” is shown again.`, ms: 3000 }); } catch (e) { failed(e); }
      await reload();
    },
    async undo(id: string, name: string) {
      try { await call("POST", `kgraph/batches/${enc(id)}/undo`); toast({ message: `Undid “${name}”: it is gone from the picture and from agents. Nothing was deleted.`, action: "Restore", ms: 9000, onAction: () => { void act.reinstate(id, name); } }); } catch (e) { failed(e); }
      await reload();
    },
    async reinstate(id: string, name: string) {
      try { await call("POST", `kgraph/batches/${enc(id)}/reinstate`); toast({ message: `“${name}” is back.`, ms: 3000 }); } catch (e) { failed(e); }
      await reload();
    },
    async remove(id: string, name: string) {
      try {
        const r = await call<{ removed: unknown }>("DELETE", `kgraph/batches/${enc(id)}`);
        toast({ message: `Deleted “${name}”.`, action: "Undo", ms: 9000, onAction: async () => { try { await call("POST", "kgraph/batches/restore", { removed: r.removed }); } catch (e) { toast({ message: "Could not restore it: " + reason(e), kind: "failed", ms: 5000 }); } await reload(); } });
      } catch (e) { failed(e); }
      await reload();
    },
    async removeEntity(id: string, name: string) {
      try {
        const r = await call<{ removed: unknown }>("DELETE", `kgraph/entities/${enc(id)}`);
        toast({ message: `Deleted “${name}”.`, action: "Undo", ms: 9000, onAction: async () => { try { await call("POST", "kgraph/entities/restore", { removed: r.removed }); } catch (e) { toast({ message: "Could not restore it: " + reason(e), kind: "failed", ms: 5000 }); } await reload(); } });
      } catch (e) { failed(e); }
      await reload();
    },
  };
  return act;
}
