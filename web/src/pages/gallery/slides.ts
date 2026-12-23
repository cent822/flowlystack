// The six slides: their words are today's (../frontend/js/gallery/slides.js). A card with a `chart` draws it; a card without one says it is
// not rebuilt yet (every card has one since step 4). `min`: fewest prompts the chart needs; below it the card says so. `control`: a small control in the card's title.
import type { ComponentType } from "react";
import { SLIDE_TITLES as T } from "./names";
import { Calendar } from "./pulse/calendar";
import { Ridge } from "./pulse/ridge";
import { Stream } from "./pulse/stream";
import { Matrix } from "./craft/matrix";
import { Style } from "./craft/style";
import { Repeats } from "./repeats/repeats";
import { Dendro } from "./structure/dendro";
import { MapColours, PromptMap } from "./structure/map";
import { Pack } from "./structure/pack";
import { Sankey } from "./lifecycle/sankey";
import { Where } from "./lifecycle/treemap";
import { Versions } from "./lifecycle/versions";
import { Arcs } from "./vocabulary/arcs";
import { Cloud } from "./vocabulary/cloud";
import { Network } from "./vocabulary/network";

export type Card = { key: string; title: string; caption: string; span: 12 | 7 | 6 | 5; min?: number; chart?: ComponentType; control?: ComponentType };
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
/** An unknown name shows the first slide, and the address is left as it is. */
export const slideAt = (id: string | undefined) => Math.max(0, SLIDES.findIndex((s) => s.id === id));
