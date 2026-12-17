import { CircleHelp, type LucideIcon } from "lucide-react";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Text } from "./text";
import { HelpTooltip, TooltipProvider } from "./tooltip";

export function HelpButton({ label, hint, icon: Icon = CircleHelp }: {
  label: string;
  hint: string;
  icon?: LucideIcon;
}) {
  return <Popover>
    <TooltipProvider disableHoverableContent>
      <HelpTooltip hint={hint} side="bottom">
        <PopoverTrigger asChild>
          <Button size="icon-xs" variant="ghost" className="text-muted-foreground" aria-label={`Help for ${label}`}><Icon /></Button>
        </PopoverTrigger>
      </HelpTooltip>
    </TooltipProvider>
    <PopoverContent className="w-72" align="start">
      <Text variant="subheadline">{hint}</Text>
    </PopoverContent>
  </Popover>;
}
