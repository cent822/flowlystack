// Prompt Studio pictures: checking, thumbnails, upload, and the Visuals card on a prompt's page. The server stores the files
// (backend/studio_api.py, /api/studio/<id>/images); the browser makes the small thumbnail before upload, because the server has no
// image library. Nothing here sends a picture anywhere except to this app's own server.
import { api } from "./api.js";
import { toast } from "./toast.js";
import { confirmDialog, imageDialog } from "./dialog.js";
import { esc, CHEV_L, CHEV_R } from "./editor.js";

export const MAX_IMAGES = 10;
export const MAX_BYTES = 5 * 1024 * 1024;
export const ACCEPT = "image/png,image/jpeg,image/webp";
const THUMB_W = 480, THUMB_MAX_BYTES = 480 * 1024;

export const imgUrl = (pid, img, thumb = false) => `/api/studio/${encodeURIComponent(pid)}/images/${img}${thumb ? "/thumb" : ""}`;

/** "" when the file is a PNG, JPG or WebP of at most 5 MB (read from its first bytes, not its name); else the reason it was refused. */
export async function check(file) {
  if (!file.size) return "the file is empty";
  if (file.size > MAX_BYTES) return `it is larger than ${MAX_BYTES / (1024 * 1024)} MB`;
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png = [0x89, 0x50, 0x4e, 0x47].every((v, k) => b[k] === v), jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const webp = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  return png || jpg || webp ? "" : "only PNG, JPG and WebP pictures are accepted";
}

/** A small copy (480 px wide) for the cards; null when the browser cannot decode the file (the original then serves as its own thumbnail). */
async function makeThumb(file) {
  try {
    const bmp = await createImageBitmap(file), w = Math.min(THUMB_W, bmp.width), h = Math.max(1, Math.round(bmp.height * (w / bmp.width)));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").drawImage(bmp, 0, 0, w, h); bmp.close?.();
    const blob = (type, q) => new Promise((ok) => c.toBlob(ok, type, q));
    let b = await blob("image/webp", 0.82);
    if (!b || b.type !== "image/webp" || b.size > THUMB_MAX_BYTES) b = await blob("image/jpeg", 0.8);   // a browser that cannot write WebP gives PNG: too big, so JPEG
    return b && b.size <= THUMB_MAX_BYTES ? b : null;
  } catch { return null; }
}

/** The browser makes the small copy of a picture the server stored itself (the link preview's), as it does for a picture the user adds. */
export async function thumbFor(pid, img) {
  try {
    const blob = await (await fetch(imgUrl(pid, img.id))).blob(), t = await makeThumb(blob);
    if (t) await fetch(imgUrl(pid, img.id, true), { method: "PUT", body: t, headers: { "Content-Type": t.type } });
  } catch { /* the original serves as its own thumbnail */ }
}

async function failure(r) { return (await r.json().catch(() => ({}))).detail || `error ${r.status}`; }

/** Upload files to a prompt, one by one, until it has MAX_IMAGES. Returns {added, problems}; a toast says what was refused. `have` is how many it holds now. */
export async function addImages(pid, files, have) {
  const added = [], problems = [];
  for (const f of [...files]) {
    if (have + added.length >= MAX_IMAGES) { problems.push(`a prompt can have at most ${MAX_IMAGES} pictures`); break; }
    const why = await check(f);
    if (why) { problems.push(`${f.name || "picture"}: ${why}`); continue; }
    const r = await fetch(`/api/studio/${encodeURIComponent(pid)}/images?name=${encodeURIComponent(f.name || "")}`, { method: "POST", body: f, headers: { "Content-Type": f.type || "application/octet-stream" } }).catch(() => null);
    if (!r || !r.ok) { problems.push(`${f.name || "picture"}: ${r ? await failure(r) : "could not reach the server"}`); continue; }
    const img = await r.json();
    added.push(img);
    const t = await makeThumb(f);
    if (t) await fetch(imgUrl(pid, img.id, true), { method: "PUT", body: t, headers: { "Content-Type": t.type } }).catch(() => {});   // a missing thumbnail only costs speed
  }
  if (problems.length) toast({ message: problems.length === 1 ? `Not added: ${problems[0]}.` : `${problems.length} pictures were not added (${problems[0]}, and more).` });
  return { added, problems };
}

export const imageFiles = (list) => [...(list || [])].filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name || ""));

// ---- the Pictures and Link part of the Notes & pictures dialog on a prompt's page ----
let V = null;   // the part that is on screen: { box, pid, saved (the prompt as the editor holds it), images, cover, onChange }

const STRIP = 6;   // thumbnails in view at once
const effCover = () => V.cover || V.images[0]?.id || "";

function arrows() {
  const st = V?.box.querySelector(".st-vstrip"); if (!st) return;
  const prev = V.box.querySelector('[data-v="prev"]'), next = V.box.querySelector('[data-v="next"]');
  if (prev) prev.disabled = st.scrollLeft <= 4;
  if (next) next.disabled = st.scrollLeft + st.clientWidth >= st.scrollWidth - 4;
}
function step(dir) {
  const st = V.box.querySelector(".st-vstrip"), th = st?.querySelector(".st-vth"); if (!th) return;
  const w = th.offsetWidth + (parseFloat(getComputedStyle(st).columnGap) || 0), last = Math.max(0, V.images.length - STRIP);
  const at = st.dataset.to != null && st.dataset.to !== "" ? +st.dataset.to : Math.round(st.scrollLeft / w);   // quick clicks during a smooth scroll count from where it is going
  const to = Math.min(last, Math.max(0, at + dir));
  st.dataset.to = to;
  st.scrollTo({ left: to * w, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function draw() {
  const { box, pid, images } = V, cover = effCover(), n = images.length;
  const pics = box.querySelector(".st-vpics"), keep = pics.querySelector(".st-vstrip")?.scrollLeft || 0;
  // The label and the one Add button, then ONE row of thumbnails (six fit; past six, ‹ › move along the row). A click on a thumbnail opens
  // that picture large, where Make cover and Delete live.
  pics.innerHTML = `
    <div class="st-vrow">
      <span class="pl-label st-vlabel">Pictures · ${n} of ${MAX_IMAGES}</span>
      <span class="cb-spacer"></span>
      <button type="button" class="btn btn-sm btn-glow" data-v="pick" title="PNG, JPG or WebP, up to ${MAX_BYTES / (1024 * 1024)} MB each. They stay on this computer, in your prompts folder, and are not part of a Studio export."${n >= MAX_IMAGES ? " disabled" : ""}>Add pictures…</button>
    </div>
    ${n ? `<div class="st-vcar${n > STRIP ? " more" : ""}">
      ${n > STRIP ? `<button type="button" class="icon-btn st-varrow" data-v="prev" aria-label="Earlier pictures" title="Earlier pictures">${CHEV_L}</button>` : ""}
      <div class="st-vstrip">${images.map((im, k) => `<button type="button" class="st-vth" data-v="view" data-i="${k}" title="${esc(im.name || "Picture " + (k + 1))}" aria-label="Open picture ${k + 1} of ${n}"><img src="${imgUrl(pid, im.id, true)}" alt="">${im.id === cover ? `<span class="st-vcov">COVER</span>` : ""}</button>`).join("")}</div>
      ${n > STRIP ? `<button type="button" class="icon-btn st-varrow" data-v="next" aria-label="Later pictures" title="Later pictures">${CHEV_R}</button>` : ""}
    </div>`
      : `<p class="muted small st-vnone">No pictures yet. You can also drop or paste them here.</p>`}`;
  const st = pics.querySelector(".st-vstrip");
  if (st) { st.scrollLeft = keep; st.addEventListener("scroll", arrows, { passive: true }); st.addEventListener("scrollend", () => { st.dataset.to = ""; arrows(); }); requestAnimationFrame(arrows); }
}

async function refresh() {
  const d = await api("studio/" + encodeURIComponent(V.pid));
  V.images = d.meta.images; V.cover = d.meta.cover;
  draw(); V.onChange?.(d.meta);
}

const items = () => V.images.map((im) => ({ id: im.id, url: imgUrl(V.pid, im.id), cover: im.id === effCover(), note: im.source === "preview" ? "from the link preview" : im.name }));

const makeCover = async (id) => {
  await api("studio/" + encodeURIComponent(V.pid), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cover: id }) });
  await refresh(); toast({ message: "Cover changed." });
  return items();
};
const removeImage = async (id) => {
  if (!await confirmDialog({ title: "Delete picture", message: "Delete this picture from the prompt? This cannot be undone.", confirmLabel: "Delete", danger: true })) return null;
  await api(`studio/${encodeURIComponent(V.pid)}/images/${id}`, { method: "DELETE" });
  await refresh();
  return items();
};

async function addFiles(files) {
  if (!V) return;
  const f = imageFiles(files);
  if (!f.length) { toast({ message: "Those files are not pictures (PNG, JPG or WebP)." }); return; }
  V.box.classList.add("busy");
  try { await addImages(V.pid, f, V.images.length); await refresh(); } finally { V.box.classList.remove("busy"); }
}

function pick() {
  const i = document.createElement("input");
  i.type = "file"; i.accept = ACCEPT; i.multiple = true;
  i.addEventListener("change", () => addFiles(i.files));
  i.click();
}

const WEB = /^https?:\/\/[^\s/?#]+[^\s]*$/i;
const tidy = (t) => t.trim().split(/\s+/).join(" ");

/** The link boxes as typed now: {url, title}, or null when the card is not on screen. Compared with the saved prompt by the page to know about unsaved edits. */
export const linkNow = (root) => {
  const u = root.querySelector("#st-link-url"), t = root.querySelector("#st-link-title");
  return u && t ? { url: u.value.trim(), title: tidy(t.value) } : null;
};

function linkRow(d, root, allowFetch) {
  const l = d.meta.link || { url: "", title: "" };
  root.innerHTML = `
    <div class="st-vrow st-lrow">
      <label class="pl-label st-vlabel" for="st-link-url">Link</label>
      <input class="pl-input st-lurl" id="st-link-url" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://… a page this prompt came from or relates to" value="${esc(l.url)}">
      <input class="pl-input st-ltitle" id="st-link-title" autocomplete="off" placeholder="Link title (optional)" value="${esc(l.title)}" maxlength="300">
      <button type="button" class="btn btn-sm btn-glow" data-l="fetch" title="Ask this web page, once, for its title and picture. Nothing is fetched unless you press this."${allowFetch ? "" : " hidden"}>Fetch preview</button>
      <a class="btn btn-sm btn-glow" data-l="open" target="_blank" rel="noopener noreferrer" title="Open the link in a new tab" hidden>Open ↗</a>
    </div>
    <p class="muted small st-lmsg" id="st-link-msg" role="status" hidden></p>`;
  const url = root.querySelector("#st-link-url"), title = root.querySelector("#st-link-title"), msg = root.querySelector("#st-link-msg");
  const say = (t, bad = false, kind = "") => { msg.textContent = t; msg.hidden = !t; msg.classList.toggle("bad", bad); msg.dataset.kind = t ? kind : ""; };
  const sync = () => {
    const v = url.value.trim(), ok = WEB.test(v), open = root.querySelector('[data-l="open"]'), f = root.querySelector('[data-l="fetch"]');
    open.hidden = !ok; if (ok) open.href = v;
    if (f) f.disabled = !ok;
    if (v && !ok) say("Start the address with http:// or https://", true, "addr"); else if (msg.dataset.kind === "addr") say("");   // only the address hint clears itself
  };
  url.addEventListener("input", sync); sync();
  root.addEventListener("click", async (e) => {
    const b = e.target.closest('[data-l="fetch"]'); if (!b || b.disabled) return;
    const v = url.value.trim(), site = (() => { try { return new URL(v).hostname.replace(/^www\./, ""); } catch { return "that site"; } })();
    b.disabled = true; say(`Asking ${site}…`);
    try {
      const r = await api(`studio/${encodeURIComponent(V.pid)}/link/preview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: v, title: tidy(title.value) }) });
      url.value = r.link.url; title.value = r.link.title;
      V.saved.meta.link = r.link;   // the link is saved by the server now: the Save bar has nothing more to say about it
      if (r.image) await thumbFor(V.pid, r.image);
      await refresh();
      const bits = [];
      if (r.title_used) bits.push("the page title was filled in"); else if (r.title_found) bits.push("your own title was kept");
      if (r.image) bits.push("1 picture was added");
      say(bits.length ? `Preview fetched: ${bits.join(" and ")}.${r.image ? "" : " " + r.image_note}` : `The link was saved. The page has no title or picture to use. ${r.image_note}`.trim());
    } catch (er) {
      say(`Could not fetch a preview: ${er.message}. Nothing was changed. You can still keep the link, or add your own picture.`, true);
    } finally { sync(); }
  });
}

/** Fill the Pictures and Link part (`box`, inside the Notes & pictures dialog) for prompt `d` (the saved prompt as the editor loaded it).
 *  Pictures are saved at once; `onChange(meta)` hears about it. The link boxes are read by the dialog's Save (`linkNow`); Fetch preview
 *  saves the link itself. The boxes are drawn at once (Save must always find them); Fetch preview shows once Settings say it is on. */
export function mountVisuals(box, d, { onChange } = {}) {
  V = { box, pid: d.id, saved: d, images: d.meta.images || [], cover: d.meta.cover || "", onChange };
  box.innerHTML = `<div class="st-vpics"></div><div class="st-vlink"></div>`;
  draw();
  linkRow(d, box.querySelector(".st-vlink"), false);
  api("settings").then((s) => s.sections?.studio?.link_previews !== false).catch(() => true).then((allow) => {   // Settings > Prompt Studio > Link previews
    const f = box.querySelector('[data-l="fetch"]'); if (f && V && V.box === box) f.hidden = !allow;
  });
  box.onclick = (e) => {
    const b = e.target.closest("[data-v]"); if (!b || !V) return;
    if (b.dataset.v === "pick") pick();
    else if (b.dataset.v === "prev" || b.dataset.v === "next") step(b.dataset.v === "prev" ? -1 : 1);
    else imageDialog({ items: items(), index: +b.dataset.i || 0, onCover: (it) => makeCover(it.id), onDelete: (it) => removeImage(it.id) }).then(() => draw());
  };
  box.ondragover = (e) => { if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); box.classList.add("drop"); } };
  box.ondragleave = (e) => { if (!box.contains(e.relatedTarget)) box.classList.remove("drop"); };
  box.ondrop = (e) => { e.preventDefault(); box.classList.remove("drop"); addFiles(e.dataTransfer.files); };
}

/** The dialog closed: pasted pictures no longer belong to it. */
export const unmountVisuals = () => { V = null; };

// Pictures pasted anywhere in the Notes & pictures dialog go to that prompt (text pastes are left alone); not while another dialog is on top of it.
document.addEventListener("paste", (e) => {
  if (!V || !V.box.isConnected || ![...document.querySelectorAll("dialog[open]")].pop()?.contains(V.box)) return;
  const f = imageFiles(e.clipboardData?.files);
  if (!f.length) return;
  e.preventDefault();
  addFiles(f);
});
