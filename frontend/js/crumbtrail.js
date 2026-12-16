// The breadcrumb in the top bar, as data: which parts each kind of page has and where each part goes. Pure functions, no DOM, so
// scripts/check_crumbs.mjs can test them. crumbs.js draws the result. The last part is the page you are on and never has an address.
const enc = encodeURIComponent;

/** `group` is the sidebar heading, `page` = {label, href} the feature, `tail` = [{label, href?}] what a page adds under it. */
export function trailOf(group, page, tail = []) {
  const parts = [{ ...page, feature: true }, ...tail.filter((t) => t.label)];
  return { group, parts: parts.map((p, i) => (i < parts.length - 1 ? p : { ...p, href: undefined })) };
}

/** A collection, its Chat or Documents tab: the collection's name. */
export const collectionTail = (c) => [{ label: c.name }];
/** A document: the collection (its Documents tab), then the file. */
export const documentTail = (c, name) => [{ label: c.name, href: `#/collections/${enc(c.id)}/documents` }, { label: name }];
/** A Linkshell project: its canvas; Follow and Outline come after it. */
export const projectTail = (p, view) => (view === "follow" || view === "outline"
  ? [{ label: p.name, href: `#/linkshell/${enc(p.id)}` }, { label: view === "follow" ? "Follow" : "Outline" }]
  : [{ label: p.name }]);

/** Long names are cut in the bar (the full one is the tooltip); the bar itself also shortens what does not fit. */
export const short = (t, max = 48) => (t.length > max ? t.slice(0, max) + "…" : t);
