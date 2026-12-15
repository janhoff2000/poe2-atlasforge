import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { SkillGemIllustration } from "./SkillOrb";

export function EmptySkills({ description, onAdd, compact = false }: {
  description: string;
  onAdd: () => void;
  compact?: boolean;
}) {
  return (
    <VStack fill={compact} gap={compact ? "md" : "lg"} align="center" justify="center"
      padding={compact ? "lg" : "none"}
      className={compact ? "rounded-lg border bg-background/40" : "min-h-[86cqh]"}>
      <SkillGemIllustration />
      <VStack gap="xs" align="center" className="max-w-72">
        <Text variant={compact ? "headline" : "title3"} as={compact ? "h3" : "h2"} align="center">
          Add your first skill
        </Text>
        <Text variant="subheadline" tone="secondary" align="center">{description}</Text>
      </VStack>
      <Button onClick={onAdd}><Plus />New skill</Button>
    </VStack>
  );
}
