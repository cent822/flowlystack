// Node-only checks of what the Linkshell block panel does to a plan (src/pages/linkshell/canvas/panel-edit.ts): fields, the Context switches, the files, notes and web links of a Reference,
// the old single `asset` and `url`, a rename that every block follows, the link rules and the property rules of Project settings. Plain asserts, no server, no browser:
//   node tests/linkshell-panel-pure.mjs     (Node 22.18 or later runs the .ts files as they are)
import assert from "node:assert/strict";
import { KNOWN_KEYS, MAX_NOTE, addFiles, assetName, cleanProps, countLine, filesOf, propertyId, readUrls, refuseProps, removeFile, renameFile, renamedTo, setContext, setDerived, setFields, setFileNote, setUrls, stemOf, toVersion, urlsOf, wordCount } from "../src/pages/linkshell/canvas/panel-edit.ts";

const step = (m) => console.log("ok  ", m);
const blk = (id, type, more = {}) => ({ id, type, title: id, x: 0, y: 0, w: 190, h: 88, frame: "", ...more });
const plan = (...blocks) => ({ blocks, frames: [], links: [] });
const at = (p, id) => p.blocks.find((b) => b.id === id);

// fields: the same value gives the same plan back; a change copies only that block
const p0 = plan(blk("p", "prompt", { status: "todo", agent: "claude", extra: { keep: 1 } }), blk("q", "prompt"));
assert.equal(setFields(p0, "p", { status: "todo" }), p0);
assert.equal(setFields(p0, "nope", { status: "done" }), p0);
const p1 = setFields(p0, "p", { status: "done", agent: "codex" });
assert.deepEqual([at(p1, "p").status, at(p1, "p").agent, at(p1, "p").extra], ["done", "codex", { keep: 1 }]);
assert.equal(at(p1, "q"), at(p0, "q"));
assert.equal(at(p0, "p").status, "todo", "the old plan is never changed");
assert.deepEqual(at(setDerived(p0, "p", { store: "studio", id: "s1" }), "p").derived_from, { store: "studio", id: "s1" });
step("fields: same value, same plan; the other blocks and fields stay as they are");

// context switches: on by default, the ones switched off are kept
let c = setContext(p0, "p", "s", false);
assert.deepEqual(at(c, "p").context_off, ["s"]);
assert.equal(setContext(c, "p", "s", false), c);
assert.equal(setContext(p0, "p", "s", true), p0);
c = setContext(setContext(c, "p", "t", false), "p", "s", true);
assert.deepEqual(at(c, "p").context_off, ["t"]);
step("Context: off is kept, on is the default, nothing changes twice");

// files: the older single asset folds into the list; notes follow their file
const r0 = plan(blk("r", "reference", { asset: "a-00000001-old.png", url: "https://old.example" }), blk("r2", "reference", { assets: ["a-00000001-old.png", "a-00000002-b.pdf"], file_notes: { "a-00000001-old.png": "look", "a-00000002-b.pdf": "spec" } }));
assert.deepEqual(filesOf(at(r0, "r")), ["a-00000001-old.png"]);
assert.deepEqual(urlsOf(at(r0, "r")), ["https://old.example"]);
let r = addFiles(r0, "r", ["a-00000003-c.png", "a-00000001-old.png"]);
assert.deepEqual([at(r, "r").assets, "asset" in at(r, "r")], [["a-00000001-old.png", "a-00000003-c.png"], false]);
assert.equal(addFiles(r0, "r", []), r0);
r = removeFile(r0, "r2", "a-00000001-old.png");
assert.deepEqual([at(r, "r2").assets, at(r, "r2").file_notes], [["a-00000002-b.pdf"], { "a-00000002-b.pdf": "spec" }]);
r = removeFile(removeFile(r, "r2", "a-00000002-b.pdf"), "r2", "a-00000002-b.pdf");
assert.deepEqual(["assets" in at(r, "r2"), "file_notes" in at(r, "r2")], [false, false]);
assert.equal(removeFile(r0, "r2", "a-nope"), r0);
step("files: added once, the old asset folded in, removing one drops its note and an empty list");

// a rename: every block that lists the file follows, notes move with it, a block without it stays
r = renameFile(r0, "a-00000001-old.png", "a-00000001-new.png");
assert.deepEqual([at(r, "r").assets, at(r, "r2").assets, at(r, "r2").file_notes], [["a-00000001-new.png"], ["a-00000001-new.png", "a-00000002-b.pdf"], { "a-00000001-new.png": "look", "a-00000002-b.pdf": "spec" }]);
assert.equal(renameFile(r0, "a-00000001-old.png", "a-00000001-old.png"), r0);
assert.equal(renameFile(r0, "a-gone", "a-new"), r0);
assert.deepEqual([assetName("a-0000abcd-my file.png"), assetName("plain.txt")], ["my file.png", "plain.txt"]);
assert.deepEqual([renamedTo("a-00000001-old.png", "shot"), renamedTo("a-00000001-old.png", "shot.jpg"), renamedTo("a-00000001-noext", "x")], ["shot.png", "shot.jpg", "x"]);
assert.deepEqual([stemOf("a-00000001-old.tar.gz"), stemOf("a-00000001-readme")], [{ stem: "old.tar", ext: ".gz" }, { stem: "readme", ext: "" }]);
step("rename: every block follows, notes move, the extension is kept");

// file notes: trimmed, 20,000 characters, empty removes
let n = setFileNote(r0, "r", "a-00000001-old.png", "  hello  ");
assert.deepEqual(at(n, "r").file_notes, { "a-00000001-old.png": "hello" });
assert.equal(setFileNote(n, "r", "a-00000001-old.png", "hello"), n);
assert.equal(at(setFileNote(n, "r", "a-00000001-old.png", "x".repeat(MAX_NOTE + 50)), "r").file_notes["a-00000001-old.png"].length, MAX_NOTE);
assert.equal("file_notes" in at(setFileNote(n, "r", "a-00000001-old.png", "   "), "r"), false);
step("file notes: trimmed, capped, an empty one removes it");

// web links: http or https only, blanks and repeats drop out, a bad row is refused or (after a removal) left out
assert.deepEqual(readUrls([" https://a.com ", "", "https://a.com", "HTTP://b.com"]), { urls: ["https://a.com", "HTTP://b.com"], bad: false });
assert.deepEqual(readUrls(["https://a.com", "ftp://x", "nope"]), { urls: ["https://a.com", "ftp://x", "nope"], bad: true });
assert.deepEqual(readUrls(["https://a.com", "ftp://x"], true), { urls: ["https://a.com"], bad: true });
let u = setUrls(r0, "r", ["https://a.com", "https://b.com"]);
assert.deepEqual([at(u, "r").urls, "url" in at(u, "r")], [["https://a.com", "https://b.com"], false]);
assert.equal(setUrls(u, "r", ["https://a.com", "https://b.com"]), u);
assert.equal("urls" in at(setUrls(u, "r", []), "r"), false);
step("web links: http or https, no blanks or repeats, the old url folds into the list");

// counting and versions
assert.deepEqual([wordCount(""), wordCount("  a  b\nc "), countLine("one two", false), countLine("one two", true)], [0, 3, "2 words · 7 chars", "2 words · 7 chars · unsaved"]);
assert.deepEqual(toVersion({ id: "abcdef0123", short: "abcdef0", message: "m", ts: 5, current: true }), { hash: "abcdef0123", short: "abcdef0", message: "m", ts: 5 });
step("the count line and the version adapter");

// properties: today's rules
assert.deepEqual([propertyId(" Use When "), propertyId("a-b c")], ["use_when", "a_b_c"]);
assert.equal(refuseProps([{ key: "", value: "" }, { key: " purpose ", value: "x" }]), "");
assert.equal(refuseProps([{ key: "", value: "x" }]), "Give each property a name.");
assert.equal(refuseProps([{ key: "Title", value: "x" }]), "“Title” is already in every export: title, tags and status are added for you.");
assert.equal(refuseProps([{ key: "Tags", value: "" }]).startsWith("“Tags”"), true);
assert.equal(refuseProps([{ key: "Owner", value: "a" }, { key: "owner", value: "b" }]), "“owner” appears twice.");
assert.equal(refuseProps([{ key: "when to use", value: "a" }, { key: "when_to_use", value: "b" }]), "“when_to_use” appears twice.");
assert.deepEqual(cleanProps([{ key: " a ", value: " v " }, { key: " ", value: "gone" }]), [{ key: "a", value: " v " }]);
assert.deepEqual(KNOWN_KEYS, ["purpose", "stack", "audience", "repo", "owner", "target"]);
step("properties: the reserved names, repeats, an empty row dropped, Linkshell's own name rule");
console.log("all ok");
