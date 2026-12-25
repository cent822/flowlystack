import { useSyncExternalStore } from "react";
// What each kind of node and line looks like, in one place (the table of the checklist, Q2 and L8-R5). Nodes take Theme 02's chart slots (or a neutral), each with a
// shape that tells it apart where colour alone would not (three types are circles). Colours are CSS variables read when the picture is drawn, so a change of theme only
// needs a redraw. Entities keep the user's own kind colours (step 5); until then they use the neutral `ink`.
export const TYPES = ["prompt", "studio", "document", "collection", "tag", "project", "reference", "linkshell", "entity"] as const;
export type NodeType = (typeof TYPES)[number];
/** The order of the legend and of the controls (today's `ORDER`). */
export const ORDER: NodeType[] = ["prompt", "studio", "document", "collection", "tag", "project", "reference", "linkshell"];
export const TYPE_LABEL: Record<NodeType, string> = { prompt: "Library prompt", studio: "Studio prompt", document: "Document", collection: "Collection", tag: "Tag", project: "Project", reference: "Reference", entity: "Entity", linkshell: "Linkshell project" };
export type Shape = "circle" | "square" | "diamond" | "hexagon" | "pentagon" | "cross" | "triangle";
export const TYPE_SHAPE: Record<NodeType, Shape> = { prompt: "circle", studio: "circle", document: "circle", collection: "square", tag: "diamond", project: "hexagon", reference: "pentagon", linkshell: "cross", entity: "triangle" };
/** The CSS variable of each type (DESIGN-theme-02.md: `--soft` is the role "muted", `--placeholder` and `--ink` are neutrals). */
export const TYPE_VAR: Record<NodeType, string> = {
  prompt: "--chart-1", studio: "--chart-5", document: "--chart-3", collection: "--chart-4", tag: "--chart-6", project: "--chart-2", reference: "--placeholder", linkshell: "--ink", entity: "--ink",
};
/** Step 5b (Q3): the table above written out as light and dark `#rrggbb` pairs, for the chips of Edit colours (which show both modes at once) and as the resolver's default.
 *  A check proves each pair equals the computed value of its variable in both modes (tests/lattice-colours.mjs). Entities are not here: they have their own kind colours. */
export const EDITABLE = ["prompt", "studio", "document", "collection", "tag", "project", "reference", "linkshell"] as const;
export type EditableType = (typeof EDITABLE)[number];
export const PAIRS: Record<EditableType, [string, string]> = {
  prompt: ["#007E9C", "#1698B0"], studio: ["#8A5A9E", "#A374B8"], document: ["#4A6FB5", "#6288D0"], collection: ["#BF8014", "#C08A2A"],
  tag: ["#4F8A4C", "#5E9E5A"], project: ["#E8571F", "#E8622E"], reference: ["#5A6D79", "#9BA7AD"], linkshell: ["#243840", "#F1F3F3"],
};

/** The user's own colours (kgraph/colours.json on the server): only the changes, a light and/or dark colour per type and per collection. A small store outside React (like store.ts). */
export type Override = { light?: string; dark?: string };
export type Overrides = { types: Record<string, Override>; collections: Record<string, Override> };
const NONE: Overrides = { types: {}, collections: {} };
let ov: Overrides = NONE;
const listeners = new Set<() => void>();
export const overridesNow = () => ov;
export function setOverrides(d: Partial<Overrides> | null | undefined) { ov = { types: d?.types ?? {}, collections: d?.collections ?? {} }; listeners.forEach((f) => f()); }
export const useOverrides = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => ov);
/** A local change while a colour is being picked (nothing is saved yet): the board and every dot follow at once. */
export function previewColour(kind: "type" | "collection", key: string, mode: "light" | "dark", hex: string) {
  const m = kind === "collection" ? ov.collections : ov.types;
  setOverrides({ types: kind === "type" ? { ...m, [key]: { ...m[key], [mode]: hex } } : ov.types, collections: kind === "collection" ? { ...m, [key]: { ...m[key], [mode]: hex } } : ov.collections });
}

/** The ONE place a node's colour is decided: a collection's own colour, else the Collections type's, else the table's pair (Q3). Entities are not handled here (their kind carries a colour). */
export function nodeColour(t: string, id?: string, dark = false, o: Overrides = ov): string {
  const w = dark ? "dark" : "light", pair = (PAIRS as Record<string, [string, string]>)[t] ?? PAIRS.linkshell;
  if (t === "collection" && id && o.collections[id]?.[w]) return o.collections[id][w]!;
  return o.types[t]?.[w] || pair[dark ? 1 : 0];
}

export const isType = (t: string): t is NodeType => (TYPES as readonly string[]).includes(t);
export const typeVar = (t: string) => TYPE_VAR[isType(t) ? t : "entity"];

/** The lines, all solid (Theme 02: never dashed), told apart by weight and opacity only, in `muted`. `w` is screen pixels, `a` the opacity. Similar lines are the thinnest and the
 *  faintest, and fainter still for a weaker score. */
export type LineKey = "explicit" | "refs" | "session" | "same" | "sim3" | "sim2" | "sim1" | "mentions" | "related";
export const LINE: Record<LineKey, { w: number; a: number; label: string }> = {
  explicit: { w: 1.5, a: 0.55, label: "explicit" },
  refs: { w: 1.2, a: 0.5, label: "shared reference" },
  session: { w: 1.2, a: 0.38, label: "next prompt in a session" },
  same: { w: 2.2, a: 0.7, label: "same text" },
  sim3: { w: 1, a: 0.26, label: "similar (estimated)" },
  sim2: { w: 1, a: 0.17, label: "similar (estimated)" },
  sim1: { w: 1, a: 0.1, label: "similar (estimated)" },
  mentions: { w: 1, a: 0.6, label: "mentioned in" },
  related: { w: 1.8, a: 0.9, label: "related to" },
};
/** Which line a snapshot line is, by its kind and score. */
export function lineKey(kind: string, score: number): LineKey {
  if (kind === "similar") return score >= 0.6 ? "sim3" : score >= 0.4 ? "sim2" : "sim1";
  if (kind === "followed_by") return "session";
  if (kind === "same_text") return "same";
  if (kind === "refers_to" || kind === "refers_doc") return "refs";
  if (kind === "mentions") return "mentions";
  if (kind === "related") return "related";
  return "explicit";
}
