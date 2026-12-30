// The two small parts every group of the controls card is made of: a heading, and a row with a checkbox (shared by controls.tsx and entity-controls.tsx).
import type { ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";

export const Head = ({ children }: { children: ReactNode }) => <h3 className="font-semibold text-[15px] leading-[1.35]">{children}</h3>;
/** One row: a checkbox, what it is and (at the right) a number. The whole row is the label. */
export function Row({ checked, onChange, mark, children, count, data, disabled }: { checked: boolean; onChange: (on: boolean) => void; mark?: ReactNode; children: ReactNode; count?: number; data: Record<string, string>; disabled?: boolean }) {
  return (
    <label className={`flex min-w-0 items-center gap-2 py-0.5 font-medium text-[14px] leading-[1.35] ${disabled ? "cursor-default opacity-60" : "cursor-pointer"}`}>
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(!!v)} {...data} />
      {mark}{children}
      {count !== undefined && <span className="small num ms-auto shrink-0 ps-2">{count.toLocaleString("en-US")}</span>}
    </label>
  );
}

