import { ChevronRight } from "lucide-react"
import { useId, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/** A titled section that folds open and shut with a row-wide button. */
function Disclosure({
  title,
  open,
  onOpenChange,
  children,
  className,
}: {
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn("flex flex-col", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onOpenChange(!open)}
        className="flex h-10 w-full shrink-0 cursor-pointer items-center gap-2 px-4 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:bg-accent/60"
      >
        <ChevronRight className={cn("size-4 shrink-0 transition-transform", open && "rotate-90")} aria-hidden />
        {title}
      </button>
      {open && <div id={id}>{children}</div>}
    </div>
  )
}

export { Disclosure }
