import { VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";

export function SummaryStat({ label, value, subdued = false }: { label: string; value: string | number; subdued?: boolean }) {
  return <VStack gap="xs">
    <Text variant="footnote" tone="secondary">{label}</Text>
    <Text variant="subheadline" weight={subdued ? "regular" : "medium"}
      className={subdued ? "tabular-nums text-foreground/90" : "tabular-nums"}>{value}</Text>
  </VStack>;
}
