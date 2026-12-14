import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function DataTable({ children, numeric = false, wrapValues = false, headings, splitAt, labelWidth }: {
  children: ReactNode; numeric?: boolean; wrapValues?: boolean; headings?: string[];
  splitAt?: number; labelWidth?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  const canSplit = !!splitAt;
  useEffect(() => {
    if (!canSplit || !container.current) return;
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 1520));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [canSplit]);
  const rows = wide && splitAt ? Children.toArray(children) : null;
  const columns = rows ? [rows.slice(0, splitAt), rows.slice(splitAt)] : [children];
  return (
    <div ref={container} className={cn("min-w-0 overflow-x-auto", headings && "min-h-0 flex-1 overflow-y-auto [color-scheme:dark]",
      rows && "grid grid-cols-2 items-start gap-4 bg-border/20")}>
      {columns.map((column, i) => <table key={i} className={cn(
        "w-full text-left text-xs tabular-nums [&_th]:font-medium [&_th]:text-muted-foreground [&_tr:hover]:bg-accent/40 [&_td]:px-2 [&_th]:px-2 [&_td]:py-1 [&_th]:py-1",
        headings && "table-fixed bg-card text-[13px] [&_td]:px-3 [&_td]:py-1.5 [&_th]:px-3 [&_th]:py-2 [&_tr]:border-b [&_tr]:border-border/50 [&_td]:break-words",
        numeric && "[&_tr>:not(:first-child)]:text-right [&_th[scope=row]]:w-64",
        numeric && !wrapValues && "[&_td]:whitespace-nowrap",
      )}>
        {headings && <thead className="sticky top-0 z-10 bg-muted">
          <tr>{headings.map((label, index) => <th key={index} scope="col" title={label} style={{ width: index === 0 ? labelWidth : undefined }} className="truncate">{label}</th>)}</tr>
        </thead>}
        <tbody>{column}</tbody>
      </table>)}
    </div>
  );
}
