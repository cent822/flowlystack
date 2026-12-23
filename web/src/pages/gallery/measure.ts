// The width of a text in Figtree, as the charts draw it. Right only once the font has loaded: a layout made before that is made with another font's widths.
import { useEffect, useState } from "react";

let ctx: CanvasRenderingContext2D | null = null;
export function textWidth(text: string, size: number, weight = 600) {
  ctx ??= document.createElement("canvas").getContext("2d")!;
  ctx.font = `${weight} ${size}px Figtree`;
  return ctx.measureText(text).width;
}

/** The text cut with "…" until it is at most `max` pixels wide. */
export function fit(text: string, max: number, size = 12, weight = 500) {
  if (textWidth(text, size, weight) <= max) return text;
  let n = text.length;
  while (n > 1 && textWidth(text.slice(0, n) + "…", size, weight) > max) n--;
  return text.slice(0, n) + "…";
}

/** True once Figtree (both weights the charts use) is ready; the cloud, the packing and the map names are laid out only then. */
export function useFontReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    const done = () => { if (on) setReady(true); };
    Promise.all([document.fonts.load("500 12px Figtree"), document.fonts.load("600 12px Figtree")]).then(() => document.fonts.ready).then(done, done);
    return () => { on = false; };
  }, []);
  return ready;
}
