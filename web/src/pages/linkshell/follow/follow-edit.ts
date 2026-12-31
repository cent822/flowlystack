// What the Follow view works out from a plan, as plain functions (like edit.ts): which step is shown, where Mark done moves to, who a step waits for, the groups and numbers of the rail, Next up,
// and the small key that says when the server's prompt text must be asked for again. No React, no DOM, no network. A plan is never changed: a change makes the next plan, or gives the same one
// back. Ready is never stored (`statuses` in geometry.ts works it out). Checked in node on its own (tests/linkshell-follow-pure.mjs). Relative imports of code carry the .ts ending.
import { attachedOf, orderEdges, runOrder, statuses } from "../canvas/geometry.ts";
import { setFields } from "../canvas/panel-edit.ts";
import type { Block, Plan } from "../canvas/types";

export const finished = (s: string | undefined) => s === "done" || s === "skipped";
/** The step shown: a Prompt block, "done" for the plan-complete screen, or null when the plan has no Prompt blocks. */
export type Shown = Block | "done" | null;

/** The chosen step if it still exists, else the first Ready one, else the first unfinished one, else "Plan complete". `cur` is "" (none chosen yet), a block id, or "done" (the complete screen is open). */
export function pickStep(plan: Plan, cur: string): Shown {
  const steps = runOrder(plan), st = statuses(plan);
  if (!steps.length) return null;
  const allDone = steps.every((b) => finished(st.get(b.id))), ready = steps.find((b) => st.get(b.id) === "ready");
  if (cur === "done") return allDone ? "done" : ready ?? steps[0];
  const chosen = cur ? steps.find((b) => b.id === cur) : undefined;
  return chosen ?? ready ?? steps.find((b) => !finished(st.get(b.id))) ?? "done";
}
/** After a step is finished (in `plan`, where it already is): the next Ready step after it in run order, wrapping round; "done" when nothing is left; else the step itself. */
export function nextAfter(plan: Plan, from: string): string {
  const steps = runOrder(plan), st = statuses(plan), i = steps.findIndex((b) => b.id === from);
  const next = [...steps.slice(i + 1), ...steps.slice(0, Math.max(i, 0))].find((b) => st.get(b.id) === "ready");
  return next ? next.id : steps.every((b) => finished(st.get(b.id))) ? "done" : from;
}
/** The Prompts and the Brief before a step (order links, a frame counting as its blocks) that are not Done or Skipped yet. */
export function waitsFor(plan: Plan, b: Block): Block[] {
  const by = new Map(plan.blocks.map((x) => [x.id, x])), out = new Map<string, Block>();
  for (const [a, t] of orderEdges(plan)) {
    const from = by.get(a);
    if (t === b.id && from && (from.type === "prompt" || from.type === "start") && !finished(from.status)) out.set(from.id, from);
  }
  return [...out.values()];
}
export type Group = { key: string; title: string; items: Block[] };
/** The rail: the steps in run order, grouped by the frame they sit in (a step outside every frame is "No phase"; the groups are named only when some step sits in a frame). */
export function railGroups(plan: Plan): { groups: Group[]; named: boolean } {
  const frames = new Map(plan.frames.map((f) => [f.id, f])), groups: Group[] = [];
  for (const b of runOrder(plan)) {
    const f = frames.get(b.frame), key = f ? f.id : "";
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, title: f ? f.title : "", items: [] }));
    g.items.push(b);
  }
  return { groups, named: groups.some((g) => g.key) };
}
export type Progress = { total: number; done: number; skipped: number; pct: number };
export function progress(plan: Plan): Progress {
  const steps = runOrder(plan), done = steps.filter((b) => b.status === "done").length, skipped = steps.filter((b) => b.status === "skipped").length;
  return { total: steps.length, done, skipped, pct: steps.length ? Math.round((done / steps.length) * 100) : 0 };
}
/** Up to three of the next unfinished steps after this one. */
export function nextUp(plan: Plan, id: string): Block[] {
  const steps = runOrder(plan), st = statuses(plan), i = steps.findIndex((b) => b.id === id);
  return steps.slice(i + 1).filter((b) => !finished(st.get(b.id))).slice(0, 3);
}
/** The Specs and References that go with a step: the ones linked to it (either way) and not switched off. */
export const goesWith = (plan: Plan, b: Block): Block[] => attachedOf(plan, b.id).filter((s) => !(b.context_off || []).includes(s.id));
/** What the server's text for a step is made of, apart from saved text: the Context switches and each attached Spec's title and Reference's files, links and notes. When it changes, the text is asked for again. */
export function contextKey(plan: Plan, id: string): string {
  const b = plan.blocks.find((x) => x.id === id);
  if (!b) return "";
  return JSON.stringify([b.context_off ?? [], goesWith(plan, b).map((s) => [s.id, s.type, s.title, s.asset ?? "", s.assets ?? [], s.url ?? "", s.urls ?? [], s.file_notes ?? {}])]);
}

/** A step is finished or reopened: only its `status` changes. */
export const setStatus = (plan: Plan, id: string, status: "done" | "skipped" | "todo"): Plan => setFields(plan, id, { status });
/** "Mark Brief done": the Brief (the plan's start block) becomes Done; nothing changes when it already is. */
export const briefDone = (plan: Plan): Plan => plan.blocks.reduce((p, b) => (b.type === "start" && b.status !== "done" ? setFields(p, b.id, { status: "done" }) : p), plan);
/** Only the note of a Prompt changes (never a status). */
export const setNote = (plan: Plan, id: string, note: string): Plan => setFields(plan, id, { note });
