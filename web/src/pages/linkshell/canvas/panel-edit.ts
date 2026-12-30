// What the block panel does to a plan, as plain functions (like edit.ts): each takes a plan and gives the next one, the old plan is never changed, and a change that changes nothing gives
// the same plan back (so the store records no step). No React, no DOM, no network. Checked in node on its own (tests/linkshell-panel-pure.mjs). Relative imports of code carry the .ts ending.
import type { Block, Derived, Plan, Prop } from "./types";

export const MAX_NOTE = 20000;
export const AGENTS = ["claude", "codex", "ollama"];
export const IMG = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
/** A file's name as the user knows it: the server stores it as `a-` and 8 hex digits, a dash and the name. */
export const assetName = (a: string) => a.replace(/^a-[0-9a-f]{8}-/, "");
/** A Reference keeps a list of files and of web links; older projects had one `asset` and one `url`. */
export const filesOf = (b: Block): string[] => [...new Set([...(b.asset ? [b.asset] : []), ...(b.assets || [])])];
export const urlsOf = (b: Block): string[] => [...new Set([...(b.url ? [b.url] : []), ...(b.urls || [])])];
export const wordCount = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
/** "8 words · 39 chars", with " · unsaved" while the text differs from what is saved. */
export const countLine = (t: string, unsaved: boolean) => `${wordCount(t)} words · ${t.length} chars${unsaved ? " · unsaved" : ""}`;

/** A version as the server lists it (`id`) and as the shared version menu wants it (`hash`). */
export type Revision = { id: string; short: string; message: string; ts: number; current?: boolean };
export const toVersion = (r: Revision) => ({ hash: r.id, short: r.short || r.id.slice(0, 7), message: r.message, ts: r.ts });

const change = (plan: Plan, id: string, fn: (b: Block) => Block): Plan => {
  const o = plan.blocks.find((b) => b.id === id);
  if (!o) return plan;
  const b = fn(o);
  return b === o ? plan : { ...plan, blocks: plan.blocks.map((x) => (x === o ? b : x)) };
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Set fields of one block (status, agent, …). Nothing changes when every field is already so. */
export const setFields = (plan: Plan, id: string, patch: Partial<Block>): Plan =>
  change(plan, id, (b) => ((Object.keys(patch) as (keyof Block)[]).every((k) => same(b[k], patch[k])) ? b : { ...b, ...patch }));
/** A Studio prompt the block's text came from. */
export const setDerived = (plan: Plan, id: string, derived: Derived): Plan => setFields(plan, id, { derived_from: derived });

/** The switch of a Spec or Reference that is linked to a Prompt: on by default, `context_off` keeps the ones switched off. */
export function setContext(plan: Plan, id: string, attached: string, on: boolean): Plan {
  return change(plan, id, (b) => {
    const off = new Set(b.context_off || []), was = off.has(attached);
    if (on) off.delete(attached); else off.add(attached);
    return was === !on ? b : { ...b, context_off: [...off] };
  });
}

// ---------- files and links of a Reference ----------
/** Files added to a Reference (the single `asset` of older projects folds into the list). */
export const addFiles = (plan: Plan, id: string, names: string[]): Plan => change(plan, id, (b) => {
  if (!names.length) return b;
  const { asset: _, ...rest } = b;
  return { ...rest, assets: [...new Set([...filesOf(b), ...names])] };
});
/** A file removed from a Reference; its note goes too. */
export const removeFile = (plan: Plan, id: string, name: string): Plan => change(plan, id, (b) => {
  if (!filesOf(b).includes(name)) return b;
  const { asset: _a, assets: _s, file_notes, ...rest } = b, all = filesOf(b).filter((a) => a !== name), out: Block = { ...rest };
  if (all.length) out.assets = all;
  const notes = { ...(file_notes || {}) };
  delete notes[name];
  if (Object.keys(notes).length) out.file_notes = notes;
  return out;
});
/** A file renamed on the server: every block that lists it follows, and so does its note. */
export function renameFile(plan: Plan, from: string, to: string): Plan {
  if (from === to) return plan;
  let next = plan;
  for (const b of plan.blocks) {
    const files = filesOf(b);
    if (!files.includes(from)) continue;
    next = change(next, b.id, (o) => {
      const { asset: _, file_notes, ...rest } = o, out: Block = { ...rest, assets: files.map((f) => (f === from ? to : f)) };
      if (file_notes) { const n = { ...file_notes }; if (n[from] !== undefined) { n[to] = n[from]; delete n[from]; } out.file_notes = n; }
      return out;
    });
  }
  return next;
}
/** The note of one file: an empty one removes it. At most 20,000 characters. */
export const setFileNote = (plan: Plan, id: string, name: string, text: string): Plan => change(plan, id, (b) => {
  const note = text.trim().slice(0, MAX_NOTE), notes = { ...(b.file_notes || {}) };
  if ((notes[name] || "") === note) return b;
  if (note) notes[name] = note; else delete notes[name];
  const { file_notes: _, ...rest } = b;
  return Object.keys(notes).length ? { ...rest, file_notes: notes } : rest;
});
/** The web links of a Reference, as the user's rows give them. Blank rows and repeats drop out. */
export const setUrls = (plan: Plan, id: string, urls: string[]): Plan => change(plan, id, (b) => {
  if (same(urlsOf(b), urls)) return b;
  const { url: _, urls: __, ...rest } = b;
  return urls.length ? { ...rest, urls } : rest;
});
export const isWebLink = (v: string) => /^https?:\/\//i.test(v);
/** Every row of the link fields read together: blanks and repeats drop out; a row that is not http or https makes `bad` (and, when `dropBad`, is left out). */
export function readUrls(values: string[], dropBad = false): { urls: string[]; bad: boolean } {
  let vals = values.map((v) => v.trim()).filter(Boolean);
  const bad = vals.some((v) => !isWebLink(v));
  if (bad && dropBad) vals = vals.filter(isWebLink);
  return { urls: [...new Set(vals)], bad };
}
/** The name sent for a rename: the user's words with the old extension kept when they typed none. */
export function renamedTo(old: string, typed: string) {
  const full = assetName(old), ext = full.includes(".") ? "." + full.split(".").pop() : "";
  return /\.[A-Za-z0-9]+$/.test(typed) ? typed : typed + ext;
}
/** The part of a file's name that the Rename field shows (the extension stays out of it). */
export function stemOf(a: string) {
  const full = assetName(a), ext = full.includes(".") ? "." + full.split(".").pop()! : "";
  return { stem: ext ? full.slice(0, -ext.length) : full, ext };
}

// ---------- Project settings: properties ----------
export const RESERVED = ["title", "tags", "status"];   // the server adds these to every export
export const KNOWN_KEYS = ["purpose", "stack", "audience", "repo", "owner", "target"];   // suggestions in the name box; any name is allowed
/** A name as the server compares it (`property_id` in backend/promptstore.py, without Studio's `use_when` case). */
export const propertyId = (key: string) => key.trim().toLowerCase().replace(/[\s-]+/g, "_");
/** Why the rows cannot be saved, in today's words; "" when they can. An empty row is just dropped. */
export function refuseProps(rows: Prop[]): string {
  const seen = new Set<string>();
  for (const { key, value } of rows) {
    const name = key.trim();
    if (!name && !value) continue;
    if (!name) return "Give each property a name.";
    const id = propertyId(name);
    if (RESERVED.includes(id)) return `“${name}” is already in every export: title, tags and status are added for you.`;
    if (seen.has(id)) return `“${name}” appears twice.`;
    seen.add(id);
  }
  return "";
}
export const cleanProps = (rows: Prop[]): Prop[] => rows.map((r) => ({ key: r.key.trim(), value: r.value })).filter((r) => r.key);
