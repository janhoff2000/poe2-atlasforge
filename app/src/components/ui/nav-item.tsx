import type { ComponentType, ReactNode } from "react"
import { cn } from "@/lib/utils"

/** A row in the app sidebar, Linear-style: quiet until hovered, a lifted surface when current. */
function NavItem({
  icon: Icon,
  children,
  active = false,
  trailing,
  className,
  ...props
}: React.ComponentProps<"button"> & {
  icon: ComponentType<{ className?: string }>
  active?: boolean
  /** Shown at the end of the row, for a shortcut or a count. */
  trailing?: ReactNode
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] font-medium outline-none",
        "text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
        "focus-visible:ring-2 focus-visible:ring-ring/60",
        "disabled:pointer-events-none disabled:opacity-40",
        active && "bg-sidebar-accent text-sidebar-accent-foreground",
        className
      )}
      {...props}
    >
      <Icon className={cn("size-4 shrink-0", active ? "text-foreground" : "text-muted-foreground")} />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {trailing}
    </button>
  )
}

export { NavItem }
