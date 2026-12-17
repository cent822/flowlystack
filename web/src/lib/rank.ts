// How ⌘K finds an entry: by its name, its hidden search words and where it belongs. Never by the text of prompts or documents.
export type Findable = { label: string; where: string; keywords: string };

/** Every typed word must match. Less is better: the name starts with it, a word in the name does, the name contains it, the search words or the place do. */
function score(c: Findable, words: string[]) {
  const name = c.label.toLowerCase(), rest = `${c.keywords} ${c.where}`.toLowerCase();
  let total = 0;
  for (const w of words) {
    const s = name.startsWith(w) ? 0 : name.split(/\s+/).some((x) => x.startsWith(w)) ? 1 : name.includes(w) ? 2 : rest.includes(w) ? 3 : -1;
    if (s < 0) return -1;
    total += s;
  }
  return total;
}
/** The entries that match, best first. Equal ones keep their order, and so does everything while nothing is typed. */
export function rank<T extends Findable>(items: T[], text: string): T[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return items.map((item) => ({ item, s: score(item, words) })).filter((x) => x.s >= 0).sort((a, b) => a.s - b.s).map((x) => x.item);
}
