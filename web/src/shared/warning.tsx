// An amber strip with an icon: something to know before going on. Red is only for errors and deleting.
import { TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";

export const Warning = ({ children }: { children: ReactNode }) => (
  <p role="status" className="flex items-start gap-2 rounded-lg bg-(--warn-bg) px-3.5 py-2.5 font-medium text-(--warn) text-sm">
    <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
  </p>
);
