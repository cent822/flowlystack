// "Forgot your password?": there is no email reset, so the page says what to type on the computer that runs FlowlyStack.
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";

const DOCKER = "docker exec -it flowlystack-app /usr/local/bin/entrypoint.sh python -m backend.auth reset-password";
const SOURCE = "python3 -m backend.auth reset-password";

const Command = ({ what, children }: { what: string; children: string }) => (
  <div className="grid gap-1">
    <span className="font-medium text-sm">{what}</span>
    <code className="select-all break-words rounded-md border border-(--line) bg-(--card) px-2 py-1.5 font-mono text-[13px] leading-5">{children}</code>
  </div>
);

export function Forgot() {
  const [open, setOpen] = useState(false), id = useId();
  return (
    <div className="grid justify-items-start gap-3">
      <Button type="button" variant="link" size="xs" className="-mx-1 h-auto px-1 text-(--soft)" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>Forgot your password?</Button>
      <div id={id} hidden={!open} className="grid w-full gap-3 rounded-lg bg-(--sunken) p-3 text-sm">
        <p>There is no email reset. On the computer that runs FlowlyStack, open a terminal and run:</p>
        <Command what="In Docker">{DOCKER}</Command>
        <Command what="From source, in the app folder">{SOURCE}</Command>
      </div>
    </div>
  );
}
