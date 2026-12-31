// The test build: the app as it is, with the test parts of this folder on its "not rebuilt yet" page and on the page of a Linkshell project whose id is made up
// (tests/app/project.tsx). Its own folder, dist-test; never shipped.
import { fileURLToPath } from "node:url";
import { type Plugin, defineConfig, mergeConfig } from "vite";
import real from "../../vite.config";

let swapped = false, projected = false, styled = false, inlined = false;
// App.tsx loads a project's page when it is first opened; the test build has it ready from the start, so a made-up address (which the older checks open
// at once) shows its test parts without the moment of loading.
const LOADED = 'page(() => import("./pages/linkshell/project"))';
const parts: Plugin = {
  name: "flowlystack-test-parts",
  enforce: "pre",
  resolveId(source, importer) {
    if (!importer?.endsWith("/src/App.tsx")) return;
    if (source === "./pages/not-rebuilt") { swapped = true; return fileURLToPath(new URL("./not-rebuilt.tsx", import.meta.url)); }
    if (source === "./pages/linkshell/project") { projected = true; return fileURLToPath(new URL("./project.tsx", import.meta.url)); }
  },
  transform(code, id) {
    if (id.split("?")[0].endsWith("/src/App.tsx")) {
      if (!code.includes(LOADED)) throw new Error("tests/app/vite.config.ts: src/App.tsx no longer loads the project page as expected.");
      inlined = true;
      return { code: 'import __Project from "./pages/linkshell/project";\n' + code.replace(LOADED, "__Project"), map: null };
    }
    // src/index.css looks for class names in src/ only
    if (!id.split("?")[0].endsWith("/src/index.css")) return;
    styled = true;
    return { code: code + '\n@source "../tests/app";\n', map: null };
  },
  buildEnd(error) {
    if (!error && !(swapped && projected && styled && inlined)) throw new Error("The test parts did not get into the test build: has src/App.tsx (its imports of not-rebuilt and linkshell/project) or src/index.css changed?");
  },
};

export default mergeConfig({ plugins: [parts] }, mergeConfig(real, defineConfig({ build: { outDir: "dist-test" } })));
