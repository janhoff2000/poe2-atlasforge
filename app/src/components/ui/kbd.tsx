import { cn } from "cn"
import { HStack } from "./layout"
import { Text } from "./text"

function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "pointer-events-none inline-flex h-5 w-fit min-w-5 items-center justify-center gap-1 rounded-sm bg-foreground/9 px-1 font-sans text-xs font-medium text-foreground/85 ring-1 ring-foreground/7 ring-inset select-none [&_svg:not([class*='size-'])]:size-3",
        className
      )}
      {...props}
    />
  )
}

function KbdGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <kbd
      data-slot="kbd-group"
      className={cn("inline-flex items-center gap-1", className)}
      {...props}
    />
  )
}

function ShortcutHint({ keys, children }: { keys: string | readonly string[]; children: string }) {
  return (
    <HStack gap="sm">
      {typeof keys === "string" ? (
        <Kbd>{keys}</Kbd>
      ) : (
        <KbdGroup>
          {keys.map((key) => <Kbd key={key}>{key}</Kbd>)}
        </KbdGroup>
      )}
      <Text variant="footnote" tone="secondary">{children}</Text>
    </HStack>
  )
}

export { Kbd, KbdGroup, ShortcutHint }
