// A small, safe Markdown preview, the released app's renderer returning React elements: there is no HTML string anywhere, so nothing from a
// file can become HTML. Only these parts are ever made: headings, emphasis, code, lists, tables, quotes, lines, and http(s) links.
import { Fragment, type ReactNode } from "react";

const MARK = /\u0000(\d+)\u0000/;

/** Each construct is put aside and a mark stands in its place, in this order: code, links, strong, emphasis. So a link or code inside a
 *  strong part works, and what is inside code stays as it is. */
function inline(source: string): ReactNode {
  const made: ReactNode[] = [];
  const open = (text: string): ReactNode => text.split(MARK).map((part, i) => <Fragment key={i}>{i % 2 ? made[Number(part)] : part}</Fragment>);
  const aside = (node: ReactNode) => `\u0000${made.push(node) - 1}\u0000`;
  const emphasis = (text: string) => text.replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=$|[\s).,;:!?])/g, (_, before, inside) => before + aside(<em>{open(inside)}</em>));
  const strong = (text: string) => text.replace(/\*\*([^*]+)\*\*/g, (_, inside) => aside(<strong>{open(inside)}</strong>));
  let text = source.replace(/\u0000/g, "").replace(/`([^`]+)`/g, (_, code) => aside(<code>{code}</code>));
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => aside(<a href={url} target="_blank" rel="noopener noreferrer">{open(emphasis(strong(label)))}</a>));
  return open(emphasis(strong(text)));
}

const ITEM = /^\s*([-*+]|\d+[.)])\s+(.*)$/;
const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

function blocks(source: string) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n"), out: ReactNode[] = [];
  let i = 0;
  const add = (node: (key: number) => ReactNode) => out.push(node(out.length));
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
      i++;
      add((key) => <pre key={key}><code>{code.join("\n")}</code></pre>);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const H = `h${heading[1].length}` as "h1";
      add((key) => <H key={key}>{inline(heading[2])}</H>);
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { add((key) => <hr key={key} />); i++; continue; }
    if (/^\s*\|/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || "")) {
      const head = cells(line), rows: string[][] = [];
      i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
      add((key) => (
        <div key={key} data-table="">
          <table>
            <thead><tr>{head.map((c, n) => <th key={n}>{inline(c)}</th>)}</tr></thead>
            <tbody>{rows.map((r, m) => <tr key={m}>{r.map((c, n) => <td key={n}>{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ));
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ""));
      add((key) => <blockquote key={key}>{inline(quote.join(" "))}</blockquote>);
      continue;
    }
    const first = ITEM.exec(line);
    if (first) {
      const ordered = /\d/.test(first[1]), items: string[] = [];
      while (i < lines.length) {
        const m = ITEM.exec(lines[i]);
        if (m && /\d/.test(m[1]) === ordered) { items.push(m[2]); i++; }
        else if (m || !/^\s{2,}\S/.test(lines[i])) break;   // an indented line continues the item above
        else items[items.length - 1] += " " + lines[i++].trim();
      }
      const L = ordered ? "ol" : "ul";
      add((key) => <L key={key}>{items.map((t, n) => <li key={n}>{inline(t)}</li>)}</L>);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const words: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(```|#{1,6}\s|>|([-*+]|\d+[.)])\s)/.test(lines[i]) && !/^\s*\|/.test(lines[i])) words.push(lines[i++].trim());
    if (!words.length) words.push(lines[i++].trim());   // a line that starts like a block but is not one: never loop
    add((key) => <p key={key}>{inline(words.join(" "))}</p>);
  }
  return out;
}

export const Markdown = ({ text }: { text: string }) => <div className="md">{blocks(text)}</div>;
