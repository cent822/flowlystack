// The measurements the Craft slide draws (plain counts of what a prompt contains, no judgement about tone) and a scale for each (../frontend/js/gallery/charts/features.js).
// A scale ends at the 99th percentile of ALL prompts, not the filtered ones, so a few huge prompts do not squash everyone else and the axes stay put while you filter;
// anything above it is drawn at the top. Lengths use a log scale and counts a square-root scale, because most prompts are short.
import { ascending, quantileSorted } from "d3";
import { agentColour, groupColour } from "../chart-parts";
import { type DocRow, type Row, type Snapshot, isDocs } from "../data";

type AnyRow = Row | DocRow;
export type Feature = { k: string; name: string; v: (r: AnyRow) => number; tr: (v: number) => number; inv: (t: number) => number; cap?: number; /** printed after the numbers on the axis: "%" */ unit?: string };
/** The prompts' measurements. */
export const FEATURES: Feature[] = [
  { k: "ch", name: "Characters", v: (r) => (r as Row).ch, tr: (v) => Math.log10(v + 1), inv: (t) => 10 ** t - 1 },
  { k: "ln", name: "Lines", v: (r) => (r as Row).ln, tr: (v) => Math.log10(Math.max(1, v)), inv: (t) => 10 ** t },
  { k: "q", name: "Questions", v: (r) => (r as Row).q, tr: Math.sqrt, inv: (t) => t * t },
  { k: "v", name: "Variables", v: (r) => (r as Row).v, tr: Math.sqrt, inv: (t) => t * t },
  { k: "cd", name: "Code blocks", v: (r) => (r as Row).cd, tr: Math.sqrt, inv: (t) => t * t },
  { k: "h", name: "Hour of day", v: (r) => (r as Row).h, tr: (v) => v, inv: (t) => t, cap: 24 },
];

/** Documents: the snapshot lists its own measurements (`features`: key, name, `tr` = log | sqrt | lin, optional unit and cap); JSON cannot carry functions, so the three scales are named here. */
const SCALES = { log: { tr: (v: number) => Math.log10(v + 1), inv: (t: number) => 10 ** t - 1 }, sqrt: { tr: Math.sqrt, inv: (t: number) => t * t }, lin: { tr: (v: number) => v, inv: (t: number) => t } };
/** The measurements of the snapshot on screen: its own list in Documents mode, the prompts' list otherwise. */
export const featuresOf = (snap: Snapshot): Feature[] => (isDocs(snap) ? snap.features.map((f) => ({ ...f, ...SCALES[f.tr], v: (r: AnyRow) => (r as unknown as Record<string, number>)[f.k] })) : FEATURES);
/** The four measurements of the scatter matrix. */
export const matrixKeys = (snap: Snapshot) => (isDocs(snap) ? snap.corr : ["ch", "ln", "q", "h"]);

/** "1.2k", "34", "6h", "12%": a raw value as a person reads it (a unit goes after the number, with one decimal under 10). */
export const raw = (f: Feature, v: number) => (f.k === "h" ? Math.round(v) + "h" : f.unit ? (v < 10 ? Math.round(v * 10) / 10 : Math.round(v)) + f.unit : v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k" : String(Math.round(v)));

export type Scale = { f: Feature; cap: number; /** Where a prompt or document sits on its axis, 0 (bottom) to 1 (top). */ at: (r: AnyRow) => number; ticks: { t: number; label: string }[] };
/** For each measurement: its scale, made once for a snapshot. The top of an axis is the 99th percentile of ALL rows. */
export function scalesFor(snap: Snapshot): Record<string, Scale> {
  const rows: AnyRow[] = snap.rows;
  return Object.fromEntries(featuresOf(snap).map((f) => {
    let cap = f.cap;
    if (cap == null) {
      const t = rows.map((r) => f.tr(f.v(r))).sort(ascending);
      cap = quantileSorted(t, 0.99) || t.at(-1) || 1;
      if (cap <= 0) cap = 1;
    }
    const top = cap;
    return [f.k, { f, cap: top, at: (r: AnyRow) => Math.min(1, Math.max(0, f.tr(f.v(r)) / top)), ticks: [0, 0.5, 1].map((p) => ({ t: p, label: (p === 1 && f.cap == null ? "≥ " : "") + raw(f, f.inv(p * top)) })) }];
  }));
}

/** How Craft colours a line or a dot: by agent (file type) when there are two or more, else by topic group, so that one agent is not one dark colour. */
export function colouring(snap: Snapshot) {
  const byGroup = snap.agents.length <= 1 && snap.clusters.length > 0;
  return byGroup
    ? { colour: (r: AnyRow) => groupColour(r.c), legend: snap.clusters.map((c, i) => ({ c: groupColour(i), t: c.terms[0] || `group ${i + 1}` })) }
    : { colour: (r: AnyRow) => agentColour(r.a), legend: snap.agents.map((a) => ({ c: agentColour(a), t: a })) };
}
