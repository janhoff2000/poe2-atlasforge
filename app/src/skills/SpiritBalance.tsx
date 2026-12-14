import { HStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Skills } from "@/engine";

export function SpiritBalance({ spirit }: { spirit: Skills["spirit"] }) {
  const { reserved, total, remaining } = spirit;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <HStack
          fill gap="sm" justify="between"
          role="group" tabIndex={0}
          aria-label={`Spirit, ${reserved} reserved out of ${total}`}
          className="cursor-help rounded-sm tabular-nums focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Text variant="subheadline" weight="medium">Spirit</Text>
          <Text variant="subheadline" weight="medium" className={remaining < 0 ? "text-loss" : undefined}>
            {reserved} / {total}
          </Text>
        </HStack>
      </TooltipTrigger>
      <TooltipContent>
        {reserved} reserved · {remaining < 0 ? `${Math.abs(remaining)} over budget` : `${remaining} free`}
      </TooltipContent>
    </Tooltip>
  );
}
