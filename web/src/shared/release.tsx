// What one release says: its opening sentence, then the headings as they are written (New, Improved, Fixed, ...), each with its list.
import { inline } from "./inline";

export type Release = { version: string; date: string; intro: string; sections: { title: string; items: string[] }[] };

export function ReleaseNotes({ release: { intro, sections } }: { release: Release }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 [overflow-wrap:anywhere]">
      {intro && <p>{inline(intro)}</p>}
      {sections.map((s, i) => (
        <section key={i} className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
          <h3 className="font-semibold text-sm">{s.title}</h3>
          <ul className="grid list-disc grid-cols-[minmax(0,1fr)] gap-1.5 pl-5 marker:text-(--soft)">{s.items.map((item, n) => <li key={n}>{inline(item)}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
