// A search result with its matches marked. The server puts one marker character before a match and another after it; everything is text.
import { Fragment } from "react";

export function Marked({ text }: { text: string }) {
  return text.split("\uE000").map((part, i) => {
    if (!i) return part;
    const [hit, ...rest] = part.split("\uE001");
    return <Fragment key={i}><mark className="rounded-sm bg-(--link-bg) text-(--text)">{hit}</mark>{rest.join("")}</Fragment>;
  });
}
