import { ArrowDownWideNarrow, Copy, Pencil, Trash2 } from "lucide-react";
import { useContext, useId, useState } from "react";
import { DeleteItemButton } from "./DeleteItemButton";
import { GearDrag } from "./drag";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { ShortcutHint } from "@/components/ui/kbd";
import { HStack, VStack } from "@/components/ui/layout";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import type { ItemEdit, Items } from "@/engine";
import { ItemThumbnail } from "./ItemArt";
import { ItemHover } from "./ItemTooltip";

export function Inventory({
  items,
  onEdit,
  onOpen,
  onSelect,
}: {
  items: Items;
  onEdit: (edit: ItemEdit) => void;
  onOpen: (item: number) => void;
  onSelect: (slot: string) => void;
}) {
  const [query, setQuery] = useState("");
  const drag = useContext(GearDrag);
  const [equippedOnly, setEquippedOnly] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const equippedFilterId = useId();
  const slotPickerId = useId();
  const slotLabels = new Map(items.slots.map((slot) => [slot.name, slot.label]));
  const equippedSlots = new Map(items.slots.flatMap((slot) => (slot.item ? [[slot.item.id, slot.name] as const] : [])));
  const search = query.trim().toLowerCase();
  const visible = items.items
    .map(({ item, slot, owners, runes }) => ({ item, owners, runes, slot: slot ?? equippedSlots.get(item.id) }))
    .filter(({ item, slot, owners, runes }) => {
      if (equippedOnly && !slot) return false;
      return [item.name, item.base, ...owners, ...runes].some((value) => value?.toLowerCase().includes(search));
    });

  function openItem(item: number) {
    setExpanded(null);
    onOpen(item);
  }

  return (
    <VStack gap="sm" className="min-w-0">
      <Input
        type="search"
        aria-label="Search inventory"
        placeholder="Search items, variants or runes"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setExpanded(null);
        }}
      />
      <HStack gap="sm" wrap justify="between">
        <HStack gap="xs">
          <Checkbox
            id={equippedFilterId}
            checked={equippedOnly}
            onCheckedChange={(checked) => {
              setEquippedOnly(checked === true);
              setExpanded(null);
            }}
          />
          <Text as="label" htmlFor={equippedFilterId} variant="footnote" className="cursor-pointer">
            Equipped only
          </Text>
        </HStack>
        <HStack gap="xs">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={items.items.length < 2}
            onClick={() => onEdit({ kind: "sort_items" })}
          >
            <ArrowDownWideNarrow />
            Sort
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" disabled={items.items.length === 0}>
                <Trash2 />
                Delete unused
              </Button>
            </DialogTrigger>
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>Delete unused items?</DialogTitle>
                <DialogDescription>
                  This removes spare items. Gear and jewels used by any variant or retained PoB setup stay in the build.
                </DialogDescription>
              </DialogHeader>
              <HStack gap="sm" justify="end">
                <DialogClose asChild>
                  <Button type="button" variant="outline">Cancel</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      setExpanded(null);
                      onEdit({ kind: "delete_unused" });
                    }}
                  >
                    Delete unused
                  </Button>
                </DialogClose>
              </HStack>
            </DialogContent>
          </Dialog>
        </HStack>
      </HStack>

      {visible.length === 0 ? (
        <VStack padding="md" className="rounded-md border">
          <Text variant="subheadline" tone="secondary">
            {items.items.length === 0
              ? "No items in the build yet."
              : search
                ? "No items match your search."
                : "No equipped items in this variant."}
          </Text>
        </VStack>
      ) : (
        <VStack as="ul" gap="none" aria-label="Inventory items" className="max-h-[min(50dvh,26rem)] overflow-y-auto rounded-md border">
          {visible.map(({ item, slot, owners, runes }) => {
            const isExpanded = expanded === item.id;
            const choices = isExpanded ? items.slots.filter(({ choices }) => choices.includes(item.id)) : [];
            return (
              <VStack as="li" gap="none" key={item.id} className="border-b last:border-b-0">
                <HStack gap="xs" paddingX="xs" paddingY="xs">
                  <ItemHover item={{ id: item.id }}>
                    <ListRow
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", item.name);
                        drag?.start({ id: item.id });
                      }}
                      onDragEnd={() => drag?.start(null)}
                      className="min-w-0 flex-1"
                      leading={<ItemThumbnail item={item} />}
                      title={<Text as="span" variant="subheadline" style={{ color: item.color ?? undefined }}>{item.name}</Text>}
                      wrapTitle
                      wrapSubtitle
                      subtitle={[owners.length ? "Used by " + owners.join(", ") : "Spare", slot && (slotLabels.get(slot) ?? slot),
                        runes.length ? `${runes.length} socket${runes.length === 1 ? "" : "s"} · ${runes.map(r => r === "None" ? "Empty" : r).join(", ")}` : ""].filter(Boolean).join(" · ")}
                      aria-expanded={isExpanded}
                      aria-controls={isExpanded ? slotPickerId : undefined}
                      onClick={(event) => {
                        if (event.detail > 1) return;
                        if (event.ctrlKey) {
                          setExpanded(null);
                          onEdit({ kind: "quick_equip", item: item.id, second: event.shiftKey });
                        } else {
                          setExpanded(isExpanded ? null : item.id);
                        }
                      }}
                      onDoubleClick={(event) => {
                        if (!event.ctrlKey) openItem(item.id);
                      }}
                    />
                  </ItemHover>
                  <VStack gap="none" className="shrink-0">
                    <IconButton label={`Edit ${item.name}`} disabled={false} onClick={() => openItem(item.id)}>
                      <Pencil />
                    </IconButton>
                    <IconButton
                      label={`Duplicate ${item.name}`}
                      disabled={false}
                      onClick={() => onEdit({ kind: "duplicate", item: item.id })}
                    >
                      <Copy />
                    </IconButton>
                    <DeleteItemButton item={item} onEdit={edit => {
                      if (isExpanded) setExpanded(null);
                      onEdit(edit);
                    }} />
                  </VStack>
                </HStack>
                {isExpanded && (
                  <VStack id={slotPickerId} gap="xs" paddingX="sm" paddingY="sm" className="border-t bg-muted/40">
                    <Text variant="footnote" tone="secondary">
                      {choices.length > 0 ? "Equip in" : "No compatible slots in this variant."}
                    </Text>
                    {choices.length > 0 && (
                      <HStack gap="xs" wrap>
                        {choices.map((choice) => {
                          const alreadyEquipped = choice.item?.id === item.id;
                          return (
                            <Button
                              key={choice.name}
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                setExpanded(null);
                                if (!alreadyEquipped) onEdit({ kind: "equip", slot: choice.name, item: item.id });
                                onSelect(choice.name);
                              }}
                            >
                              {choice.label}{alreadyEquipped && " (equipped)"}
                            </Button>
                          );
                        })}
                      </HStack>
                    )}
                  </VStack>
                )}
              </VStack>
            );
          })}
        </VStack>
      )}
      <VStack gap="xs">
        <ShortcutHint keys={["Ctrl", "Click"]}>Quick equip</ShortcutHint>
        <ShortcutHint keys={["Ctrl", "Shift", "Click"]}>Equip in the secondary slot</ShortcutHint>
        <ShortcutHint keys="Double-click">Edit item</ShortcutHint>
      </VStack>
    </VStack>
  );
}
