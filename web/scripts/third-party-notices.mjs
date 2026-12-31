// Writes web/licenses/THIRD-PARTY-NOTICES.txt: the licence text of every package that goes into the built app, taken from the lock file and node_modules.
//   node scripts/third-party-notices.mjs           (in web/; needs `npm ci` first) writes the file
//   node scripts/third-party-notices.mjs --check   fails when the file is out of date (run it at each release)
// "In the built app" = every package in package-lock.json that is not a development tool (not marked "dev"). That is the runtime dependencies in
// package.json and everything they bring along. Packages that carry the same licence text are listed together under one copy of it.
// No dates, no paths: the same lock file always gives the same file.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(web, "licenses", "THIRD-PARTY-NOTICES.txt");
const lock = JSON.parse(readFileSync(join(web, "package-lock.json"), "utf8"));

const licenceFile = (dir) => {
  const names = readdirSync(dir).filter((n) => /^(licen[cs]e|copying|notice)([-_.].*)?$/i.test(n) && !/\.(js|ts|json)$/i.test(n)).sort();
  const first = names.find((n) => /^licen[cs]e/i.test(n)) ?? names[0];
  return first ? readFileSync(join(dir, first), "utf8").replace(/\r\n/g, "\n").trim() : "";
};

// A package that ships no licence file of its own: the notice file beside this one holds its text. A new package without a file and without an entry here stops the script.
const OWN = { "qrcode-generator": "qrcode.NOTICE.txt" };
const entries = [];
for (const [path, meta] of Object.entries(lock.packages)) {
  if (!path || meta.dev) continue;
  const name = path.replace(/^.*node_modules\//, ""), dir = join(web, path);
  if (!existsSync(dir)) throw new Error(`${path} is in the lock file but not in node_modules: run npm ci first`);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const licence = typeof pkg.license === "string" ? pkg.license : pkg.license?.type ?? meta.license ?? "unknown";
  const repo = (typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url ?? pkg.homepage ?? "").replace(/^git\+/, "").replace(/\.git$/, "");
  entries.push({ name, version: meta.version, licence, repo, text: licenceFile(dir) });
}
entries.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const missing = entries.filter((e) => !e.text);
for (const e of missing) if (!OWN[e.name] || !existsSync(join(web, "licenses", OWN[e.name]))) throw new Error(`${e.name} ships no licence file and web/licenses has no notice for it: add one and list it in OWN`);
const groups = new Map();
for (const e of entries.filter((e) => e.text)) groups.set(e.text, [...(groups.get(e.text) ?? []), e]);

let text = `Third-party notices

FlowlyStack's web app is built from the open-source packages listed below, with the licence text each one ships. The list is made by web/scripts/third-party-notices.mjs from web/package-lock.json: every package that is not a development tool, so the versions are the locked ones. A few of them (type definitions, command-line helpers of d3) may not end up inside the bundle; they are listed anyway so that nothing that does is missing.

Packages: ${entries.length}.

`;
text += "Packages\n--------\n" + entries.map((e) => `${e.name} ${e.version}  (${e.licence})`).join("\n") + "\n";
let n = 0;
for (const [licenceText, list] of [...groups].sort((a, b) => a[1][0].name.localeCompare(b[1][0].name))) {
  n++;
  text += `\n\n================================================================================\nLicence text ${n} of ${groups.size}, for:\n${list.map((e) => `  ${e.name} ${e.version} (${e.licence})${e.repo ? ", " + e.repo : ""}`).join("\n")}\n================================================================================\n\n${licenceText}\n`;
}
if (missing.length) {
  text += `\n\n================================================================================\nPackages that ship no licence file\n================================================================================\n\n${missing.map((e) => `${e.name} ${e.version} (${e.licence}${e.repo ? ", " + e.repo : ""}): its licence text is in ${OWN[e.name]}, next to this file.`).join("\n")}\n`;
}

if (process.argv.includes("--check")) {
  const now = existsSync(out) ? readFileSync(out, "utf8") : "";
  if (now !== text) { console.error("THIRD-PARTY-NOTICES.txt is out of date: run  node scripts/third-party-notices.mjs"); process.exit(1); }
  console.log(`ok  THIRD-PARTY-NOTICES.txt is up to date (${entries.length} packages, ${groups.size} licence texts${missing.length ? `, ${missing.length} without a licence file` : ""})`);
} else {
  writeFileSync(out, text);
  console.log(`wrote ${out}: ${entries.length} packages, ${groups.size} licence texts${missing.length ? `, ${missing.length} without a licence file: ${missing.map((e) => e.name).join(", ")}` : ""}`);
}
