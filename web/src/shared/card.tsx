// A card, and what stands in it until its answer is there: loading, not available (with the server's reason), could not be loaded with
// Try again, or the content. Each card loads apart, so one failed answer never empties the page.
import { type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** What a route answers when the chosen agent cannot feed it. Not an error: there is nothing to try again. */
export type Na = { na: true; reason: string };
export const isNa = (x: unknown): x is Na => !!x && (x as Na).na === true;

export function Card({ title, line, titleRef, children }: { title: string; line?: ReactNode; titleRef?: Ref<HTMLHeadingElement>; children: ReactNode }) {
  return (
    <section className="panel grid min-w-0 content-start gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 ref={titleRef} tabIndex={-1} className="font-semibold text-[17px] leading-[1.35]">{title}</h2>
        {line && <p className="small num">{line}</p>}
      </div>
      {children}
    </section>
  );
}

type Asked<T> = { data: T | Na | undefined; errorUpdateCount: number; refetch: () => Promise<{ isError: boolean }> };

/** `failed`: "The sessions could not be loaded." `after`: where the focus goes when Try again has helped and its button is gone.
 *  A failed refresh keeps what is there. */
export function Loaded<T>({ q, failed, after, children }: { q: Asked<T>; failed: string; after: () => HTMLElement | null; children: (data: T) => ReactNode }) {
  const [asking, setAsking] = useState(false), button = useRef<HTMLButtonElement>(null);
  if (q.data !== undefined) return isNa(q.data) ? <p className="hint">N/A · {q.data.reason}</p> : children(q.data);
  if (!q.errorUpdateCount) return <Wait />;   // not the query's own status: that goes back to "loading" at every new try
  const again = async () => {
    setAsking(true);
    const { isError } = await q.refetch();
    setAsking(false);
    requestAnimationFrame(() => (isError ? button.current : after())?.focus({ preventScroll: true }));
  };
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p className="hint">{failed}</p>
      <Button ref={button} variant="outline" size="sm" loading={asking} onClick={again}>Try again</Button>
    </div>
  );
}

/** "Loading", only when it takes longer than a moment. */
function Wait() {
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 400); return () => clearTimeout(t); }, []);
  return <p role="status" className="hint min-h-5">{late && "Loading"}</p>;
}
