// Node-only check of the breadcrumb's late-name rule (src/lib/crumbs-rules.ts, used by setTail in src/lib/crumbs.ts): a name that arrives after the user moved on
// is ignored. No real page can fail this (a page that is left never runs its late update), so it is proved here.   node tests/crumbs-pure.mjs
import assert from "node:assert/strict";
import { isCurrent } from "../src/lib/crumbs-rules.ts";

const step = (m) => console.log("ok  ", m);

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
