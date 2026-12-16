import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** A clickable row in a list, Linear-style: a title, quieter details after it, and a value at the end. */
function ListRow({
  title,
  detail,
  subtitle,
  wrapTitle = false,
  wrapSubtitle = false,
  leading,
  trailing,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "title"> & {
  title: ReactNode
  detail?: ReactNode
  /** A second, quieter line under the title; the row grows to fit it. */
  subtitle?: ReactNode
  wrapTitle?: boolean
  wrapSubtitle?: boolean
  /** An icon or picture before the title. */
  leading?: ReactNode
  trailing?: ReactNode
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full items-center gap-3 rounded-md px-3 text-left text-[13px] outline-none",
        subtitle ? "min-h-9 py-1.5" : "h-9",
        "transition-colors hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/60",
        "disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    >
      {leading && <span className="flex shrink-0">{leading}</span>}
      {subtitle ? (
        <span className="flex min-w-0 flex-col">
          <span className={cn("font-medium text-foreground", wrapTitle ? "whitespace-normal break-words" : "truncate")}>{title}</span>
          <span className={cn("text-xs text-muted-foreground", wrapSubtitle ? "whitespace-normal break-words" : "truncate")}>{subtitle}</span>
        </span>
      ) : (
        <span className="min-w-0 truncate font-medium text-foreground">{title}</span>
      )}
      {detail && <span className="min-w-0 flex-1 truncate text-muted-foreground">{detail}</span>}
      {!detail && <span className="flex-1" />}
      {trailing && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{trailing}</span>}
    </button>
  )
}

export { ListRow }
