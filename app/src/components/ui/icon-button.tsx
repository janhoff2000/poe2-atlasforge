import { ShortcutHint } from "./kbd"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** A small ghost button that shows only an icon, named by its tooltip and, when it has one, its shortcut. */
function IconButton({
  label,
  shortcut,
  disabled,
  onClick,
  children,
}: {
  label: string
  shortcut?: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} disabled={disabled} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {shortcut ? <ShortcutHint keys={shortcut}>{label}</ShortcutHint> : label}
      </TooltipContent>
    </Tooltip>
  )
}

export { IconButton }
