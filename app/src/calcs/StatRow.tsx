import { useState } from "react";
import { X } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { HStack, VStack } from "@/components/ui/layout";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { labelColor } from "@/lib/label-color";
import { Text } from "@/components/ui/text";
import { formatStat, type DisplayStat } from "@/engine";
import { cn } from "@/lib/utils";
import { Breakdown } from "./CalculationTable";

type Pin = {
  pin: string | null;
  setPin: (key: string | null) => void;
};

function rowLabel(label: string) {
  return label.replace(/ Max Hit$/, "").replace(/^Phys$/, "Physical")
    .replace(/^%Inc (.+) from Tree$/, "Increased $1 from tree")
    .replace(/^Phys\. Damage Reduction$/, "Physical reduction");
}

export function StatRow({ stat, required, unmet, pin, setPin }: Pin & {
  stat: DisplayStat;
  required?: number;
  unmet?: DisplayStat;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const selected = pin ?? preview;
  const active = [stat, unmet].find(item => item?.key === selected);
  const pinned = !!active && pin === selected;

  function close() {
    setPreview(null);
    if (pinned) setPin(null);
  }

  function renderValue(item: DisplayStat) {
    const value = formatStat(item);
    const locked = pinned && active === item;
    const text = (
      <Text as="span" variant="subheadline" weight="semibold"
        className={cn("whitespace-nowrap tabular-nums", (item === unmet || item.value < 0) && "text-loss")}>
        {value}
      </Text>
    );
    if (!item.details.length) return text;
    return (
      <PopoverTrigger
        aria-label={`${item.label} ${value}, ${locked ? "unpin" : "pin"} breakdown`}
        aria-pressed={locked}
        className="shrink-0 cursor-pointer rounded-sm underline decoration-muted-foreground/60 decoration-dotted underline-offset-4 outline-none hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring aria-pressed:decoration-primary aria-pressed:decoration-solid"
        onPointerEnter={event => { if (!pin && event.pointerType !== "touch") setPreview(item.key); }}
        onPointerLeave={() => setPreview(null)}
        onFocus={event => { if (!pin && event.currentTarget.matches(":focus-visible")) setPreview(item.key); }}
        onBlur={() => setPreview(null)}
        onClick={event => {
          event.preventDefault();
          setPreview(null);
          setPin(locked ? null : item.key);
        }}
      >
        {text}
      </PopoverTrigger>
    );
  }

  const row = (
    <HStack as="li" justify="between" gap="sm" align="baseline">
      <Text variant="subheadline" as="span" className="wrap-anywhere text-foreground/80" style={{ color: labelColor(stat.color) }}>
        {rowLabel(stat.label)}
      </Text>
      <HStack gap="sm" align="baseline" className="shrink-0">
        {renderValue(stat)}
        {(required != null || unmet) && (
          <HStack gap="xs" align="baseline" title={`${stat.label} required`}>
            <Text as="span" variant="subheadline" tone="secondary">/</Text>
            <HStack gap="none" justify="end" className="min-w-[3ch]">
              {unmet ? renderValue(unmet) : (
                <Text as="span" variant="subheadline" className="tabular-nums text-foreground/70">{required}</Text>
              )}
            </HStack>
          </HStack>
        )}
      </HStack>
    </HStack>
  );
  if (!stat.details.length && !unmet?.details.length) return row;

  return (
    <Popover open={!!active} onOpenChange={open => { if (!open) close(); }}>
      <PopoverAnchor asChild>{row}</PopoverAnchor>
      {active && (
        <PopoverContent
          aria-label={`${active.label} breakdown`}
          side="left" align="start" sideOffset={32} collisionPadding={12}
          onOpenAutoFocus={event => event.preventDefault()}
          onCloseAutoFocus={event => event.preventDefault()}
          className={cn("w-max max-w-[min(42rem,var(--radix-popover-content-available-width))] max-h-[80vh] overflow-auto shadow-xl",
            pinned ? "ring-primary" : "pointer-events-none")}
        >
          <VStack gap="sm">
            <HStack gap="md" justify="between" className="min-h-6">
              <Text variant="subheadline" weight="medium">{active.label} · {formatStat(active)}</Text>
              {pinned
                ? <IconButton label="Close breakdown" disabled={false} onClick={close}><X /></IconButton>
                : <Text variant="caption1" tone="secondary">Click to pin</Text>}
            </HStack>
            <Breakdown details={active.details} />
          </VStack>
        </PopoverContent>
      )}
    </Popover>
  );
}
