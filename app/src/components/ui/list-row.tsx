import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** A clickable row in a list, Linear-style: a title, quieter details after it, and a value at the end. */
function ListRow({
  title,
  detail,
  trailing,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "title"> & {
  title: ReactNode
  detail?: ReactNode
  trailing?: ReactNode
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-9 w-full items-center gap-3 rounded-md px-3 text-left text-[13px] outline-none",
        "transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/60",
        "disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span className="min-w-0 truncate font-medium text-foreground">{title}</span>
      {detail && <span className="min-w-0 flex-1 truncate text-muted-foreground">{detail}</span>}
      {!detail && <span className="flex-1" />}
      {trailing && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{trailing}</span>}
    </button>
  )
}

export { ListRow }
