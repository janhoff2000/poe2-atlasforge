import { ClipboardPaste } from "lucide-react";
import { useEffect, useState } from "react";
import { CenteredPage } from "@/CenteredPage";
import { Button } from "@/components/ui/button";
import { HStack, VStack } from "@/components/ui/layout";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { items } from "@/engine";
import { useCopiedItem } from "@/items/use-copied-item";
import { useEngine } from "@/use-engine";
import { Choice } from "./Controls";
import { TradeForm } from "./TradeDialog";

function EquippedSearch() {
  const { value, error } = useEngine(items, []);
  const [selected, setSelected] = useState("1");
  const slots = value?.slots.filter(slot => slot.item) ?? [];
  const slot = slots[Number(selected) - 1];
  if (error) return <Text role="alert" className="text-loss">{error}</Text>;
  if (!value) return <Text role="status">Loading equipment…</Text>;
  if (!slot) return <Text tone="secondary">Equip an item in your build to find similar gear.</Text>;
  return <>
    <Choice label="Equipped gear" value={selected} busy={false} change={setSelected}
      options={slots.map(s => s.label + " · " + s.item?.name)} />
    <TradeForm key={slot.name} slot={slot.name} other={false} />
  </>;
}

export function TradeView({ hasBuild, about }: { hasBuild: boolean; about: string }) {
  const [mode, setMode] = useState(0);
  const { text, error, paste, read, onPaste } = useCopiedItem();
  const equipped = hasBuild && mode === 1;
  useEffect(() => {
    if (equipped) return;
    function handlePaste(event: ClipboardEvent) {
      if (event.defaultPrevented || (event.target instanceof Element && event.target.closest('[role="dialog"]'))) return;
      onPaste(event);
    }
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [equipped, onPaste]);
  return <CenteredPage>
    <VStack gap="xs">
      <Text variant="title2" as="h1">Trade</Text>
      <Text variant="subheadline" tone="secondary">{about}</Text>
    </VStack>
    <HStack gap="sm" justify="between" wrap>
      {hasBuild ? <SegmentedControl label="Trade tool" options={["Price check", "Buy similar"]} value={mode} onChange={setMode} />
        : <Text variant="headline">Price check</Text>}
      {!equipped && <HStack gap="xs">
        {text && <Button size="sm" variant="ghost" onClick={() => paste("")}>Clear</Button>}
        <Button size="sm" variant="outline" onClick={read}><ClipboardPaste />Paste item</Button>
      </HStack>}
    </HStack>
    {equipped ? <EquippedSearch /> : <>
      {error && <Text role="alert" className="text-loss">{error}</Text>}
      {text ? <TradeForm key={text} text={text} /> :
        <VStack gap="sm">
          <Text variant="subheadline">Hover over an identified item in PoE 2 and press Ctrl+C, then press Ctrl+V here.</Text>
          <Textarea aria-label="Paste an item" placeholder="Paste copied equipment here…" className="min-h-32" />
        </VStack>}
      <Text variant="footnote" tone="secondary">Listings show asking prices. Compare several before setting your price.</Text>
    </>}
  </CenteredPage>;
}
