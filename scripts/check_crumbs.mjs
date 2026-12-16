// Checks for the breadcrumb (frontend/js/crumbtrail.js: the parts of every kind of page and where they go) and for the rule that every command
// that leaves the page tells the palette where it goes, so an unsaved edit is asked about first (frontend/js/leave.js). Plain asserts, no server
// and no browser; needs Node (any recent version):
//
//     node scripts/check_crumbs.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const { trailOf, collectionTail, documentTail, projectTail, short } = await import("../frontend/js/crumbtrail.js");
const step = (m) => console.log("ok  ", m);
const page = (label, route) => ({ label, href: "#/" + route });
const show = (t) => [t.group, ...t.parts.map((p) => (p.href ? `${p.label} > ${p.href}` : p.label))];

// the page you are on is the last part and never a link; everything before it is one
const c = { id: "col-1", name: "Guides" }, p = { id: "ls-1", name: "Website" };
const cases = [
  ["a main page", "Workspace", page("Prompt Studio", "studio"), [], ["Workspace", "Prompt Studio"]],
  ["a Studio prompt", "Workspace", page("Prompt Studio", "studio"), [{ label: "mytest" }], ["Workspace", "Prompt Studio > #/studio", "mytest"]],
  ["a Library prompt", "Workspace", page("Prompt Library", "prompts"), [{ label: "mytest" }], ["Workspace", "Prompt Library > #/prompts", "mytest"]],
  ["a collection", "Knowledge", page("Collections", "collections"), collectionTail(c), ["Knowledge", "Collections > #/collections", "Guides"]],
  ["a document", "Knowledge", page("Collections", "collections"), documentTail(c, "a.pdf"), ["Knowledge", "Collections > #/collections", "Guides > #/collections/col-1/documents", "a.pdf"]],
  ["a Linkshell canvas", "Workspace", page("Linkshell", "linkshell"), projectTail(p, "canvas"), ["Workspace", "Linkshell > #/linkshell", "Website"]],
  ["Follow", "Workspace", page("Linkshell", "linkshell"), projectTail(p, "follow"), ["Workspace", "Linkshell > #/linkshell", "Website > #/linkshell/ls-1", "Follow"]],
  ["Outline", "Workspace", page("Linkshell", "linkshell"), projectTail(p, "outline"), ["Workspace", "Linkshell > #/linkshell", "Website > #/linkshell/ls-1", "Outline"]],
  ["a Gallery chart", "Knowledge", page("Gallery", "gallery"), [{ label: "Pulse" }], ["Knowledge", "Gallery > #/gallery", "Pulse"]],
  ["a Settings section", "Account", page("Settings", "settings"), [{ label: "Keyboard" }], ["Account", "Settings > #/settings", "Keyboard"]],
];
for (const [name, group, pg, tail, want] of cases) assert.deepEqual(show(trailOf(group, pg, tail)), want, name);
step("every kind of page: the right parts, each with its address, and the last one is not a link");

assert.deepEqual(show(trailOf("Workspace", page("Prompt Studio", "studio"), [{ label: "" }])), ["Workspace", "Prompt Studio"]);
assert.equal(documentTail({ id: "a/b?c", name: "x" }, "y")[0].href, "#/collections/a%2Fb%3Fc/documents");
assert.equal(short("x".repeat(60)), "x".repeat(48) + "…"); assert.equal(short("abc"), "abc");
step("an item without a name adds nothing, ids are escaped, long names are cut");

// a palette command that changes the address must carry `to`
const root = new URL("../frontend/js/", import.meta.url);
const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith(".js"));
let seen = 0;
for (const f of files) {
  const src = readFileSync(new URL(f.replaceAll("\\", "/"), root), "utf8");
  for (const m of src.matchAll(/label: [^\n]*?keywords: [^\n]*(?:\n(?! *\{ label:|\]\)).*){0,3}/g)) {
    if (!/location\.hash = /.test(m[0].split("]);")[0])) continue;
    seen++; assert.match(m[0], /\bto: /, `${f}: this palette command leaves the page without \`to\`:\n${m[0].slice(0, 200)}`);
  }
}
assert.ok(seen >= 5, "the scan found no commands: has their shape changed?");
step(`every palette command that leaves the page says where it goes (${seen} with their own run)`);
