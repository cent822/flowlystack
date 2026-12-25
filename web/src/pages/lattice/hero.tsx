// The heading: the title (the lead sentence is for screen readers only, to give the picture room, as in the released app) and the numbers at the right, computed from what is drawn.
import { PageHead } from "@/shared/page";

export function Hero({ items, links, entities = 0 }: { items?: number; links?: number; entities?: number }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="min-w-0 flex-1 basis-96">
        <PageHead title="Lattice" />
        <p className="sr-only">Your prompts, Studio prompts and documents, and how they connect.</p>
      </div>
      {items !== undefined && links !== undefined && (
        <dl data-numbers="" className="ml-auto flex max-w-full min-w-0 flex-none flex-wrap gap-x-6 gap-y-2 max-sm:ml-0">
          {([[items, "items shown"], ...(entities ? [[entities, "entities"]] : []), [links, "connections"]] as [number, string][]).map(([value, label]) => (
            <div key={label} className="grid min-w-0">
              <dd className="num order-1 font-semibold text-[22px] leading-tight">{value.toLocaleString("en-US")}</dd>
              <dt className="small order-2">{label}</dt>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
