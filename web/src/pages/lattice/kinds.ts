// What the panel says about a chosen item: its lines grouped by kind, with the group names of the released app (../frontend/js/lattice/home.js, `panel()`). One table (the
// entity rows came with step 5a: "Mentioned in", "Entities in this item", "Related to", "Related from"). The panel reads the SNAPSHOT, not the drawn picture: a neighbour that a filter hides is
// still listed, and choosing it shows it again. Only the Similar lines follow the two sliders (the stored lines the sliders allow).
import type { GNodeRow, Snapshot } from "./data";
import type { Filters } from "./subset";
import { adjacency } from "./subset";

/** The name of a group when the chosen item is the "from" side of the line (or the line has no side). */
export const KIND_LABEL: Record<string, string> = {
  in_collection: "In collection", tagged: "Tag", in_project: "In project", followed_by: "Followed by", same_text: "Same text", refers_to: "Refers to", refers_doc: "Names the document",
  derived_from: "Derived from", used_in: "Used in Linkshell", similar: "Similar in meaning",
  // the name of a group seen from the other end, or when the chosen item is of a certain type
  in_here: "Documents here", derived_to: "Studio versions of it", tagged_here: "Carrying this tag", in_project_here: "Prompts in this project", named_in: "Named in",
  mentioned_in: "Mentioned in", mentions_here: "Entities in this item", related_to: "Related to", related_from: "Related from",
  used_here: "Prompts used in this project", named_by: "Named in prompts", next_in_session: "Next in the session", previous_in_session: "Previous in the session", copies_of_it: "Copies of it (same text)",
};
export const PER_GROUP = 30;

/** `lab`: the name of a relationship (an entity line); `c`: an entity's colour (light, dark). */
export type Row = { id: string; n: string; t: string; score: number; lab: string; c?: [string, string] };
export type Group = { key: string; label: string; rows: Row[]; more: number };

/** The group a line belongs to, seen from node `i` (`e` = the line). Today's rules, in today's order. */
function groupKey(snap: Snapshot, e: Snapshot["edges"][number], i: number) {
  const type = snap.nodes[i].t;
  let kind = e[2];
  if (kind === "mentions") kind = type === "entity" ? "mentioned_in" : "mentions_here";
  else if (kind === "related") kind = e[0] === i ? "related_to" : "related_from";
  if (kind === "in_collection" && type === "collection") kind = "in_here";
  if (kind === "derived_from" && e[1] === i) kind = "derived_to";
  if (kind === "tagged" && type === "tag") kind = "tagged_here";
  if (kind === "in_project" && type === "project") kind = "in_project_here";
  if (kind === "refers_to" && type === "reference") kind = "named_in";
  if (kind === "refers_doc" && type === "document") kind = "named_by";
  if (kind === "used_in" && type === "linkshell") kind = "used_here";
  if (kind === "followed_by") kind = e[0] === i ? "next_in_session" : "previous_in_session";
  if (kind === "same_text") kind = e[1] === i ? "copies_of_it" : "same_text";
  return kind;
}

/** What node `i` connects to: a group for each kind of line, in the order the lines are met; rows by score, at most 30 a group. */
export function groupsOf(snap: Snapshot, i: number, f: Filters): Group[] {
  const by = new Map<string, Row[]>();
  for (const ei of adjacency(snap)[i]) {
    const e = snap.edges[ei];
    if (e[2] === "similar" && (!f.similar || e[3] < f.floor || e[4] >= f.k)) continue;
    const other = snap.nodes[e[0] === i ? e[1] : e[0]], key = groupKey(snap, e, i);
    (by.get(key) || by.set(key, []).get(key)!).push({ id: other.id, n: other.n, t: other.t, score: e[3], lab: e[5]?.l ?? "", c: other.c });
  }
  return [...by].map(([key, all]) => {
    const rows = all.sort((a, b) => b.score - a.score);
    return { key, label: KIND_LABEL[key] ?? key, rows: rows.slice(0, PER_GROUP), more: Math.max(0, rows.length - PER_GROUP) };
  });
}

/** Where Open goes, or "" (a tag, a reference and a project have no page). A document opens inside the first collection it is in. */
export function openHref(snap: Snapshot, n: GNodeRow, i: number): string {
  if (n.t === "prompt") return "#/prompts/" + encodeURIComponent(n.id);
  if (n.t === "studio") return "#/studio/" + encodeURIComponent(n.id);
  if (n.t === "collection") return "#/collections/" + encodeURIComponent(n.id);
  if (n.t === "linkshell") return "#/linkshell/" + encodeURIComponent(n.id.split(":")[1]);
  if (n.t === "document") {
    const e = adjacency(snap)[i].map((k) => snap.edges[k]).find((x) => x[2] === "in_collection" && x[0] === i);
    return e ? `#/collections/${encodeURIComponent(snap.nodes[e[1]].id)}/documents/${encodeURIComponent(n.id)}` : "";
  }
  return "";
}

/** The collections a document is in (nodes), for Add to collection. */
export const collectionsOfDocument = (snap: Snapshot, i: number) => adjacency(snap)[i].map((k) => snap.edges[k]).filter((e) => e[2] === "in_collection" && e[0] === i).map((e) => snap.nodes[e[1]]);
