// What goes under the update toast's sentence: where to run the two commands, the commands, and Copy (both lines). Spans and code only: CossUI
// puts this in a paragraph. The words and the lines come from lib/notices-rules.ts, never from the server's answer.
import { CopyButton } from "@/shared/copy-button";

export function UpdateBody({ hint, lines }: { hint: string; lines: string[] }) {
  return (
    <span className="mt-1 grid gap-1.5">
      <span className="hint font-normal">{hint}</span>
      <span className="flex items-start gap-2">
        <code data-update-commands="" className="min-w-0 flex-1 whitespace-pre-wrap rounded-md bg-(--sunken) px-2 py-1 font-mono text-[13px] leading-[1.5] text-(--text) [overflow-wrap:anywhere]">{lines.join("\n")}</code>
        <CopyButton text={lines.join("\n")} className="h-6.5 min-h-0 shrink-0 sm:h-6.5" />
      </span>
    </span>
  );
}
