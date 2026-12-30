// Notes & pictures: one dialog with the note, the pictures and the reference link. The note is the `note` property. Save writes the note
// and the link at once; a picture is kept as soon as it is added, changed or deleted. Only the fields that were written are taken from the
// server's answer, so unsaved text, title, tags and status stay. A link preview is fetched only when its button is pressed.
import { type DragEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { isMac, useHotkeyLabel } from "@/lib/hotkeys";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { Hands } from "@/shared/editor/editor";
import { FormDialog } from "@/shared/form-dialog";
import { addImages, imageFiles, thumbFor } from "@/shared/pictures";
import { type Picture, Pictures } from "./pictures";
import { type Prop, propertyId, sameProps } from "./properties";

type Link = { url: string; title: string };
type Meta = { properties: Prop[]; note: string; images?: Picture[]; cover?: string; link?: Link | null };
type Preview = { link: Link; title_found: boolean; title_used: boolean; image: { id: string } | null; image_note: string };
type Said = { words: string; bad?: boolean };

const WEB = /^https?:\/\/[^\s/?#]+\S*$/i;
const tidy = (t: string) => t.trim().split(/\s+/).join(" ");
const noteIn = (list: Prop[]) => list.find((p) => propertyId(p.key) === "note")?.value ?? "";
/** An emptied note removes its property; a new one is added at the end. */
function withNote(list: Prop[], value: string) {
  const next = [...list], i = next.findIndex((p) => propertyId(p.key) === "note");
  if (value.trim()) { if (i >= 0) next[i] = { ...next[i], value }; else next.push({ key: "note", value }); }
  else if (i >= 0) next.splice(i, 1);
  return next;
}

type Props = { id: string; path: string; hands: Hands; /** The properties as on screen. */ list: Prop[]; /** Forgets a list that waited to be written. */ written: () => void; wrote: () => void };

export function NotesButton({ id, path, hands, list, written, wrote }: Props) {
  const meta = hands.saved.meta as unknown as Meta, images = meta.images ?? [], noted = !!noteIn(list).trim(), key = useHotkeyLabel("note");
  const [open, setOpen] = useState(false), [note, setNote] = useState(""), [url, setUrl] = useState(""), [title, setTitle] = useState("");
  const [error, setError] = useState(""), [said, say] = useState<Said>(), [fetching, setFetching] = useState(false), [previews, setPreviews] = useState(false);
  const [adding, setAdding] = useState(0), [over, setOver] = useState(false), [viewing, setViewing] = useState(false);
  // As they are this moment, for an answer that arrives after another render
  const now = useRef({ hands, images, cover: meta.cover ?? "" }), times = useRef(0), queue = useRef(Promise.resolve());
  now.current = { hands, images, cover: meta.cover ?? "" };

  /** The pictures as the server has them now. */
  const took = (m: Pick<Meta, "images" | "cover">) => {
    now.current = { ...now.current, images: m.images ?? [], cover: m.cover ?? "" };
    now.current.hands.wrote({ images: m.images ?? [], cover: m.cover ?? "" });
    wrote();
  };
  /** One write of pictures at a time, so that an older answer never replaces a newer one. */
  const inTurn = <T,>(work: () => Promise<T>) => {
    const done = queue.current.then(work);
    queue.current = done.then(() => {}, () => {});
    return done;
  };
  const reload = async () => {
    try { took((await api<{ meta: Meta }>(path)).meta); }
    catch { toast({ kind: "failed", message: "Could not reload the pictures." }); }
  };
  const add = (given: FileList | File[]) => {
    const files = imageFiles(given);
    if (!files.length) { toast({ kind: "failed", message: "Those files are not pictures (PNG, JPG or WebP)." }); return; }
    setAdding((n) => n + 1);
    inTurn(async () => { await addImages(id, files, now.current.images.length); await reload(); }).finally(() => setAdding((n) => n - 1));
  };
  /** Both return false after a failure, and say so (S5-R5). */
  const makeCover = (image: string) => inTurn(async () => {
    try { took(await api<Meta>(path, { method: "PATCH", body: { cover: image } })); toast({ message: "Cover changed." }); return true; }
    catch { toast({ kind: "failed", message: "Could not change the cover." }); return false; }
  });
  const remove = (image: string) => inTurn(async () => {
    try { took(await api<Meta>(`${path}/images/${image}`, { method: "DELETE" })); return true; }
    catch { toast({ kind: "failed", message: "Could not delete this picture." }); return false; }
  });

  const show = () => {
    times.current++;
    setNote(noteIn(list)); setUrl(meta.link?.url ?? ""); setTitle(meta.link?.title ?? "");
    setError(""); say(undefined); setFetching(false); setOver(false); setViewing(false); setPreviews(false); setOpen(true);
    // Settings > Prompt Studio > Link previews
    api<{ sections: { studio?: { link_previews?: boolean } } }>("settings").then((s) => s.sections.studio?.link_previews !== false, () => true).then(setPreviews);
  };
  const asked = useRef(show);
  asked.current = show;
  useEffect(() => {   // ⌘K "Notes & pictures"
    const listen = () => asked.current();
    addEventListener("studio-notes", listen);
    return () => removeEventListener("studio-notes", listen);
  }, []);

  // A picture pasted while this dialog is on top comes here; pasted text is left alone
  const pasted = useRef(add);
  pasted.current = add;
  useEffect(() => {
    if (!open || viewing) return;
    const on = (e: ClipboardEvent) => {
      const files = imageFiles(e.clipboardData?.files);
      if (!files.length) return;
      e.preventDefault();
      pasted.current(files);
    };
    document.addEventListener("paste", on);
    return () => document.removeEventListener("paste", on);
  }, [open, viewing]);

  // S5-R7: the whole dialog takes a drop. The large view over it does not (it is elsewhere on the page)
  const files = (e: DragEvent) => e.dataTransfer.types.includes("Files") && e.currentTarget.contains(e.target as Node);
  const drop = {
    onDragOver: (e: DragEvent) => { if (files(e)) { e.preventDefault(); setOver(true); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); },
    onDrop: (e: DragEvent) => { if (files(e)) { e.preventDefault(); setOver(false); add(e.dataTransfer.files); } },
    className: cn(over && "outline-2! outline-(--focus)"),
  };

  const good = WEB.test(url.trim());
  const preview = async () => {
    const at = times.current, asking = url.trim();
    let site = "that site";
    try { site = new URL(asking).hostname.replace(/^www\./, ""); } catch { /* the server says what is wrong with it */ }
    const still = () => times.current === at;   // the same opening of the dialog
    setFetching(true);
    say({ words: `Asking ${site}…` });
    try {
      const r = await api<Preview>(`${path}/link/preview`, { method: "POST", body: { url: asking, title: tidy(title) } });
      now.current.hands.wrote({ link: r.link });   // the server has saved the link
      wrote();
      if (still()) { setUrl(r.link.url); setTitle(r.link.title); }
      await inTurn(async () => { if (r.image) await thumbFor(id, r.image.id); await reload(); });
      if (!still()) return;
      const bits = [r.title_used ? "the page title was filled in" : r.title_found ? "your own title was kept" : "", r.image ? "1 picture was added" : ""].filter(Boolean);
      say({ words: bits.length ? `Preview fetched: ${bits.join(" and ")}.${r.image ? "" : " " + r.image_note}` : `The link was saved. The page has no title or picture to use. ${r.image_note}`.trim() });
    } catch (e) {
      if (still()) say({ words: `Could not fetch a preview: ${(e as Error).message}. Nothing was changed. You can still keep the link, or add your own picture.`, bad: true });
    } finally {
      if (still()) setFetching(false);
    }
  };

  const save = async () => {
    const link = { url: url.trim(), title: tidy(title) };
    if (link.url && !WEB.test(link.url)) { setError("Start the link with http:// or https://"); return; }
    const old = meta.link ?? { url: "", title: "" }, next = withNote(list, note);
    const body = {
      ...(sameProps(next, list) ? {} : { properties: next }),
      ...(link.url !== old.url || link.title !== (old.title || "") ? { link } : {}),
    };
    if (!Object.keys(body).length) { setOpen(false); return; }
    setError("");
    try {
      const m = await api<Meta>(path, { method: "PATCH", body });
      if (body.properties) written();
      now.current.hands.wrote({ ...(body.properties ? { properties: m.properties, note: m.note } : {}), ...(body.link ? { link: m.link } : {}) });
      wrote();
      setOpen(false);
      toast({ message: "Saved." });
    } catch (e) {   // S5-R6: the dialog stays, with what was typed
      setError(`Could not save (${(e as Error).message}). Press Save to try again.`);
    }
  };

  return (
    <>
      <Button variant="outline" data-hotkey="note" title={`Notes & pictures (${key})`} onClick={show}>
        {images.length ? `Notes & pictures (${images.length})` : "Notes & pictures"}
        {noted && <><span aria-hidden="true" data-dot="" className="size-1.5 rounded-full bg-(--text)" /><span className="sr-only">, has a note</span></>}
        <Kbd aria-hidden="true">{key}</Kbd>
      </Button>
      <FormDialog
        open={open} title="Notes & pictures" confirm="Save" confirmKbd={isMac ? "⌘↵" : "Ctrl+↵"} wide error={error} drop={drop}
        onCancel={() => setOpen(false)} onGone={now.current.hands.toText} submit={save}
      >
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <label className="grid gap-1.5">
            <span className="font-medium text-sm">Note</span>
            <Textarea rows={5} maxLength={20000} placeholder="Your own remark: what worked, what to change next time" className="[&>textarea]:max-h-60 [&>textarea]:min-h-28" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Pictures id={id} images={images} cover={meta.cover || images[0]?.id || ""} busy={adding > 0} add={add} makeCover={makeCover} remove={remove} viewing={setViewing} />
          <div className="grid gap-1.5">
            <div className="flex flex-wrap items-center gap-2 pointer-coarse:gap-3.5">
              <label className="font-medium text-sm" htmlFor="notes-link">Link</label>
              <Input id="notes-link" size="lg" type="url" inputMode="url" autoComplete="off" spellCheck={false} className="min-w-0 flex-[3_1_14rem]" placeholder="https://… a page this prompt came from or relates to" value={url} onChange={(e) => { setUrl(e.target.value); setError(""); }} />
              <Input size="lg" aria-label="Link title" autoComplete="off" maxLength={300} className="min-w-0 flex-[2_1_11rem]" placeholder="Link title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
              {previews && <Button type="button" variant="outline" disabled={!good} loading={fetching} title="Ask this web page, once, for its title and picture. Nothing is fetched unless you press this." onClick={preview}>Fetch preview</Button>}
              {good && <Button variant="outline" title="Open the link in a new tab" render={<a href={url.trim()} target="_blank" rel="noopener noreferrer" />}>Open ↗</Button>}
            </div>
            <p data-link-message="" role="status" className={cn("hint [overflow-wrap:anywhere] empty:hidden", (said?.bad || (url.trim() && !good)) && "text-(--bad)")}>
              {url.trim() && !good ? "Start the address with http:// or https://" : said?.words}
            </p>
          </div>
          <p className="hint">Pictures are kept as soon as you add them. Save keeps the note and the link.</p>
        </div>
      </FormDialog>
    </>
  );
}
