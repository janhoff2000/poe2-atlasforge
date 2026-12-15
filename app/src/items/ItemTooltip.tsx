import { useState, type ReactElement } from "react";
import { HStack, VStack, ZStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { catalogTooltip, itemTooltip, type ItemComparison, type ItemRef, type ItemTooltip } from "@/engine";
import { PobTooltipLine, pobAsset, TOOLTIP_SCALE } from "@/pob-tooltip";
import { Changes } from "@/tree/NodeTooltip";
import { useEngine } from "@/use-engine";
import { NoteHint, useNote } from "@/notes/Notes";

/** Tooltip.lua's headerConfigs for items: the header art, its height and the width of its end caps. */
const HEADERS: Record<string, { art: string; height: number; side: number }> = {
  RELIC: { art: "itemsheaderfoil", height: 58, side: 47 },
  UNIQUE: { art: "itemsheaderunique", height: 58, side: 47 },
  RARE: { art: "itemsheaderrare", height: 58, side: 47 },
  MAGIC: { art: "itemsheadermagic", height: 38, side: 32 },
  NORMAL: { art: "itemsheaderwhite", height: 38, side: 32 },
};
/** Separator art per rarity, as Tooltip.lua picks it. */
const SEPARATORS: Record<string, string> = {
  RELIC: "itemsseparatorfoil",
  UNIQUE: "itemsseparatorunique",
  RARE: "itemsseparatorrare",
  MAGIC: "itemsseparatormagic",
  NORMAL: "itemsseparatorwhite",
};

/** Shows PoB's tooltip for an item while the pointer rests on `children`, as hovering it in PoB does. */
export function ItemHover({
  item,
  noteSlot,
  side = "right",
  children,
}: {
  item: ItemRef | { name: string; slot: string; rare: boolean } | null;
  noteSlot?: string;
  side?: "top" | "right" | "bottom" | "left";
  children: ReactElement;
}) {
  const [hovered, setHovered] = useState(false);
  const key = JSON.stringify(item);
  const { value: tooltip, error } = useEngine(hovered && item ? () =>
    "name" in item ? catalogTooltip(item.slot, item.name, item.rare) : itemTooltip(item)
    : null, [hovered, key], { clearOnReload: true });

  const note = useNote(noteSlot ? { kind: "slot", slot: noteSlot } : undefined);
  if (!item && !note) return children;
  return (
    <Tooltip open={hovered && (!item || tooltip !== null || error !== null)} onOpenChange={setHovered} delayDuration={200}>
      <TooltipTrigger asChild onContextMenu={note?.onContextMenu}>{children}</TooltipTrigger>
      <TooltipContent bare={tooltip !== null} side={side} align="start" collisionPadding={8}>
        {tooltip ? (
          <VStack className="overflow-y-auto overscroll-contain" style={{ maxHeight: "var(--radix-tooltip-content-available-height)" }}>
            <ItemTooltipView tooltip={tooltip} note={note} />
          </VStack>
        ) : note && !item ? <NoteHint action={note} standalone /> : (
          <Text variant="caption1" className="text-loss">
            {error}
          </Text>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

/** ItemsTab:AddItemTooltip's lines, drawn as PoB's Tooltip draws an item: rarity header art, border and separators. */
export function ItemTooltipView({ tooltip, note }: { tooltip: ItemTooltip; note?: ReturnType<typeof useNote> }) {
  const header = HEADERS[tooltip.rarity] ?? HEADERS.NORMAL;
  const separator = SEPARATORS[tooltip.rarity] ?? SEPARATORS.NORMAL;
  const art = (part: string) => pobAsset(`${tooltip.runic && tooltip.rarity !== "RELIC" ? "runic" : ""}${header.art}${part}`);
  const firstSeparator = tooltip.lines.findIndex((line) => line.kind === "separator");
  const title = firstSeparator < 0 ? tooltip.lines.slice(0, 1) : tooltip.lines.slice(0, firstSeparator);
  const body = tooltip.lines.slice(title.length + (firstSeparator < 0 ? 0 : 1));
  const height = header.height * TOOLTIP_SCALE;
  const side = header.side * TOOLTIP_SCALE;

  return (
    <VStack
      className="w-[400px] max-w-full border shadow-lg"
      style={{ borderColor: tooltip.color ?? undefined, background: "rgba(0, 0, 0, 0.9)" }}
    >
      <ZStack style={{ height }}>
        <ZStack.Layer align="fill">
          <HStack align="stretch" style={{ height }}>
            <VStack aria-hidden style={{ width: side, backgroundImage: art("left"), backgroundSize: "100% 100%" }} />
            <VStack aria-hidden fill style={{ backgroundImage: art("middle"), backgroundSize: `${side}px 100%` }} />
            <VStack aria-hidden style={{ width: side, backgroundImage: art("right"), backgroundSize: "100% 100%" }} />
          </HStack>
        </ZStack.Layer>
        <VStack align="center">
          {title.map((line, i) => (
            <PobTooltipLine key={i} line={line} separator={separator} indent={false} />
          ))}
        </VStack>
      </ZStack>
      <VStack paddingX="md" paddingY="sm">
        {body.map((line, i) => (
          <PobTooltipLine key={i} line={line} separator={separator} />
        ))}
      </VStack>
      {tooltip.comparisons.length > 0 && (
        <VStack gap="sm" paddingX="md" paddingY="sm">
          {tooltip.comparisons.map((comparison, i) => (
            <Comparison key={i} comparison={comparison} />
          ))}
        </VStack>
      )}
      <NoteHint action={note} />
    </VStack>
  );
}

/** One of PoB's stat comparisons under an item: its heading as PoB colours it, then the changes. */
export function Comparison({ comparison }: { comparison: ItemComparison }) {
  const firstHeading = comparison.heading[0]?.map(run => run.text).join("") ?? "";
  const equip = firstHeading.startsWith("Equipping this item in ");
  const remove = firstHeading.startsWith("Removing this item from ");
  const replacement = equip ? comparison.heading[1] : undefined;
  const heading = equip || remove ? (
    <VStack paddingY="xs">
      <Text variant="subheadline" weight="semibold">
        {equip ? "If equipped" : "If removed"}
        {replacement && " "}
        {replacement?.map((run, i) => (
          <Text key={i} as="span" variant="subheadline" weight="semibold" style={{ color: run.color }}>
            {run.text}
          </Text>
        ))}
      </Text>
    </VStack>
  ) : comparison.heading.map((runs, i) => (
    <Text key={i} as="span" variant="footnote">
      {runs.map((run, j) => (
        <Text key={j} as="span" style={{ color: run.color }}>
          {run.text}
        </Text>
      ))}
    </Text>
  ));
  if (comparison.changes.length === 0) {
    return (
      <VStack>
        {heading}
        <Text variant="footnote" tone="tertiary">
          No changes
        </Text>
      </VStack>
    );
  }
  return <Changes heading={<VStack>{heading}</VStack>} changes={comparison.changes} />;
}
