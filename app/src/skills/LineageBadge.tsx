import { Badge } from "@/components/ui/badge";
import { HelpTooltip } from "@/components/ui/tooltip";

export const lineageColor = "color-mix(in srgb, #af6025 75%, white)";
export const lineageHelp = "Lineage supports are special drops that can change how a skill works. You can socket only one copy of each across your build.";

export function LineageBadge({ standalone = false }: { standalone?: boolean }) {
  return (
    <HelpTooltip hint={standalone ? lineageHelp : undefined} side="bottom">
      <Badge variant="outline" className="rounded-sm border-[#af6025]/45 bg-[#af6025]/10" style={{ color: lineageColor }}>
        Lineage
      </Badge>
    </HelpTooltip>
  );
}
