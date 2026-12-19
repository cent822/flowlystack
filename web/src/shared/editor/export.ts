// Export: the file is built in the browser, byte for byte as the released app builds it. Chrome's own Save dialog lets the user pick the
// folder and the name; a browser without it gets a download. Nothing is sent anywhere.

export const FORMATS = {
  json: { label: "JSON", ext: ".json", types: { "application/json": [".json"] } },
  txt: { label: "Plain text", ext: ".txt", types: { "text/plain": [".txt"] } },
  md: { label: "Markdown", ext: ".md", types: { "text/markdown": [".md"] } },
};
export type Format = keyof typeof FORMATS;

/** What goes into a file: the title, tags, note and text as on screen, saved or not. */
export type Content = { id: string; title: string; text: string; tags: string[]; note: string; starred: boolean; version: string };
/** What the page adds: `front` lines at the end of a Markdown header, `json` fields between `starred` and `version`.
 *  `note: false` leaves the note out of the Markdown header (Prompt Studio decides there itself). */
export type Extra = { front: string[]; json: Record<string, unknown>; note?: boolean };

export function exportBody(format: Format, c: Content, extra: Extra) {
  if (format === "txt") return c.text;
  if (format === "md") {
    const front = ["---", `title: ${JSON.stringify(c.title)}`, ...(c.tags.length ? [`tags: ${JSON.stringify(c.tags)}`] : []), ...(c.note && extra.note !== false ? [`note: ${JSON.stringify(c.note)}`] : []), ...extra.front, "---", ""];
    return front.join("\n") + "\n" + c.text + (c.text.endsWith("\n") ? "" : "\n");
  }
  return JSON.stringify({ id: c.id, title: c.title, text: c.text, tags: c.tags, note: c.note, starred: c.starred, ...extra.json, version: c.version }, null, 2) + "\n";
}

export const fileName = (title: string, format: Format) => (title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "prompt") + FORMATS[format].ext;

type Picker = (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<{ createWritable: () => Promise<{ write: (body: string) => Promise<void>; close: () => Promise<void> }> }>;

/** Returns what to say. Rejects with an AbortError when the Save dialog is closed. */
export async function saveFile(name: string, body: string, format: Format) {
  const f = FORMATS[format], picker = (window as { showSaveFilePicker?: Picker }).showSaveFilePicker;
  if (picker) {
    const file = await picker.call(window, { suggestedName: name, types: [{ description: f.label, accept: f.types }] });
    const to = await file.createWritable();
    await to.write(body);
    await to.close();
    return `Exported as ${f.label}.`;
  }
  // No Save dialog (Safari, Firefox): a download. octet-stream, not text/*, so that every format is treated alike: a text type
  // can be saved silently, without the browser asking where.
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([body], { type: "application/octet-stream" })), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return `Sent ${name} to your browser's downloads.`;
}

/** One header line of a property: a single line is a quoted string; several lines become a YAML block so they stay readable. */
function yamlField(key: string, value: string) {
  const name = /^[A-Za-z_][\w-]*$/.test(key) ? key : JSON.stringify(key);
  const v = value.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  if (!v.includes("\n") || /^\s/.test(v)) return `${name}: ${JSON.stringify(v)}`;
  return `${name}: |-\n` + v.split("\n").map((l) => (l ? "  " + l : "")).join("\n");
}

type Studio = { status: string; properties: { key: string; value: string }[]; variables: string[]; derived_from: unknown; ts: number };

/** What Prompt Studio adds to a file, all as on screen. Its note is one of the properties. */
export function studioExport({ status, properties, variables, derived_from, ts }: Studio): Extra {
  // The documentation fields are properties with these names
  const field = (name: string) => properties.find((p) => p.key.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/^when_to_use(_it)?$/, "use_when") === name)?.value ?? "";
  return {
    note: false,
    front: [`status: ${JSON.stringify(status)}`, ...properties.filter((p) => p.value.trim()).map((p) => yamlField(p.key, p.value))],
    json: {
      note: field("note"), status, purpose: field("purpose"), use_when: field("use_when"), target: field("target"), example: field("example"),
      properties: Object.fromEntries(properties.map((p) => [p.key, p.value])),
      variables, derived_from, created: new Date(ts * 1000).toISOString(),
    },
  };
}
