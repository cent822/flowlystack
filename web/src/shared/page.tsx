// What every page starts with: its heading, and one sentence while its content is loading, empty or could not be loaded.
import { type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** `titleRef`: for a page that puts the focus on its title when nothing else is left to hold it. `beside`: a small state next to the title. */
export function PageHead({ title, titleRef, beside, children }: { title: string; titleRef?: Ref<HTMLHeadingElement>; beside?: ReactNode; children?: ReactNode }) {
  const heading = <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="justify-self-start font-semibold text-[28px] leading-[1.2] tracking-[-0.01em]">{title}</h1>;
  return (
    <div className="grid gap-1.5">
      {beside === undefined ? heading : <div className="flex flex-wrap items-center gap-x-3 gap-y-1">{heading}{beside}</div>}
      {children && <p className="max-w-6xl font-[450] text-(--soft)">{children}</p>}
    </div>
  );
}

const box = "panel grid justify-items-start gap-3 p-4";
export const Empty = ({ children }: { children: ReactNode }) => <div className={box}><p className="font-[450] text-(--soft)">{children}</p></div>;

/** Shown only when it takes longer than a moment, so a quick answer does not flicker. */
export function Loading() {
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 400); return () => clearTimeout(t); }, []);
  return <div role="status">{late && <Empty>Loading</Empty>}</div>;
}

/** Keep it on the page while `retry` runs: the button shows that it is working, and has the focus again when that did not help. */
export function Failed({ children, retry }: { children: ReactNode; retry: () => unknown }) {
  const [busy, setBusy] = useState(false), button = useRef<HTMLButtonElement>(null);
  const go = async () => {
    setBusy(true);
    await retry();
    setBusy(false);
    requestAnimationFrame(() => button.current?.focus());
  };
  return (
    <div className={box} role="alert">
      <p className="font-[450]">{children}</p>
      <Button ref={button} variant="outline" loading={busy} onClick={go}>Try again</Button>
    </div>
  );
}
