// Pictures of a Studio prompt: the check, the small copy and the upload. The type is read from the first bytes, never from the name. The
// browser makes the thumbnail, because the server has no image library. A picture goes to this app's own server and nowhere else.
import { ApiError, api } from "@/lib/api";
import { toast } from "@/lib/toast";

export const MAX_IMAGES = 10;
const MAX_BYTES = 5 * 1024 * 1024, THUMB_W = 480, THUMB_MAX_BYTES = 480 * 1024;
export const ACCEPT = "image/png,image/jpeg,image/webp";

const address = (id: string, image: string) => `/api/studio/${encodeURIComponent(id)}/images/${image}`;
/** The small copy, and the picture as it was added. */
export const imageUrl = (id: string, image: string) => address(id, image) + "/thumb";
export const fullUrl = address;

/** "" for a PNG, JPG or WebP of at most 5 MB; else why it was refused. */
export async function check(file: File) {
  if (!file.size) return "the file is empty";
  if (file.size > MAX_BYTES) return "it is larger than 5 MB";
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer()), at = (from: number, ...bytes: number[]) => bytes.every((v, k) => b[from + k] === v);
  const known = at(0, 0x89, 0x50, 0x4e, 0x47) || at(0, 0xff, 0xd8, 0xff) || (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50));
  return known ? "" : "only PNG, JPG and WebP pictures are accepted";
}

/** Those of a drop, a paste or a file choice that claim to be pictures. */
export const imageFiles = (list: FileList | File[] | null | undefined) => [...(list ?? [])].filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name));

/** A copy 480 px wide for the cards; null when the browser cannot read the file (the original is then its own thumbnail). */
async function thumbnail(file: Blob) {
  try {
    const picture = await createImageBitmap(file), w = Math.min(THUMB_W, picture.width), h = Math.max(1, Math.round(picture.height * (w / picture.width)));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(picture, 0, 0, w, h);
    picture.close();
    const as = (type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
    let small = await as("image/webp", 0.82);
    if (!small || small.type !== "image/webp" || small.size > THUMB_MAX_BYTES) small = await as("image/jpeg", 0.8);   // a browser that can't write WebP gives a PNG: too big
    return small && small.size <= THUMB_MAX_BYTES ? small : null;
  } catch { return null; }
}

const putThumbnail = async (id: string, image: string, file: Blob) => {
  const small = await thumbnail(file);
  if (small) await api(`studio/${encodeURIComponent(id)}/images/${image}/thumb`, { method: "PUT", body: small }).catch(() => {});   // a missing one only costs speed
};
/** The small copy of a picture the server stored by itself (a link preview's). */
export async function thumbFor(id: string, image: string) {
  try { await putThumbnail(id, image, await (await fetch(fullUrl(id, image))).blob()); } catch { /* the original serves as its own thumbnail */ }
}

/** Uploads one by one, until the prompt has ten; `have` is how many it holds now. A message says what was not added. Returns how many were. */
export async function addImages(id: string, files: File[], have = 0) {
  const path = `studio/${encodeURIComponent(id)}/images`, problems: string[] = [];
  let added = 0;
  for (const file of files) {
    if (have + added >= MAX_IMAGES) { problems.push(`a prompt can have at most ${MAX_IMAGES} pictures`); break; }
    const name = file.name || "picture", why = await check(file);
    if (why) { problems.push(`${name}: ${why}`); continue; }
    try {
      const image = await api<{ id: string }>(`${path}?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file });
      added++;
      await putThumbnail(id, image.id, file);
    } catch (e) {
      problems.push(`${name}: ${e instanceof ApiError ? e.message : "could not reach the server"}`);
    }
  }
  if (problems.length) toast({ kind: "failed", message: problems.length === 1 ? `Not added: ${problems[0]}.` : `${problems.length} pictures were not added (${problems[0]}, and more).` });
  return added;
}
