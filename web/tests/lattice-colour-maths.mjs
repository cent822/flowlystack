// Node-only checks of the Lattice's colour parts (step 5b, Q2 and Q3): the maths of the picker and of the "Hard to see" note (src/pages/lattice/colour-maths.ts), the table of light and dark pairs
// and the one resolver (colours.ts). Plain asserts, no server and no browser:  node tests/lattice-colour-maths.mjs   (Node 22.18 or later runs the .ts files as they are)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FAINT, HEX, SURFACE, contrast, darkFrom, hexToHsv, hsvToHex, isFaint, luminance } from "../src/pages/lattice/colour-maths.ts";
import { EDITABLE, PAIRS, TYPE_VAR, nodeColour } from "../src/pages/lattice/colours.ts";
const step = (m) => console.log("ok  ", m);

// hex <-> HSV: the six colours the square can name, and a round trip for a few hundred colours (every channel within 1 of the start)
assert.deepEqual(hexToHsv("#ff0000"), [0, 1, 1]); assert.deepEqual(hexToHsv("#000000"), [0, 0, 0]); assert.deepEqual(hexToHsv("#ffffff"), [0, 0, 1]);
assert.equal(Math.round(hexToHsv("#00ff00")[0]), 120); assert.equal(Math.round(hexToHsv("#0000ff")[0]), 240);
assert.equal(hsvToHex(0, 1, 1), "#ff0000"); assert.equal(hsvToHex(120, 1, 1), "#00ff00"); assert.equal(hsvToHex(240, 1, 1), "#0000ff"); assert.equal(hsvToHex(0, 0, 0.5), "#808080");
let worst = 0;
for (let i = 0; i < 400; i++) {
  const hex = "#" + [(i * 53) % 256, (i * 97 + 11) % 256, (i * 31 + 200) % 256].map((v) => v.toString(16).padStart(2, "0")).join("");
  const back = hsvToHex(...hexToHsv(hex)); assert.match(back, HEX);
  for (let c = 1; c < 7; c += 2) worst = Math.max(worst, Math.abs(parseInt(hex.slice(c, c + 2), 16) - parseInt(back.slice(c, c + 2), 16)));
}
assert.ok(worst <= 1, `round trip drifts by ${worst}`);
step("hex and HSV: the primaries, and 400 round trips within 1 of the start");

// contrast: the WCAG numbers (black on white is 21, a colour on itself is 1) and the "Hard to see" limit against Theme 02's own surfaces
assert.equal(Math.round(contrast("#000000", "#ffffff") * 100) / 100, 21); assert.equal(contrast("#123456", "#123456"), 1);
assert.ok(Math.abs(luminance("#ffffff") - 1) < 1e-9 && luminance("#000000") === 0);
assert.equal(FAINT, 1.6);
assert.equal(isFaint("#f4f4f4", "light"), true); assert.equal(isFaint("#007E9C", "light"), false); assert.equal(isFaint("#2a2e30", "dark"), true); assert.equal(isFaint("#F1F3F3", "dark"), false);
step("contrast: WCAG values, and the note's limit of 1.6 on card");

// darkFrom: lighter than the light colour, the same hue (within a few degrees), never over-saturated, and the grey stays grey
for (const hex of ["#4A6FB5", "#E8571F", "#007E9C", "#8A5A9E", "#4F8A4C", "#BF8014"]) {
  const d = darkFrom(hex); assert.match(d, HEX);
  assert.ok(luminance(d) > luminance(hex), `${hex} -> ${d} is lighter`);
  const dh = Math.abs(hexToHsv(hex)[0] - hexToHsv(d)[0]); assert.ok(Math.min(dh, 360 - dh) < 6, `${hex} -> ${d} keeps its hue`);
  assert.ok(hexToHsv(d)[1] <= 0.9, `${d} is not over-saturated`);
}
const grey = darkFrom("#808080"); assert.equal(hexToHsv(grey)[1], 0);
step("darkFrom: lighter, same hue, soft, a grey stays grey");

// Q3: the table of pairs equals the CSS variables of Theme 02, in both modes, and the chip surfaces equal `card` (L8-R22)
const css = readFileSync(new URL("../src/theme/theme02.css", import.meta.url), "utf8"), at = css.indexOf(":root.dark{"), light = css.slice(0, at), night = css.slice(at);
const v = (block, name) => { const m = new RegExp(`--${name}:(#[0-9A-Fa-f]{6})`).exec(block); assert.ok(m, `--${name} is in the file`); return m[1].toLowerCase(); };
for (const t of EDITABLE) {
  const name = TYPE_VAR[t].slice(2);
  assert.equal(PAIRS[t][0].toLowerCase(), v(light, name), `${t} by day is ${TYPE_VAR[t]}`);
  assert.equal(PAIRS[t][1].toLowerCase(), v(night, name), `${t} by night is ${TYPE_VAR[t]}`);
}
assert.equal(SURFACE.light.toLowerCase(), v(light, "card")); assert.equal(SURFACE.dark.toLowerCase(), v(night, "card"));
step("the table's pairs equal their variables in both modes; the chip surfaces equal card");

// the resolver: a collection's own colour, else the Collections type's, else the pair; each mode on its own; an unknown type is the neutral
const o = { types: { collection: { light: "#111111" }, prompt: { dark: "#222222" } }, collections: { "c-1": { light: "#333333" } } };
assert.equal(nodeColour("collection", "c-1", false, o), "#333333");
assert.equal(nodeColour("collection", "c-1", true, o), PAIRS.collection[1]);      // c-1 has no dark colour of its own and the Collections type has none either: the pair
assert.equal(nodeColour("collection", "c-2", false, o), "#111111");               // follows the Collections type
assert.equal(nodeColour("prompt", undefined, true, o), "#222222"); assert.equal(nodeColour("prompt", undefined, false, o), PAIRS.prompt[0]);
assert.equal(nodeColour("entity", "x", false, o), PAIRS.linkshell[0]);
step("the resolver: own colour, else the type's, else the table, each mode alone");

console.log("all colour checks passed");
