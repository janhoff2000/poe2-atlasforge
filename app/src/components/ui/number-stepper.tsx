import { Minus, Plus } from "lucide-react"
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

/**
 * A whole number with − and + buttons that can also be typed. Typed values are sent when the field
 * loses focus or Enter is pressed; the arrow keys step. Unless strictMax is set, `max` only stops stepping up, so a value
 * past it can still be typed (a gem levelled past its natural maximum, for example).
 */
function NumberStepper({
  value,
  min,
  max,
  strictMax = false,
  suffix,
  label,
  disabled,
  onCommit,
  className,
}: {
  value: number
  min: number
  max?: number
  strictMax?: boolean
  /** Quiet text after the number, such as "/ 20". */
  suffix?: string
  label: string
  disabled?: boolean
  onCommit: (value: number) => void
  className?: string
}) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])

  const canLower = !disabled && value > min
  const canRaise = !disabled && (max === undefined || value < max) && value < 99
  const step = (delta: number) => {
    if (delta < 0 ? canLower : canRaise) onCommit(value + delta)
  }
  function commit() {
    const parsed = Number.parseInt(draft, 10)
    if (Number.isNaN(parsed) || parsed < min || (strictMax && max !== undefined && parsed > max)) setDraft(String(value))
    else if (parsed !== value) onCommit(parsed)
  }

  const stepButton =
    "flex h-full w-6 shrink-0 items-center justify-center text-muted-foreground outline-none transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:bg-accent/60 disabled:pointer-events-none disabled:opacity-30"
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex h-7 shrink-0 items-center overflow-hidden rounded-md border border-input bg-input/30 text-sm",
        "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        disabled && "opacity-50",
        className
      )}
    >
      <button type="button" tabIndex={-1} aria-label={`Lower ${label}`} disabled={!canLower} onClick={() => step(-1)} className={stepButton}>
        <Minus className="size-3" />
      </button>
      <input
        value={draft}
        inputMode="numeric"
        maxLength={2}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur()
          if (e.key === "Escape") setDraft(String(value))
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault()
            step(e.key === "ArrowUp" ? 1 : -1)
          }
        }}
        className="h-full w-6 min-w-0 bg-transparent text-center font-medium tabular-nums outline-none"
      />
      {suffix && <span className="shrink-0 pr-0.5 text-xs text-muted-foreground tabular-nums">{suffix}</span>}
      <button type="button" tabIndex={-1} aria-label={`Raise ${label}`} disabled={!canRaise} onClick={() => step(1)} className={stepButton}>
        <Plus className="size-3" />
      </button>
    </div>
  )
}

export { NumberStepper }
