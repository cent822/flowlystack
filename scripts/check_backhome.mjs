// Checks for "Back to main page" (Cmd+Shift+B), frontend/js/backhome.js: which feature a page belongs to, and when a page is that
// feature's main page (where the key does nothing). Plain asserts, no server and no browser; needs Node (any recent version):
//
//     node scripts/check_backhome.mjs
import assert from "node:assert/strict";
const { homeOf, atHome, FEATURES } = await import("../frontend/js/backhome.js");
const step = (m) => console.log("ok  ", m);

// every sidebar feature is its own main page
for (const f of FEATURES) { assert.equal(homeOf("#/" + f), "#/" + f); assert.ok(atHome("#/" + f)); }
step("every feature's main page maps to itself and counts as the main page");

// from any depth, the key goes to the feature's main page (never one level up)
const deep = {
  "#/prompts/2026-12-01T10-00-00-abc": "#/prompts",
  "#/studio/ps-166b2928d9cc": "#/studio",
  "#/studio/new": "#/studio",
  "#/collections/co-1a2b/chat": "#/collections",
  "#/collections/co-1a2b/documents": "#/collections",
  "#/collections/co-1a2b/documents/doc-9z": "#/collections",
  "#/linkshell/ls-42": "#/linkshell",
  "#/linkshell/ls-42/follow": "#/linkshell",
  "#/linkshell/ls-42/outline": "#/linkshell",
};
for (const [hash, home] of Object.entries(deep)) { assert.equal(homeOf(hash), home, hash); assert.ok(!atHome(hash), hash); }
step("a prompt, a collection, a document, a Linkshell canvas, Follow and Outline all go to their feature's main page");

// a main page with filters, search or a chosen agent is still the main page: the key does nothing there
for (const h of ["#/studio?q=video&status=draft&page=2", "#/prompts?tag=deploy", "#/linkshell?q=plan", "#/dashboard?source=codex", "#/gallery?source=documents", "#/studio/"])
  { assert.ok(homeOf(h)); assert.ok(atHome(h), h); }
step("a main page with filters in its address is still the main page");

// pages of no feature: nothing to go to (Settings handles the key itself, from the page you came from)
for (const h of ["", "#", "#/", "#/settings/keyboard", "#/whatsnew", "#/studiox/ps-1", "#/promptsfoo"]) assert.equal(homeOf(h), null, h);
assert.equal(homeOf("#/settings/general"), null);
step("Settings, What's new and unknown addresses belong to no feature");
