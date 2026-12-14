import { TriangleAlert } from "lucide-react";
import { HStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";

export function SkillUnavailable({ reason }: { reason: string }) {
  return (
    <HStack gap="xs" align="start" className="text-loss">
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
      <Text variant="caption1">Skill unavailable. {reason}</Text>
    </HStack>
  );
}
