import { useRef } from "react"
import { cn } from "@/lib/utils"

/**
 * A thin, draggable edge between two panes that sets the width of the pane before it. It takes no
 * room of its own: the grab area overlaps the neighbouring border. Arrow keys resize too, and a
 * double-click goes back to `defaultValue`.
 */
function ResizeHandle({
  value,
  min,
  max,
  defaultValue,
  label,
  onChange,
  className,
}: {
  value: number
  min: number
  max: number
  defaultValue: number
  label: string
  onChange: (value: number) => void
  className?: string
}) {
  const drag = useRef<{ x: number; value: number } | null>(null)
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next)))

  return (
    <div className={cn("relative w-0 shrink-0", className)}>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        onPointerDown={(e) => {
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, value }
        }}
        onPointerMove={(e) => {
          if (drag.current) onChange(clamp(drag.current.value + e.clientX - drag.current.x))
        }}
        onPointerUp={(e) => {
          drag.current = null
          e.currentTarget.releasePointerCapture(e.pointerId)
        }}
        onDoubleClick={() => onChange(defaultValue)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault()
            onChange(clamp(value + (e.key === "ArrowRight" ? 16 : -16)))
          }
        }}
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize outline-none transition-colors hover:bg-primary/40 focus-visible:bg-primary/60 active:bg-primary/60"
      />
    </div>
  )
}

export { ResizeHandle }
