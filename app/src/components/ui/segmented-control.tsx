import { cn } from "@/lib/utils"

/** A row of options where exactly one is chosen, drawn as one control. */
function SegmentedControl({
  label,
  options,
  value,
  onChange,
  stretch = false,
  className,
}: {
  label: string
  options: string[]
  value: number
  onChange: (value: number) => void
  stretch?: boolean
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex h-7 items-center gap-0.5 rounded-md border border-input bg-input/30 p-0.5", stretch && "w-full", className)}>
      {options.map((option, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={i === value}
          onClick={() => i !== value && onChange(i)}
          className={cn(
            "h-full rounded-sm px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
            stretch && "flex-1 px-1",
            i === value ? "bg-accent text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {option}
        </button>
      ))}
    </div>
  )
}

export { SegmentedControl }
