// A small card for one thing in a list of a few (a connection, a token, an entry): its name with chips, what is known about it, its buttons.
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

export const ItemCards = (props: ComponentProps<"ul">) => <ul className="grid gap-3" {...props} />;

/** `nameId`: for the buttons' aria-describedby, so each one says whose it is. */
export function ItemCard({ nameId, name, chips, buttons, children, ...li }: Omit<ComponentProps<"li">, "name"> & { nameId: string; name: ReactNode; chips: string[]; buttons: ReactNode }) {
  return (
    <li className="grid gap-2 rounded-xl border p-4" {...li}>
      <div className="flex flex-wrap items-center gap-2">
        <strong id={nameId} className="min-w-0 font-medium text-[15px] [overflow-wrap:anywhere]">{name}</strong>
        {chips.map((c) => <Badge key={c} data-tone="plain">{c}</Badge>)}
      </div>
      {children}
      <div className="flex flex-wrap gap-2">{buttons}</div>
    </li>
  );
}

export const CodeLine = ({ children }: { children: ReactNode }) => <code className="justify-self-start rounded-md bg-(--sunken) px-2 py-0.5 font-mono text-sm [overflow-wrap:anywhere]">{children}</code>;
