// The slides of both modes: their words are today's (../frontend/js/gallery/slides.js and slides_docs.js). A card with a `chart` draws it; a card without one says it is
// not rebuilt yet (no card does any more). `min`: the card needs a crowd; below it the card says so, with the number of prompts it names (50) or,
// in Documents mode, the snapshot's own `min_card` (`true`). `control`: a small control in the card's title.
import type { ComponentType } from "react";
import type { Source } from "./data";
import { DOC_SLIDE_TITLES as D, SLIDE_TITLES as T } from "./names";
import { Calendar } from "./pulse/calendar";
import { Ridge } from "./pulse/ridge";
import { Stream } from "./pulse/stream";
import { Matrix } from "./craft/matrix";
import { Style } from "./craft/style";
import { Repeats } from "./repeats/repeats";
import { Dendro } from "./structure/dendro";
import { MapColours, MapControls, PromptMap } from "./structure/map";
import { Added } from "./shape/added";
import { Lengths } from "./shape/lengths";
import { UseFlow } from "./use/sankey";
import { Nearest } from "./use/nearest";
import { Unused } from "./use/unused";
import { Pack } from "./structure/pack";
import { Sankey } from "./lifecycle/sankey";
import { Where } from "./lifecycle/treemap";
import { Versions } from "./lifecycle/versions";
import { Arcs } from "./vocabulary/arcs";
import { Cloud } from "./vocabulary/cloud";
import { Network } from "./vocabulary/network";

export type Card = { key: string; title: string; caption: string; span: 12 | 7 | 6 | 5; min?: number | true; chart?: ComponentType; control?: ComponentType };
export type Slide = { id: string; title: string; how: string; cards: Card[] };

export const SLIDES: Slide[] = [
  { id: "pulse", title: T.pulse, how: "When and how you work. Drag across the calendar or the streamgraph to pick a time range.", cards: [
    { key: "cal", title: "Days you prompted", caption: "Each square is a day; the more it stands out, the more prompts.", span: 12, chart: Calendar },
    { key: "stream", title: "Topics over time", caption: "Each colour is a group of similar prompts; thicker means more of them that month. Click a colour to focus.", span: 7, chart: Stream },
    { key: "ridge", title: "Time of day, per agent", caption: "Higher means more prompts at that hour. Click a ridge to filter by agent.", span: 5, chart: Ridge }] },
  { id: "vocabulary", title: T.vocabulary, how: "What you write about. Click a word to see only the prompts that use it.", cards: [
    { key: "cloud", title: "Your words", caption: "Bigger words are in more prompts. Greetings and filler are left out; Settings > Knowledge lets you add your own words to ignore.", span: 6, chart: Cloud },
    { key: "net", title: "Words that go together", caption: "Words joined by a line often appear in the same prompt. Click a word to filter by it.", span: 6, min: 50, chart: Network },
    { key: "arcs", title: "Phrases you repeat", caption: "An arc joins two words you keep writing next to each other; thicker means more often. Click an arc.", span: 12, min: 50, chart: Arcs }] },
  { id: "structure", title: T.structure, how: "How your prompts group by meaning. Drag a box on the map to select; click a bubble to focus a group.", cards: [
    { key: "map", title: "Map of your prompts", caption: "Each dot is a prompt. Dots close together say similar things; rings show where they crowd.", span: 7, min: 50, chart: PromptMap, control: MapColours },
    { key: "pack", title: "Topics and their words", caption: "Each large bubble is a group of similar prompts; the small bubbles inside are its words.", span: 5, min: 50, chart: Pack },
    { key: "dendro", title: "Which topics are close", caption: "Groups that join early are the most alike.", span: 12, min: 50, chart: Dendro }] },
  { id: "repeats", title: T.repeats, how: "What you rewrite. Prompts that say nearly the same thing are good candidates for one template.", cards: [
    { key: "repeats", title: "The same idea, written again", caption: "Each arc joins two similar prompts; a long arc means you came back to it months later. Click an arc to select the group.", span: 12, min: 50, chart: Repeats }] },
  { id: "craft", title: T.craft, how: "How your prompts differ in style. Drag on an axis to select, for example long prompts with code.", cards: [
    { key: "pcp", title: "Style of each prompt", caption: "Each line is a prompt across six measurements. Brush an axis to select. The numbers on an axis are real values; the top of a count axis is the 99th percentile.", span: 7, min: 50, chart: Style },
    { key: "corr", title: "How the measurements relate", caption: "Dots show two measurements against each other; the curve on the diagonal shows how common each value is.", span: 5, min: 50, chart: Matrix }] },
  { id: "lifecycle", title: T.lifecycle, how: "Which prompts grow up. Most are never touched after capture; this shows where the ones that are go.", cards: [
    { key: "sankey", title: "From capture to Studio", caption: "Thin flows are drawn at a minimum width so they stay visible. Click a Library group to select it.", span: 12, chart: Sankey },
    { key: "tree", title: "Where prompts live", caption: "Each tile is a project or model, grouped by agent. Click an agent to filter by it.", span: 7, chart: Where },
    { key: "versions", title: "Version history (Studio)", caption: "Each dot is a saved version of one Studio prompt.", span: 5, chart: Versions }] },
];
export const SLIDES_DOCS: Slide[] = [
  { id: "shape", title: D.shape, how: "What your collection is made of. Drag across the columns to pick a time range.", cards: [
    { key: "added", title: "When you added them", caption: "One column per day (per month for a long history), coloured by topic group. This is the day a file was imported, not when it was written, so a bulk import is one tall column. Click a colour to focus.", span: 12, chart: Added },
    { key: "tree", title: "What is in it", caption: "Each tile is a file type, split by the collection a document is in; area is words (a document in two collections is counted once). Click a file type to filter by it.", span: 7, chart: Where },
    { key: "len", title: "How big", caption: "Documents by length in words, on a log scale; pale columns are all documents, bright ones match your filters. Click a column to select those documents.", span: 5, chart: Lengths }] },
  { id: "vocabulary", title: D.vocabulary, how: "What your documents are about. Click a word to see only the documents that use it.", cards: [
    { key: "cloud", title: "Your words", caption: "Bigger words are in more documents, so one very long file cannot dominate. Settings > Knowledge lets you add words to ignore.", span: 6, chart: Cloud },
    { key: "net", title: "Words that go together", caption: "Words joined by a line often appear in the same document. Click a word to filter by it.", span: 6, min: true, chart: Network },
    { key: "arcs", title: "Phrases that come back", caption: "An arc joins two words that are often written next to each other; thicker means in more documents. Click an arc.", span: 12, min: true, chart: Arcs }] },
  { id: "structure", title: D.structure, how: "How your documents group by meaning. Drag a box on the map to select; click a bubble to focus a group.", cards: [
    { key: "map", title: "Map of your documents", caption: "Each dot is a document. Dots close together say similar things; rings show where they crowd. Switch to Passages to see what is inside the documents: one dot for each passage, from the stored embeddings.", span: 7, min: true, chart: PromptMap, control: MapControls },
    { key: "pack", title: "Topics and their words", caption: "Each large bubble is a group of similar documents; the small bubbles inside are its words.", span: 5, min: true, chart: Pack },
    { key: "dendro", title: "Which topics are close", caption: "Groups that join early are the most alike.", span: 12, min: true, chart: Dendro }] },
  { id: "repeats", title: D.repeats, how: "What you keep twice. Documents that say nearly the same thing are often old versions or copies.", cards: [
    { key: "repeats", title: "The same text, kept twice", caption: "Each dot is a document on the day you added it; an arc joins two similar ones. Exact copies cannot exist (the same file is stored once), so these are near-copies. Click an arc to select the group.", span: 12, min: true, chart: Repeats }] },
  { id: "craft", title: D.craft, how: "How your documents differ in make-up. Drag on an axis to select, for example long documents full of numbers.", cards: [
    { key: "pcp", title: "Make-up of each document", caption: "Each line is a document across six measurements, coloured by file type (by topic group when all are one type). Brush an axis to select. The numbers on an axis are real values; the top of each axis is the 99th percentile. Words are counted from the passages, so they are about right.", span: 7, min: true, chart: Style },
    { key: "corr", title: "How the measurements relate", caption: "Dots show two measurements against each other; the curve on the diagonal shows how common each value is.", span: 5, min: true, chart: Matrix }] },
  { id: "use", title: D.use, how: "Which documents earn their place. Counted from the conversations you saved in Collections; nothing is read from anywhere else.", cards: [
    { key: "flow", title: "From file type to cited", caption: "Each flow is documents of one file type in one collection, and whether a saved chat ever cited them. Thin flows are drawn wider so they stay visible. Click a box to select its documents.", span: 12, chart: UseFlow },
    { key: "unused", title: "Never cited, and most cited", caption: "Documents no saved chat has used, newest first, and the ones used most. A document counts when a passage of it was sent to the model and cited. Click a row to select it.", span: 7, chart: Unused },
    { key: "near", title: "Closest Library prompts", caption: "For one selected document: the prompts in your Library closest to it in meaning, from the stored embeddings. Needs an embedding model.", span: 5, chart: Nearest }] },
];
export const slidesFor = (source: Source) => (source === "documents" ? SLIDES_DOCS : SLIDES);
/** An unknown name shows the first slide, and the address is left as it is. */
export const slideAt = (source: Source, id: string | undefined) => Math.max(0, slidesFor(source).findIndex((s) => s.id === id));
