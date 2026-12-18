// The Dashboard's agent menu in the top bar, only with two or more agents. It opens when the mouse rests on it and closes when it
// leaves; a click while it is open that way keeps it open. By touch only a tap.
import { ChevronDownIcon } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Menu, MenuGroup, MenuGroupLabel, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/ui/menu";
import { bareName, chooseAgent, shortName, useAgents } from "@/lib/agent";

export function AgentMenu() {
  const { current, offered } = useAgents(), [open, setOpen] = useState(false), byHover = useRef(false), timer = useRef(0), from = useRef<HTMLElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Our own, not the menu's openOnHover: after a click that keeps it open, that one no longer closes when the mouse leaves, and
  // does not open again. A short delay each way: a mouse sweeping past does not open it, the gap to the list does not close it
  const later = (ms: number, to: boolean) => {
    timer.current = window.setTimeout(() => {
      if (to) from.current = document.activeElement as HTMLElement;
      byHover.current = to;
      setOpen(to);
    }, ms);
  };
  const hover = {
    onPointerEnter: (e: PointerEvent) => { if (e.pointerType === "touch") return; clearTimeout(timer.current); if (!open) later(120, true); },
    onPointerLeave: (e: PointerEvent) => { if (e.pointerType === "touch") return; clearTimeout(timer.current); if (open) later(250, false); },
  };
  // A menu that the mouse opened gives the focus back to where it was, not to its button; to nowhere when it was nowhere
  const back = () => (!from.current ? true : from.current === document.body ? false : from.current);
  const closed = (now: boolean) => { if (!now && from.current === document.body) setTimeout(() => (document.activeElement as HTMLElement | null)?.blur()); };
  if (offered.length < 2 || !current) return null;
  const name = shortName(current), bare = bareName(current);
  return (
    <Menu
      open={open} modal={false} onOpenChangeComplete={closed}
      onOpenChange={(next, details) => {
        clearTimeout(timer.current);
        if (!next && details.reason === "trigger-press" && byHover.current) { byHover.current = false; details.cancel(); return; }   // it is already open: stay
        byHover.current = false;
        if (next) from.current = null;
        setOpen(next);
      }}
    >
      <MenuTrigger
        {...hover}
        aria-label={`Choose agent: ${name}`} title={current.label}
        render={<Button variant="outline" size="sm" className="h-6.5 min-w-0 shrink gap-1 rounded-md px-2.25 text-[13px] sm:h-6.5 sm:text-[13px]" />}
      >
        <span className="min-w-0 truncate">{bare === name ? name : <><span className="sm:hidden">{bare}</span><span className="max-sm:hidden">{name}</span></>}</span>
        <ChevronDownIcon />
      </MenuTrigger>
      <MenuPopup {...hover} finalFocus={back} align="end" sideOffset={6} aria-label="Choose agent" className="w-max min-w-55! max-w-80">
        <MenuGroup>
          <MenuGroupLabel>Agent</MenuGroupLabel>
          <MenuRadioGroup value={current.id} onValueChange={(id) => chooseAgent(id as string)}>
            {offered.map((s) => <MenuRadioItem key={s.id} value={s.id} closeOnClick className="cursor-pointer">{s.label}</MenuRadioItem>)}
          </MenuRadioGroup>
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
