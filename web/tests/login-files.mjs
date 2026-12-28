// The files the built login page loads, worked out from dist/login.html the way a browser finds them: the files the page links, the files the CSS among
// them names with url() (the fonts), the files the JS among them imports statically (and again for those). Not followed: import("..."), another site,
// data:, a path with .., a file that is not there. The stage 11 gate (backend/auth_api.py, derive_login_files) opens exactly this set; the server
// is compared against this independent answer (tests/served.mjs, tests/login-pure.mjs). Node only, no packages.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";

/** URL paths ("/assets/login-….js", "/favicon.svg") of everything dist/login.html loads, sorted. `dist` is the folder as a path. */
export function loginFiles(dist) {
  const found = new Set(), queue = [["/login.html", [...readFileSync(join(dist, "login.html"), "utf8").matchAll(/(?:src|href)=["']([^"']+)["']/g)].map((m) => m[1])]];
  while (queue.length) {
    const [from, refs] = queue.shift();
    for (const ref of refs) {
      if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(ref.trim())) continue;   // another site, data:, javascript:
      let path = ref.trim().split(/[?#]/)[0];
      if (!path || path.split("/").includes("..")) continue;
      path = path.startsWith("/") ? posix.normalize(path) : posix.join(posix.dirname(from), path);
      if (found.has(path) || path === "/login.html" || !existsSync(join(dist, path)) || !statSync(join(dist, path)).isFile()) continue;
      found.add(path);
      const text = /\.(css|m?js)$/.test(path) ? readFileSync(join(dist, path), "utf8") : "";
      if (path.endsWith(".css")) queue.push([path, [...text.matchAll(/url\(\s*(["']?)([^)"']*?)\1\s*\)/gi)].map((m) => m[2])]);
      else if (/\.m?js$/.test(path)) queue.push([path, [...text.matchAll(/(?:\bfrom|\bimport)\s*["']([^"']+)["']/g)].map((m) => m[1])]);
    }
  }
  return [...found].sort();
}
export const sizeOf = (dist, files) => files.reduce((n, f) => n + statSync(join(dist, f)).size, 0);
