import { HelpTooltip } from "./tooltip"
import { cn } from "@/lib/utils"

/** A row of options where exactly one is chosen, drawn as one control. */
function SegmentedControl({
  label,
  options,
  optionHint,
  value,
  onChange,
  stretch = false,
  wrap = false,
  className,
}: {
  label: string
  options: string[]
  optionHint?: (option: string) => string | undefined
  value: number
  onChange: (value: number) => void
  stretch?: boolean
  wrap?: boolean
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex items-center gap-0.5 rounded-md border border-input bg-input/30 p-0.5", wrap ? "max-w-full flex-wrap" : "h-7", stretch && "w-full", className)}>
      {options.map((option, i) => (
        <HelpTooltip key={i} hint={optionHint?.(option)} side="bottom">
          <button
            type="button"
            role="radio"
            aria-checked={i === value}
            onClick={() => i !== value && onChange(i)}
            className={cn(
              "rounded-sm px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
              wrap ? "min-h-6 min-w-0 grow py-1 [overflow-wrap:anywhere]" : "h-full",
              stretch && "flex-1 px-1",
              wrap && stretch && "basis-24",
              i === value ? "bg-accent text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {option}
          </button>
        </HelpTooltip>
      ))}
    </div>
  )
}

export { SegmentedControl }
