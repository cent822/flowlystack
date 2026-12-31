// Node-only checks of the breadcrumb: the parts and addresses of every kind of page (trailOf and the tail builders of src/lib/crumbs.ts; this is
// step 1 of scripts/check_crumbs.mjs, which belonged to the old app), and the late-name rule (src/lib/crumbs-rules.ts, used by setTail in the same file):
// a name that arrives after the user moved on is ignored. No real page can fail the second (a page that is left never runs its late update), so it is proved here.
//     node tests/crumbs-pure.mjs
// The browser checks that see each page's own trail: collection-documents (a document), linkshell-canvas (a project, Follow, Outline), settings, gallery.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { isCurrent } from "../src/lib/crumbs-rules.ts";

const step = (m) => console.log("ok  ", m);

// crumbs.ts also holds the React hooks and imports ./route and ./crumbs-rules without an extension, which node cannot load: the pure part of the file (from `export type Crumb` to `const NONE`) is cut out of the real source, so this checks the code that runs.
const source = readFileSync(new URL("../src/lib/crumbs.ts", import.meta.url), "utf8"), from = source.indexOf("export type Crumb"), to = source.indexOf("const NONE");
assert.ok(from >= 0 && to > from, "crumbs.ts changed shape: the pure part is no longer between `export type Crumb` and `const NONE`");
const { collectionTail, documentTail, projectTail, short, trailOf } = await import("data:text/javascript," + encodeURIComponent(stripTypeScriptTypes(source.slice(from, to))));

// the page you are on is the last part and never a link; everything before it is one
const page = (label, route) => ({ label, href: "#/" + route });
const show = (parts) => parts.map((p) => (p.href ? `${p.label} > ${p.href}` : p.label));
const c = { id: "col-1", name: "Guides" }, pr = { id: "ls-1", name: "Website" };
const cases = [
  ["a main page", page("Prompt Studio", "studio"), [], ["Prompt Studio"]],
  ["a Studio prompt", page("Prompt Studio", "studio"), [{ label: "mytest" }], ["Prompt Studio > #/studio", "mytest"]],
  ["a Library prompt", page("Prompt Library", "prompts"), [{ label: "mytest" }], ["Prompt Library > #/prompts", "mytest"]],
  ["a collection", page("Collections", "collections"), collectionTail(c), ["Collections > #/collections", "Guides"]],
  ["a document", page("Collections", "collections"), documentTail(c, "a.pdf"), ["Collections > #/collections", "Guides > #/collections/col-1/documents", "a.pdf"]],
  ["a Linkshell canvas", page("Linkshell", "linkshell"), projectTail(pr, "canvas"), ["Linkshell > #/linkshell", "Website"]],
  ["Follow", page("Linkshell", "linkshell"), projectTail(pr, "follow"), ["Linkshell > #/linkshell", "Website > #/linkshell/ls-1", "Follow"]],
  ["Outline", page("Linkshell", "linkshell"), projectTail(pr, "outline"), ["Linkshell > #/linkshell", "Website > #/linkshell/ls-1", "Outline"]],
  ["a Gallery chart", page("Gallery", "gallery"), [{ label: "Pulse" }], ["Gallery > #/gallery", "Pulse"]],
  ["a Settings section", page("Settings", "settings"), [{ label: "Keyboard" }], ["Settings > #/settings", "Keyboard"]],
];
for (const [name, pg, tail, want] of cases) assert.deepEqual(show(trailOf(pg, tail)), want, name);
step("every kind of page: the right parts, each with its address, and the last one is not a link");
assert.deepEqual(show(trailOf(page("Prompt Studio", "studio"), [{ label: "" }])), ["Prompt Studio"]);
assert.equal(documentTail({ id: "a/b?c", name: "x" }, "y")[0].href, "#/collections/a%2Fb%3Fc/documents");
assert.equal(short("x".repeat(60)), "x".repeat(48) + "…"); assert.equal(short("abc"), "abc");
step("an item without a name adds nothing, ids are escaped, long names are cut");

assert.equal(isCurrent("#/studio/ps-1", "#/studio/ps-1"), true);
assert.equal(isCurrent("#/studio/ps-1", "#/studio/ps-1?page=2&q=a+b"), true);
step("the page you are on gets its name, with or without a query");
assert.equal(isCurrent("#/studio/ps-1", "#/trash"), false);
assert.equal(isCurrent("#/studio/ps-1", "#/studio/ps-2"), false);
assert.equal(isCurrent("#/studio/ps-1", "#/studio/ps-1/more"), false);
assert.equal(isCurrent("#/studio/ps-1", ""), false);
step("a late name does not name another page, another item of the same page or a deeper address");
assert.equal(isCurrent("#/studio/a%2Fb", "#/studio/a%2Fb?x=1"), true);
assert.equal(isCurrent("#/studio/a%2Fb", "#/studio/a/b"), false);
assert.equal(isCurrent("#/studio/100%", "#/studio/100%"), true);
step("encoded and broken ids compare as typed");
console.log("all ok");
