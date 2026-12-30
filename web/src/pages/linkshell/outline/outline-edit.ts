// What the Outline view works out from a plan and does to it, as plain functions (like edit.ts): the rows in order, where a new block goes, adding with the run order kept, moving into and out of a phase,
// Clear plan, and the arithmetic of choosing rows. No React, no DOM, no network. A plan is never changed: a change makes the next plan, or gives the same one back. The words of the refusals are today's.
// Ready is never stored. A graph save replaces the whole graph, so blocks are copied (`...b`), never rebuilt from the fields the Outline shows. Checked in node on its own
// (tests/linkshell-outline-pure.mjs). Relative imports of code carry the .ts ending so node runs this file as it is; the ones of types are erased.
import { NEW, NEW_FRAME, newId, pushOut, snap } from "../canvas/edit.ts";
import { frameHeight, indexOf, runIndex } from "../canvas/geometry.ts";
import type { Block, Frame, Link, Plan } from "../canvas/types";

export const isStep = (b: Block) => b.type === "prompt" || b.type === "start";
const isAttachable = (b: Block) => b.type === "spec" || b.type === "reference";

/** The plan as the Outline groups it: the Brief, each phase with its steps and its loose blocks, and what sits in no phase. `feeds` holds, for each Spec or Reference, the Prompts it is linked to in
 *  EITHER direction (the canvas draws no arrows; what Copy puts with a Prompt) in run order; it sits under the first of them. */
export type Layout = {
  brief?: Block; frames: { f: Frame; steps: Block[]; loose: Block[] }[]; none: { steps: Block[]; loose: Block[] };
  kids: Map<string, Block[]>; feeds: Map<string, Block[]>;
};
export function layoutOf(plan: Plan): Layout {
  const idx = runIndex(plan), known = new Set(plan.frames.map((f) => f.id)), by = new Map(plan.blocks.map((b) => [b.id, b]));
  const pos = (a: Block, b: Block) => idx.get(a.id)! - idx.get(b.id)! || a.y - b.y || a.x - b.x, at = (a: Block, b: Block) => a.y - b.y || a.x - b.x;
  const feeds = new Map<string, Block[]>();
  for (const l of plan.links) {
    for (const [s, p] of [[l.from, l.to], [l.to, l.from]]) {
      const sb = by.get(s), pb = by.get(p);
      if (!sb || !pb || !isAttachable(sb) || pb.type !== "prompt") continue;
      const list = feeds.get(sb.id) ?? [];
      if (!list.includes(pb)) list.push(pb);
      feeds.set(sb.id, list);
    }
  }
  for (const list of feeds.values()) list.sort(pos);
  const kids = new Map<string, Block[]>();
  for (const [id, ps] of feeds) { const list = kids.get(ps[0].id) ?? []; list.push(by.get(id)!); kids.set(ps[0].id, list); }
  for (const list of kids.values()) list.sort(at);
  const frameOf = (b: Block) => (known.has(b.frame) ? b.frame : "");
  const brief = plan.blocks.find((b) => b.type === "start" && !frameOf(b));
  const group = (fid: string) => ({
    steps: plan.blocks.filter((b) => frameOf(b) === fid && isStep(b) && b !== brief).sort(pos),
    loose: plan.blocks.filter((b) => frameOf(b) === fid && !isStep(b) && !feeds.has(b.id)).sort(at),
  });
  const first = (f: Frame) => Math.min(...plan.blocks.filter((b) => b.frame === f.id && isStep(b)).map((b) => idx.get(b.id)!), 1e7);
  const frames = [...plan.frames].sort((a, b) => first(a) - first(b) || a.y - b.y || a.x - b.x).map((f) => ({ f, ...group(f.id) }));
  return { brief, frames, none: group(""), kids, feeds };
}

export type Row =
  | { kind: "block"; b: Block; depth: number; role: "brief" | "step" | "kid" | "loose"; /** The other Prompts a Spec or Reference is linked to ("+N more"). */ also: Block[] }
  | { kind: "phase"; f: Frame; total: number; done: number }
  | { kind: "none" };
/** The rows in display order: the Brief, then each phase (earliest step first) with its steps (a Spec or Reference one level under the first Prompt it feeds) and loose blocks, then "No phase". */
export function outlineRows(plan: Plan, L: Layout = layoutOf(plan)): Row[] {
  const out: Row[] = [], also = (b: Block) => L.feeds.get(b.id)?.slice(1) ?? [];
  const block = (b: Block, depth: number, role: "brief" | "step" | "kid" | "loose"): Row => ({ kind: "block", b, depth, role, also: also(b) });
  const put = (g: { steps: Block[]; loose: Block[] }, depth: number) => {
    for (const s of g.steps) { out.push(block(s, depth, "step")); for (const k of L.kids.get(s.id) ?? []) out.push(block(k, depth + 1, "kid")); }
    for (const b of g.loose) out.push(block(b, depth, "loose"));
  };
  if (L.brief) out.push(block(L.brief, 0, "brief"));
  for (const g of L.frames) {
    const prompts = plan.blocks.filter((b) => b.frame === g.f.id && b.type === "prompt");
    out.push({ kind: "phase", f: g.f, total: prompts.length, done: prompts.filter((b) => b.status === "done").length });
    put(g, 1);
  }
  if (L.none.steps.length || L.none.loose.length) {
    if (L.frames.length) out.push({ kind: "none" });
    put(L.none, L.frames.length ? 1 : 0);
  }
  return out;
}
/** The rows that have a title field, in order (↑ and ↓ walk them). */
export const fieldIds = (rows: Row[]): string[] => rows.flatMap((r) => (r.kind === "block" ? [r.b.id] : r.kind === "phase" ? [r.f.id] : []));
/** The rows that can be chosen for a bulk delete: every block but the Brief. */
export const pickable = (rows: Row[]): string[] => rows.flatMap((r) => (r.kind === "block" && r.b.type !== "start" ? [r.b.id] : []));
/** Only the Brief (and nothing else) is left: the empty plan. */
export const isEmpty = (plan: Plan) => plan.blocks.length <= 1 && !plan.frames.length;

// ---------- where a new block goes ----------
export type Anchor = { frame: string; after: string; parent: string };
/** Where a new step goes relative to the row that had the focus last: after the step it belongs to (or the last step of its phase); a Spec lands under its Prompt. A row that is not there: the end of the unphased steps. */
export function anchorOf(plan: Plan, id: string): Anchor {
  const L = layoutOf(plan), o = plan.blocks.find((b) => b.id === id), known = (f: string) => plan.frames.some((x) => x.id === f);
  const last = (a: Block[]) => (a.length ? a[a.length - 1].id : "");
  if (!o) {
    if (known(id)) return { frame: id, after: last(L.frames.find((x) => x.f.id === id)?.steps ?? []), parent: "" };
    return { frame: "", after: last(L.none.steps) || L.brief?.id || "", parent: "" };
  }
  const fr = known(o.frame) ? o.frame : "";
  if (isStep(o)) return { frame: fr, after: o.id, parent: o.type === "prompt" ? o.id : "" };
  const parent = L.feeds.get(o.id)?.[0];
  if (parent) return { frame: known(parent.frame) ? parent.frame : "", after: parent.id, parent: parent.id };
  const steps = fr ? L.frames.find((x) => x.f.id === fr)?.steps ?? [] : L.none.steps;
  return { frame: fr, after: last(steps) || (fr ? "" : L.brief?.id ?? ""), parent: "" };
}

/** Where a block added or moved from the Outline sits on the canvas: under the other blocks of its phase (the phase opens and grows to hold it, and what overlaps it moves out), or below everything when it
 *  has no phase. Today's behaviour: a block set into a phase by `frame` alone would be drawn outside it. */
export function slot(plan: Plan, id: string, fid: string): Plan {
  const b = plan.blocks.find((x) => x.id === id), f = fid ? plan.frames.find((x) => x.id === fid) : undefined;
  if (!b) return plan;
  if (f) {
    const mates = plan.blocks.filter((o) => o.id !== id && o.frame === f.id);
    const x = snap(mates.length ? Math.min(...mates.map((o) => o.x)) : f.x + 30), y = snap(mates.length ? Math.max(...mates.map((o) => o.y + o.h)) + 30 : f.y + 50);
    const nb: Block = { ...b, frame: f.id, x, y }, nf: Frame = { ...f, collapsed: false, w: Math.max(f.w, x + b.w + 30 - f.x), h: Math.max(f.h, y + b.h + 30 - f.y) };
    const frames = plan.frames.map((q) => (q === f ? nf : q)), blocks = plan.blocks.map((q) => (q === b ? nb : q));
    return { ...plan, frames, blocks: pushOut(blocks, indexOf({ ...plan, frames, blocks }), nf) };
  }
  const rest = [...plan.blocks.filter((o) => o.id !== id).map((o) => o.y + o.h), ...plan.frames.map((q) => q.y + frameHeight(q))];
  return { ...plan, blocks: plan.blocks.map((q) => (q === b ? { ...b, frame: "", x: 30, y: snap(rest.length ? Math.max(...rest) + 40 : 40) } : q)) };
}
const link = (from: string, to: string): Link => ({ id: newId("l"), from, to, kind: "order", fs: "r", ts: "l" });
export type AddKind = "prompt" | "spec" | "note";
/** A new block at an anchor. A Prompt added `after` a block is spliced into the run order right behind it: the links that left that block now leave the new one (not the ones to a Spec, Reference or Note,
 *  which stay attached to it) and one link joins them. A Spec is linked into its `parent` Prompt. */
export function addAt(plan: Plan, type: AddKind, a: Anchor): { plan: Plan; id: string } {
  const [t0, w, h] = NEW[type], b: Block = { id: newId("b"), type, title: type === "note" ? "New note" : t0, x: 0, y: 0, w, h, frame: "", ...(type === "prompt" ? { agent: "claude", status: "todo" } : {}) };
  let p = slot({ ...plan, blocks: [...plan.blocks, b] }, b.id, a.frame);
  const by = new Map(p.blocks.map((x) => [x.id, x]));
  if (type === "prompt" && a.after && by.has(a.after)) {
    const side = (id: string) => { const o = by.get(id); return !!o && (isAttachable(o) || o.type === "note"); };
    p = { ...p, links: [...p.links.map((l) => (l.from === a.after && !side(l.to) ? { ...l, from: b.id } : l)), link(a.after, b.id)] };
  } else if (type === "spec" && a.parent && by.has(a.parent)) p = { ...p, links: [...p.links, link(b.id, a.parent)] };
  return { plan: p, id: b.id };
}
/** A new empty phase below everything on the canvas. */
export function addPhase(plan: Plan): { plan: Plan; id: string } {
  const rest = [...plan.blocks.map((o) => o.y + o.h), ...plan.frames.map((q) => q.y + frameHeight(q))];
  const f: Frame = { id: newId("f"), title: NEW_FRAME.title, x: 30, y: snap(rest.length ? Math.max(...rest) + 60 : 40), w: NEW_FRAME.w, h: NEW_FRAME.h };
  return { plan: { ...plan, frames: [...plan.frames, f] }, id: f.id };
}

// ---------- indent and outdent ----------
export type Moved = { plan: Plan; said: string } | { why: string };
/** Tab and Shift+Tab: into the last phase of the list (the phase above every unphased row), or out of its phase. `why` is the refusal in today's words; "" means nothing to say. */
export function indentRow(plan: Plan, id: string, out: boolean): Moved {
  const b = plan.blocks.find((x) => x.id === id);
  if (!b || b.type === "start") return { why: "" };
  const L = layoutOf(plan);
  if (L.feeds.get(b.id)?.length) return { why: "Specs and References sit under the prompt they feed." };
  const inFrame = plan.frames.some((f) => f.id === b.frame);
  if (out) return inFrame ? { plan: slot(plan, id, ""), said: `${b.title} taken out of its phase` } : { why: "" };
  if (inFrame) return { why: "Already in a phase. Shift+Tab takes it out." };
  const target = L.frames[L.frames.length - 1]?.f;
  return target ? { plan: slot(plan, id, target.id), said: `${b.title} moved into ${target.title}` } : { why: "Add a phase first (the Phase button)." };
}

// ---------- changing and clearing ----------
/** A finished title: only `title` changes, and only when it is not empty and differs (an empty title is never stored). */
export function retitle(plan: Plan, kind: "block" | "frame", id: string, title: string): Plan {
  const t = title.trim(), o = kind === "block" ? plan.blocks.find((b) => b.id === id) : plan.frames.find((f) => f.id === id);
  if (!o || !t || o.title === t) return plan;
  return kind === "block" ? { ...plan, blocks: plan.blocks.map((b) => (b === o ? { ...b, title: t } : b)) } : { ...plan, frames: plan.frames.map((f) => (f === o ? { ...f, title: t } : f)) };
}
/** Clear plan: every block but the Brief, every phase and every link go. The counts are for the question and the toast. */
export function clearPlan(plan: Plan): { plan: Plan; blocks: number; frames: number; ids: string[] } {
  const keep = plan.blocks.filter((b) => b.type === "start"), ids = plan.blocks.filter((b) => b.type !== "start").map((b) => b.id);
  return { plan: { blocks: keep.map((b) => (b.frame ? { ...b, frame: "" } : b)), frames: [], links: [] }, blocks: ids.length, frames: plan.frames.length, ids };
}

// ---------- choosing rows ----------
export type Choice = { picked: string[]; anchor: string; cursor: string };
const range = (order: string[], a: string, b: string) => { const [i, j] = [order.indexOf(a), order.indexOf(b)].sort((x, y) => x - y); return order.slice(i, j + 1); };
/** Cmd/Ctrl+click toggles a row; Shift+click picks the range from the anchor (when there is one). */
export function pick(order: string[], c: Choice, id: string, how: "one" | "range"): Choice {
  if (how === "range" && c.anchor && order.includes(c.anchor) && order.includes(id)) return { picked: [...new Set([...c.picked, ...range(order, c.anchor, id)])], anchor: c.anchor, cursor: id };
  return { picked: c.picked.includes(id) ? c.picked.filter((x) => x !== id) : [...c.picked, id], anchor: id, cursor: id };
}
/** ↑ and ↓ with rows chosen move the choice (Shift extends it from the anchor). */
export function movePick(order: string[], c: Choice, down: boolean, extend: boolean): Choice {
  if (!order.length) return c;
  const at = order.indexOf(c.cursor), from = at < 0 ? order.indexOf(c.picked[c.picked.length - 1]) : at, n = Math.max(0, Math.min(order.length - 1, from + (down ? 1 : -1)));
  if (extend && c.anchor && order.includes(c.anchor)) return { picked: range(order, c.anchor, n >= 0 ? order[n] : c.anchor), anchor: c.anchor, cursor: order[n] };
  return { picked: [order[n]], anchor: order[n], cursor: order[n] };
}
/** The field that gets the focus when a row goes: the one before it, else the one after. */
export function afterRemove(fields: string[], id: string): string {
  const i = fields.indexOf(id);
  return fields[i > 0 ? i - 1 : i + 1] ?? "";
}
