// One line of our own notes: **bold**, `code` and [links](https://...), also inside each other, as React elements. Everything else, HTML
// too, is plain text. Only an https link can be opened; any other address (a file of the project, http:, javascript:) is just its words.
import type { ReactNode } from "react";

const PART = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(((?:[^()]|\([^()]*\))*)\)/;

export function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  for (let rest = text; rest; ) {
    const m = PART.exec(rest), key = out.length;
    if (!m) { out.push(rest); break; }
    const [all, bold, code, words, to] = m;
    if (m.index) out.push(rest.slice(0, m.index));
    if (bold) out.push(<strong key={key} className="font-semibold">{inline(bold)}</strong>);
    else if (code) out.push(<code key={key} className="rounded-sm bg-(--sunken) box-decoration-clone px-1 py-0.5 font-mono text-sm">{code}</code>);
    else if (/^https:\/\/\S+$/.test(to)) out.push(<a key={key} href={to} target="_blank" rel="noopener noreferrer" className="rounded-sm text-(--link) underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2">{inline(words)}</a>);
    else out.push(...inline(words));
    rest = rest.slice(m.index + all.length);
  }
  return out;
}
