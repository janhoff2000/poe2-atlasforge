import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function DataTable({ children, numeric = false, wrapValues = false }: {
  children: ReactNode; numeric?: boolean; wrapValues?: boolean;
}) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className={cn(
        "w-full text-left text-xs tabular-nums [&_th]:font-medium [&_th]:text-muted-foreground [&_tr:hover]:bg-accent/40 [&_td]:px-2 [&_th]:px-2 [&_td]:py-1 [&_th]:py-1",
        numeric && "[&_tr>:not(:first-child)]:text-right [&_th[scope=row]]:w-64",
        numeric && !wrapValues && "[&_td]:whitespace-nowrap",
      )}>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
