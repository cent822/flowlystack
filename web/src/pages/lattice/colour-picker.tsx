// The colour picker of Edit kinds and Edit colours (step 5b, Q2): our own, because CossUI has no colour picker and the browser's own popup cannot be styled. A chip (a button) opens a CossUI
// Popover with a square for saturation and brightness, a hue bar, a hex field, twelve swatches for the mode and, where the browser has one, an eyedropper. The board and the chip follow live
// (`onInput`); the colour is SAVED when the picker closes with a different colour (`onChange`): Esc, Enter in the hex field, a click outside, or the dialog closing. Esc closes only the picker.
// Arrow keys move on the square and the bar (Shift: a bigger step). Focus goes back to the chip when it closes (L8-R28). Today's words and keys: ../frontend/js/lattice/colour-picker.js.
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { HEX, SURFACE, clamp, hexToHsv, hsvToHex } from "./colour-maths";
import { Mark } from "./legend";
import type { Shape } from "./colours";

/** Twelve starting points per mode (Theme 02's chart colours and four neutrals and signals); the user is never limited to them. */
export const SWATCH = {
  light: ["#007E9C", "#E8571F", "#4A6FB5", "#BF8014", "#8A5A9E", "#4F8A4C", "#8E2C5A", "#6B4F2A", "#00203F", "#4F4F4F", "#BF2E21", "#1F7A4D"],
  dark: ["#1698B0", "#E8622E", "#6288D0", "#C08A2A", "#A374B8", "#5E9E5A", "#F291A5", "#B08A5A", "#F9FAFB", "#A3A9BD", "#F0786C", "#6CC995"],
};

const ring = "pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-(--card) shadow-[0_0_0_1.5px_var(--text)]";

function Body({ start, mode, onInput, onEnter }: { start: string; mode: "light" | "dark"; onInput: (hex: string) => void; onEnter: () => void }) {
  const init = hexToHsv(start), [hsv, setHsv] = useState<[number, number, number]>(init), [hex, setHex] = useState(start.toLowerCase());
  const [h, s, v] = hsv, cur = hsvToHex(h, s, v);
  const sv = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null);
  const move = (next: [number, number, number]) => { setHsv(next); const c = hsvToHex(...next); setHex(c); onInput(c); };
  const pick = (c: string) => { setHsv(hexToHsv(c)); setHex(c.toLowerCase()); onInput(c.toLowerCase()); };
  const drag = (el: React.RefObject<HTMLDivElement | null>, at: (x: number, y: number) => [number, number, number]) => ({
    onPointerDown: (e: React.PointerEvent) => { const r = el.current!.getBoundingClientRect(); e.currentTarget.setPointerCapture(e.pointerId); (e.currentTarget as HTMLElement).focus({ preventScroll: true }); e.preventDefault(); move(at(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height))); },
    onPointerMove: (e: React.PointerEvent) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = el.current!.getBoundingClientRect(); move(at(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height))); },
  });
  const step = (e: React.KeyboardEvent) => (e.shiftKey ? 0.1 : 0.02);
  const eye = typeof window !== "undefined" && "EyeDropper" in window;
  return (
    <div className="grid w-60 gap-3" data-picker="" role="group" aria-label={`${mode === "dark" ? "Dark" : "Light"} mode colour`}>
      <div
        ref={sv} tabIndex={0} role="slider" aria-label="Saturation and brightness (arrow keys)" aria-valuetext={`Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`} aria-valuenow={Math.round(s * 100)} data-picker-sv=""
        className="relative h-32 w-full cursor-crosshair touch-none rounded-md border outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus)"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hsvToHex(h, 1, 1)})` }}
        {...drag(sv, (x, y) => [h, x, 1 - y])}
        onKeyDown={(e) => {
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          const d = step(e);
          move([h, clamp(s + (e.key === "ArrowRight" ? d : e.key === "ArrowLeft" ? -d : 0)), clamp(v + (e.key === "ArrowUp" ? d : e.key === "ArrowDown" ? -d : 0))]);
        }}
      ><i className={ring} style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%` }} /></div>
      <div
        ref={bar} tabIndex={0} role="slider" aria-label="Hue (arrow keys)" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(h)} data-picker-hue=""
        className="relative h-3 w-full cursor-pointer touch-none rounded-full border outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus)"
        style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
        {...drag(bar, (x) => [x * 359.99, s, v])}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          move([clamp(h + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 20 : 3), 0, 359.99), s, v]);
        }}
      ><i className={ring} style={{ left: `${(h / 360) * 100}%`, top: "50%" }} /></div>
      <div className="flex items-center gap-2">
        <span className="size-7 shrink-0 rounded-md border" style={{ background: cur }} aria-hidden="true" />
        <Input
          nativeInput size="sm" aria-label="Hex colour" maxLength={7} spellCheck={false} value={hex} data-picker-hex=""
          onChange={(e) => { const t = e.target.value.trim(); setHex(t); if (HEX.test(t)) { setHsv(hexToHsv(t)); onInput(t.toLowerCase()); } }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); onEnter(); } }}
        />
        {eye && <Button type="button" variant="outline" size="xs" onClick={() => new (window as unknown as { EyeDropper: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper().open().then((r) => pick(r.sRGBHex), () => {})}>Screen</Button>}
      </div>
      <div className="grid grid-cols-6 gap-1.5" data-picker-swatches="">
        {SWATCH[mode].map((c) => <button key={c} type="button" data-swatch={c} aria-label={c} title={c} onClick={() => pick(c)} className="size-7 cursor-pointer rounded-md border outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus)" style={{ background: c }} />)}
      </div>
    </div>
  );
}

/** A chip that shows a colour on the surface of its mode and opens the picker. `onInput(hex)` runs while the colour moves, `onChange(hex)` once when the picker closes with a different colour. */
export function ColourChip({ value, mode, label, shape, onInput, onChange, data }: {
  value: string; mode: "light" | "dark"; label: string; shape: Shape; onInput?: (hex: string) => void; onChange?: (hex: string) => void; data?: Record<string, string>;
}) {
  const [open, setOpen] = useState(false), start = useRef(value), cur = useRef(value), on = useRef(false), save = useRef(onChange);
  save.current = onChange;
  const finish = () => { if (on.current) { on.current = false; if (cur.current.toLowerCase() !== start.current.toLowerCase()) save.current?.(cur.current); } };
  useEffect(() => finish, []);   // the dialog closed with the picker open: that is what saves the last colour
  const change = (o: boolean) => { if (o) { start.current = cur.current = value; on.current = true; } else finish(); setOpen(o); };
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger
        type="button" aria-label={label} title={mode === "light" ? "Colour in light mode" : "Colour in dark mode"} data-chip={mode} data-value={value} {...data}
        className={cn("grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border border-(--line-strong) outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus)")}
        style={{ background: SURFACE[mode] }}
      ><Mark shape={shape} colour={value} /></PopoverTrigger>
      <PopoverPopup align="start" className="[--viewport-inline-padding:--spacing(3)]" aria-label={label}>
        <Body start={value} mode={mode} onInput={(c) => { cur.current = c; onInput?.(c); }} onEnter={() => change(false)} />
      </PopoverPopup>
    </Popover>
  );
}
