import { Minus, Plus } from "lucide-react"
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

/**
 * A number with − and + buttons that can also be typed. Typed values are sent when the field
 * loses focus or Enter is pressed; the arrow keys step. Unless strictMax is set, `max` only stops stepping up, so a value
 * past it can still be typed (a gem levelled past its natural maximum, for example).
 */
function NumberStepper({
  id,
  value,
  min = -Infinity,
  max,
  maxLength = 2,
  decimal = false,
  placeholder,
  onClear,
  onPreview,
  strictMax = false,
  suffix,
  label,
  disabled,
  onCommit,
  className,
}: {
  id?: string
  value: number | null
  min?: number
  max?: number
  maxLength?: number
  decimal?: boolean
  placeholder?: number
  onClear?: () => void
  onPreview?: (draft: string | null) => void
  strictMax?: boolean
  /** Quiet text after the number, such as "/ 20". */
  suffix?: string
  label: string
  disabled?: boolean
  onCommit: (value: number) => void
  className?: string
}) {
  const saved = String(value ?? "")
  const [draft, setDraft] = useState(saved)
  useEffect(() => setDraft(saved), [saved])

  function valid(text: string) {
    const n = Number(text)
    return text !== "" && Number.isFinite(n) && n >= min && (!strictMax || max === undefined || n <= max)
  }
  function reset() {
    setDraft(saved)
    onPreview?.(null)
  }
  function commit() {
    reset()
    if (draft === "" && value !== null) onClear?.()
    else if (valid(draft) && Number(draft) !== value) onCommit(Number(draft))
  }
  function candidate(delta: number) {
    const current = valid(draft) ? Number(draft) : placeholder ?? value ?? 0
    const next = Math.max(min, Number((current + delta).toFixed(maxLength)))
    if (disabled || next === current || String(next).length > maxLength) return null
    if (delta > 0 && max !== undefined && next > max) return null
    return next
  }
  const lower = candidate(-1)
  const higher = candidate(1)
  function step(result: number | null) {
    if (result === null) return
    reset()
    if (result !== value) onCommit(result)
  }

  const stepButton =
    "flex h-full w-6 shrink-0 items-center justify-center text-foreground/75 outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-30"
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
      <button type="button" tabIndex={-1} aria-label={`Lower ${label}`} disabled={lower === null} onMouseDown={e => e.preventDefault()} onClick={() => step(lower)} className={stepButton}>
        <Minus className="size-3" />
      </button>
      <input
        id={id}
        value={draft}
        placeholder={placeholder === undefined && onClear ? "Auto" : placeholder?.toString()}
        inputMode={decimal ? "decimal" : "numeric"}
        maxLength={maxLength}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => {
          const text = e.target.value
          if (min >= 0 && text.startsWith("-")) return
          if (!(decimal ? /^-?\d*\.?\d*$/ : /^-?\d*$/).test(text)) return
          setDraft(text)
          onPreview?.(valid(text) || (text === "" && onClear) ? text : null)
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur()
          if (e.key === "Escape") reset()
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault()
            step(e.key === "ArrowUp" ? higher : lower)
          }
        }}
        className={cn("h-full min-w-0 bg-transparent text-center font-medium tabular-nums outline-none placeholder:text-muted-foreground", maxLength > 2 ? "w-20" : "w-6")}
      />
      {suffix && <span className="shrink-0 pr-0.5 text-xs text-muted-foreground tabular-nums">{suffix}</span>}
      <button type="button" tabIndex={-1} aria-label={`Raise ${label}`} disabled={higher === null} onMouseDown={e => e.preventDefault()} onClick={() => step(higher)} className={stepButton}>
        <Plus className="size-3" />
      </button>
    </div>
  )
}

export { NumberStepper }
