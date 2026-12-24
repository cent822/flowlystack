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
