import { Kbd } from "@/components/ui/kbd";
import { HStack, VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";

export function PasteHint() {
  return (
      <VStack gap="xs" className="w-full">
        <HStack gap="sm">
          <Kbd>Ctrl+C</Kbd>
          <Text variant="footnote" tone="secondary">Copy an item in game or on the trade site</Text>
        </HStack>
        <HStack gap="sm">
          <Kbd>Ctrl+V</Kbd>
          <Text variant="footnote" tone="secondary">Paste it here to add it to your build</Text>
        </HStack>
      </VStack>
  );
}
