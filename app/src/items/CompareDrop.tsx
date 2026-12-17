import { ClipboardPaste, GitCompareArrows } from "lucide-react";
import { TradeForm } from "@/compare/TradeDialog";
import { useCopiedItem } from "./use-copied-item";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Disclosure } from "@/components/ui/disclosure";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { compareDrop, itemTooltip, type ItemEdit, type Items, type ItemTooltip } from "@/engine";
import { Changes } from "@/tree/NodeTooltip";
import { labelColor } from "@/lib/label-color";
import { useEngine } from "@/use-engine";
import { ItemTooltipView } from "./ItemTooltip";

type Props = {
  items: Items;
  selected?: string;
  onEdit: (edit: ItemEdit) => Promise<boolean>;
};

function Gear({ label, tooltip }: { label: string; tooltip?: ItemTooltip | null }) {
  return <VStack gap="sm" align="center" className="min-w-0">
    <Text variant="subheadline" weight="medium">{label}</Text>
    {tooltip && <ItemTooltipView tooltip={{ ...tooltip, comparisons: [] }} />}
  </VStack>;
}

function Preview({ items, selected, text, onEquip }: Pick<Props, "items" | "selected"> & {
  text: string;
  onEquip: (slot: string) => void;
}) {
  const { value, error } = useEngine(() => compareDrop(text), [text, items], { clearOnReload: true });
  const [target, setTarget] = useState(selected);
  const [details, setDetails] = useState(false);
  const options = value?.options ?? [];
  const choice = options.find(row => row.slot === target) ?? options.find(row =>
    items.slots.some(slot => slot.name === row.slot && slot.item)) ?? options[0];
  const slot = items.slots.find(s => s.name === choice?.slot);
  const id = slot?.item?.id;
  const current = useEngine(id != null && slot ? () => itemTooltip({ id, slot: slot.name }) : null,
    [id, slot], { clearOnReload: true });
  if (error) return <Text role="alert" className="text-loss">{error}</Text>;
  if (!value || !choice || !slot) return <Text role="status">Comparing with your gear…</Text>;
  return <>
    <HStack gap="md" justify="between" wrap>
      <HStack gap="sm" wrap>
        <Text variant="headline">{choice.verdict}</Text>
        {options.length > 1 ? <SegmentedControl label="Compare slot" options={options.map(row =>
          items.slots.find(s => s.name === row.slot)?.label ?? row.slot)} value={options.indexOf(choice)}
          onChange={index => setTarget(options[index].slot)} /> : <Text tone="secondary" variant="subheadline">{slot.label}</Text>}
      </HStack>
      <Button disabled={!choice.usable} onClick={() => onEquip(slot.name)}>Equip in build</Button>
    </HStack>
    {choice.warnings.map(warning => <Text key={warning} variant="subheadline" className="text-loss">{warning}</Text>)}
    {!!choice.highlights.length && <Grid columns={{ base: 2, md: 3, lg: 4 }} gap="md" padding="md" className="rounded-lg border bg-background">
      {choice.highlights.map(stat => <VStack key={stat.label} gap="xs">
        <Text variant="footnote" tone="secondary" style={{ color: labelColor(stat.color) }}>{stat.label}</Text>
        <Text variant="callout" weight="semibold" className={stat.better ? "text-gain" : "text-loss"}>{stat.change}</Text>
      </VStack>)}
    </Grid>}
    {current.error && <Text role="alert" className="text-loss">{current.error}</Text>}
    <Grid columns={{ base: 1, md: 2 }} gap="md">
      <Gear label={slot.item ? "Equipped" : "Empty slot"} tooltip={slot.item ? current.value : null} />
      <Gear label="New drop" tooltip={value.tooltip} />
    </Grid>
    {!!choice.changes.length && <Disclosure title="All stat changes" open={details} onOpenChange={setDetails} className="rounded-lg border">
      <VStack padding="md"><Changes heading={slot.label} changes={choice.changes} /></VStack>
    </Disclosure>}
  </>;
}

export function CompareDrop({ open, onOpenChange, onEdit, ...props }: Props & {
  open: boolean; onOpenChange: (open: boolean) => void;
}) {
  const { text, error, setError, paste, read, onPaste } = useCopiedItem();
  const [pricing, setPricing] = useState(false);
  const [saving, setSaving] = useState(false);
  async function equip(slot: string) {
    setSaving(true);
    try {
      if (await onEdit({ kind: "craft", draft: { text, slot, copy: false, affixes: [], rolls: [] } })) onOpenChange(false);
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }
  return <Dialog open={open} onOpenChange={next => {
    if (saving) return;
    onOpenChange(next);
    if (next) void read();
    else paste("");
  }}>
    <DialogTrigger asChild><Button size="sm" variant="outline" onClick={() => setPricing(false)}><GitCompareArrows />Compare drop</Button></DialogTrigger>
    <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto scheme-dark" onPaste={event => saving ? event.preventDefault() : onPaste(event)}>
      <DialogHeader>
        <DialogTitle>{pricing ? "Price check" : "Compare drop"}</DialogTitle>
        <DialogDescription>{pricing
          ? "Copy an item in PoE with Ctrl+C, then paste it here. Check asking prices on PoE 2 Trade before setting your price. Listings may sell for less."
          : "Copy gear in PoE with Ctrl+C. Paste another item here with Ctrl+V. Only Equip in build changes your gear."}</DialogDescription>
      </DialogHeader>
      <HStack gap="sm" wrap>
        <SegmentedControl label="Item tool" options={["Compare drop", "Price check"]} value={Number(pricing)}
          onChange={index => { if (!saving) setPricing(index === 1); }} />
        <Button size="sm" variant="outline" disabled={saving} onClick={read}><ClipboardPaste />Read clipboard</Button>
        {text && <Button size="sm" variant="ghost" disabled={saving} onClick={() => paste("")}>Clear</Button>}
      </HStack>
      {error && <Text role="alert" className="text-loss">{error}</Text>}
      {saving ? <Text role="status">Equipping…</Text> : text
        ? pricing ? <TradeForm key={text} text={text} /> : <Preview key={text} {...props} text={text} onEquip={equip} />
        : <Textarea aria-label="Paste a drop" placeholder="Paste copied equipment here…" />}
    </DialogContent>
  </Dialog>;
}
