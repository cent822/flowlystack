// The test build: the app as it is, with the test parts of this folder on its "not rebuilt yet" page. Its own folder, dist-test; never shipped.
import { fileURLToPath } from "node:url";
import { type Plugin, defineConfig, mergeConfig } from "vite";
import real from "../../vite.config";

let swapped = false, collection = false, styled = false;
const parts: Plugin = {
  name: "flowlystack-test-parts",
  enforce: "pre",
  resolveId(source, importer) {
    if (!importer?.endsWith("/src/App.tsx")) return;
    if (source === "./pages/collections/collection") {
      collection = true;
      return fileURLToPath(new URL("./collection.tsx", import.meta.url));
    }
    if (source !== "./pages/not-rebuilt") return;
    swapped = true;
    return fileURLToPath(new URL("./not-rebuilt.tsx", import.meta.url));
  },
  transform(code, id) {   // src/index.css looks for class names in src/ only
    if (!id.split("?")[0].endsWith("/src/index.css")) return;
    styled = true;
    return { code: code + '\n@source "../tests/app";\n', map: null };
  },
  buildEnd(error) {
    if (!error && !(swapped && collection && styled)) throw new Error("The test parts did not get into the test build: has src/App.tsx or src/index.css changed?");
  },
};

export default mergeConfig({ plugins: [parts] }, mergeConfig(real, defineConfig({ build: { outDir: "dist-test" } })));
