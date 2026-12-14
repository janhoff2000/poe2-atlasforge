import { ShortcutHint } from "@/components/ui/kbd";
import { VStack } from "@/components/ui/layout";

export function PasteHint() {
  return (
    <VStack gap="xs" className="w-full">
      <ShortcutHint keys="Ctrl+C">Copy an item in game or on the trade site</ShortcutHint>
      <ShortcutHint keys="Ctrl+V">Paste it here to add it to your build</ShortcutHint>
    </VStack>
  );
}
