import {
  CircleDot,
  NotebookPen,
  ClipboardPaste, Pencil, Hammer, Package,
  Crown,
  Diamond,
  FlaskConical,
  Footprints,
  Gem,
  Hand,
  Hexagon,
  Redo2,
  Shield,
  Shirt,
  Sparkle,
  Sword,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useContext, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { HStack, Spacer, VStack, ZStack } from "@/components/ui/layout";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { TradeDialog } from "@/compare/TradeDialog";
import { DeleteItemButton } from "./DeleteItemButton";
import { Inventory } from "./Inventory";
import { ItemEditor } from "./ItemEditor";
import { Picker } from "./Picker";
import { StatAdvice } from "./StatAdvice";
import { CompareDrop } from "./CompareDrop";
import { EmptySlot } from "./EmptySlot";
import { PasteHint } from "./PasteHint";
import { GearDrag, type DragItem } from "./drag";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { ItemArt } from "./ItemArt";
import { RuneSocket } from "./RuneIcon";
import { RuneTooltip } from "./RuneTooltip";
import { EMPTY_RUNE } from "./rune-catalog";
import {
  type CalcResult,
  editItems,
  type ItemEdit,
  items as fetchItems,
  itemTooltip,
  type Items,
  type ItemSlot,
  type ItemSource,
} from "@/engine";
import { isTyping } from "@/lib/keyboard";
import { useEngine } from "@/use-engine";
import { Comparison, ItemHover, ItemTooltipView } from "./ItemTooltip";
import { NoteButton, useNote } from "@/notes/Notes";

// Eight cells per axis, with room for slot gaps, panel borders, controls and the paste hint.
const CELL = "var(--equipment-cell, clamp(32px, min((100cqw - 122px) / 8, (100cqh - 326px) / 8), 128px))";
const GAP = 8;
const span = (cells: number, extra = 0) => `calc(${cells} * ${CELL} + ${(cells - 1) * GAP + extra}px)`;

/** The equipment slots' place in the game's inventory: size in cells, and the icon an empty slot shows. */
const SLOT_SHAPES: Record<string, { width: number; height: number; icon: LucideIcon }> = {
  "Weapon 1": { width: 2, height: 4, icon: Sword },
  "Weapon 2": { width: 2, height: 4, icon: Shield },
  Helmet: { width: 2, height: 2, icon: Crown },
  "Body Armour": { width: 2, height: 3, icon: Shirt },
  Gloves: { width: 2, height: 2, icon: Hand },
  Boots: { width: 2, height: 2, icon: Footprints },
  Belt: { width: 2, height: 1, icon: Diamond },
  Amulet: { width: 1, height: 1, icon: Gem },
  "Ring 1": { width: 1, height: 1, icon: CircleDot },
  "Ring 2": { width: 1, height: 1, icon: CircleDot },
  "Ring 3": { width: 1, height: 1, icon: CircleDot },
  "Flask 1": { width: 1, height: 2, icon: FlaskConical },
  "Flask 2": { width: 1, height: 2, icon: FlaskConical },
  "Charm 1": { width: 1, height: 1, icon: Sparkle },
  "Charm 2": { width: 1, height: 1, icon: Sparkle },
  "Charm 3": { width: 1, height: 1, icon: Sparkle },
};
const OTHER_SHAPE = { width: 1, height: 1, icon: Hexagon };
const shapeOf = (slot: ItemSlot) => SLOT_SHAPES[slot.place] ?? OTHER_SHAPE;

/**
 * PoB's Items tab, laid out as the game's inventory: what is equipped where, PoB's tooltip for the
 * selected slot's item, and the build's other items that fit the slot with what each would change.
 */
export function ItemsView({
  initialSlot,
  result,
  onResult,
}: {
  initialSlot?: string;
  /** The build as last calculated; the items are read again whenever it changes. */
  result: CalcResult | null;
  onResult: (result: CalcResult) => void;
}) {
  const { value: items, error, set: setItems } = useEngine(fetchItems, [result]);
  const [selected, setSelected] = useState<string | null>(initialSlot ?? null);
  const variant = result?.variants.find(v => v.active)?.name;
  const [savedCopy, setSavedCopy] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [inventory, setInventory] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [draft, setDraft] = useState<ItemSource | null>(null);
  const [drag, setDrag] = useState<DragItem | null>(null);
  function select(name: string) {
    setSelected(name);
    setInventory(false);
  }
  const busyRef = useRef(false);
  const editRef = useRef<(edit: ItemEdit) => void>(() => {});

  async function run(edit: ItemEdit) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setSavedCopy("");
    try {
      const change = await editItems(edit);
      setItems(change.items);
      setNotice(change.message);
      if (change.result) onResult(change.result);
      const added = change.added;
      if (added !== null) {
        const equipped = change.items.slots.find(slot => slot.item?.id === added);
        if (edit.kind === "craft" && edit.draft.item && !edit.draft.copy && added !== edit.draft.item) {
          const original = change.items.items.find(row => row.item.id === edit.draft.item);
          setSavedCopy(`Saved a separate copy ${equipped && variant ? "for " + variant : "in inventory"}. ${original?.owners.join(", ") || "Other setups"} kept the original.`);
        }
        if (equipped) setSelected(equipped.name);
        else setInventory(true);
      }
      if (change.message && edit.kind === "craft") throw new Error(change.message);
      return !change.message;
    } catch (err) {
      if (edit.kind === "craft") throw err;
      setNotice(String(err));
      return false;
    } finally {
      busyRef.current = false;
    }
  }
  editRef.current = (edit) => void run(edit);

  useEffect(() => {
    if (draft || comparing) return;
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      const kind = key === "y" || (key === "z" && e.shiftKey) ? "redo" : key === "z" ? "undo" : null;
      if (!kind) return;
      e.preventDefault();
      editRef.current({ kind });
    }
    function onPaste(e: ClipboardEvent) {
      if (isTyping(e.target)) return;
      const text = e.clipboardData?.getData("text/plain").trim();
      if (!text) return;
      e.preventDefault();
      editRef.current({ kind: "paste", text });
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("paste", onPaste);
    };
  }, [draft, comparing]);

  const slots = items?.slots ?? [];
  const shown =
    slots.find((slot) => slot.name === selected) ??
    slots.find((slot) => selected && slot.place === slotPlace(selected)) ??
    slots.find((slot) => slot.item) ??
    slots[0] ??
    null;

  return (
    <GearDrag.Provider value={{source:drag, start:setDrag, equip: editRef.current}}>
    <HStack fill align="stretch" className="min-h-0 overflow-x-auto scheme-dark">
      <ScrollArea className="min-h-0 min-w-[378px] shrink-0" style={{
        containerType: "size",
        width: "max(min(60%, 100% - 280px), 100% - 440px)",
      }}>
        <VStack align="center">
          <VStack gap="lg" padding="md" style={{ width: span(8, 66) }}>
            <HStack gap="sm" wrap>
              {items && (
                <SegmentedControl
                  label="Weapon set"
                  options={["I", "II", "III"].slice(0, items.weapon_sets)}
                  value={items.weapon_set - 1}
                  onChange={(index) => run({ kind: "weapon_set", set: index + 1 })}
                />
              )}
              <Spacer />
              <IconButton label="Undo" shortcut="Ctrl+Z" disabled={!items?.can_undo} onClick={() => run({ kind: "undo" })}>
                <Undo2 />
              </IconButton>
              <IconButton label="Redo" shortcut="Ctrl+Y" disabled={!items?.can_redo} onClick={() => run({ kind: "redo" })}>
                <Redo2 />
              </IconButton>
            </HStack>

            {savedCopy && <Text role="status" variant="footnote" tone="secondary">{savedCopy}</Text>}
            {(notice ?? error) && (
              <HStack gap="sm" paddingX="md" paddingY="sm" className="rounded-md border border-loss/40 bg-loss/10">
                <Text variant="subheadline" className="text-loss">
                  {notice ?? error}
                </Text>
                <Spacer />
                {notice && (
                  <Button variant="ghost" size="icon-xs" aria-label="Dismiss" onClick={() => setNotice(null)}>
                    <X />
                  </Button>
                )}
              </HStack>
            )}

            {!items ? (
              !error && <Text tone="secondary">Reading the build's items…</Text>
            ) : (
              <VStack gap="lg" align="start">
                <HStack gap="xs" wrap>
                  <Button size="sm" variant="outline" aria-pressed={inventory} onClick={() => setInventory(!inventory)}
                    className="dark:aria-pressed:border-primary dark:aria-pressed:bg-primary/20 dark:aria-pressed:hover:bg-primary/30">
                    <Package /> Inventory ({items.items.length})
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setDraft({})}><Hammer /> Craft</Button>
                  <Button size="sm" variant="outline" onClick={() => setDraft({text:""})}><ClipboardPaste /> Paste</Button>
                  <CompareDrop open={comparing} onOpenChange={setComparing} items={items} selected={shown?.name} onEdit={run} />
                </HStack>
                <PaperDoll items={items} selected={shown?.name ?? null} onSelect={select} />
                <OtherSlots items={items} selected={shown?.name ?? null} onSelect={select} />
                <PasteHint />
              </VStack>
            )}
          </VStack>
        </VStack>
      </ScrollArea>
      {items && (inventory || shown) && (
        <VStack as="aside" aria-label={inventory ? "Build inventory" : shown?.label} fill className="min-w-[280px] max-w-[440px] border-l">
          {inventory ? (
            <ScrollArea className="min-h-0 flex-1">
              <VStack gap="md" padding="md">
                <HStack justify="between"><Text variant="headline">Build inventory</Text>
                  <IconButton label="Back to slot" disabled={false} onClick={() => setInventory(false)}><X /></IconButton>
                </HStack>
                <Inventory items={items} onEdit={run} onOpen={item => setDraft({item})} onSelect={select} />
              </VStack>
            </ScrollArea>
          ) : shown && <SlotPanel key={shown.name} items={items} slot={shown} display={result?.stats.display ?? []} onEdit={run} onOpen={setDraft} />}
        </VStack>
      )}
      <Dialog open={draft !== null} onOpenChange={open => { if (!open) setDraft(null); }}>
        <DialogContent className="scheme-dark sm:max-w-[min(920px,95vw)]" aria-describedby={undefined}>
          <DialogTitle>{draft?.item ? "Edit item" : draft?.text === "" ? "Paste item" : "Craft item"}</DialogTitle>
          {draft && <ItemEditor initial={draft} equippedBy={draft.item != null && items?.slots.some(slot => slot.item?.id === draft.item) ? variant : undefined} onSave={async next => {
            const saved = await run({kind:"craft", draft:next});
            if (saved) setDraft(null);
            return saved;
          }} />}
        </DialogContent>
      </Dialog>
    </HStack>
    </GearDrag.Provider>
  );
}

/** "Weapon 1" for "Weapon 1 Swap", so the selection follows a weapon slot when the weapon set changes. */
function slotPlace(name: string): string {
  return name.replace(" Swap", "").replace(" Set 3", "");
}

/** The equipped gear where the game's inventory puts it, then the flasks and charms under it. */
export function PaperDoll({ items, selected, onSelect }: { items: Items; selected: string | null; onSelect: (slot: string) => void }) {
  const at = (place: string) => items.slots.find((slot) => slot.place === place && !slot.parent && slot.node === null);
  const cell = (place: string) => {
    const slot = at(place);
    return slot ? <SlotCell slot={slot} selected={slot.name === selected} onSelect={onSelect} /> : <EmptyCell place={place} />;
  };
  const height = span(6, GAP);
  const flasks = ["Flask 1", "Flask 2"].map(at).filter((slot) => slot !== undefined);
  const charms = ["Charm 1", "Charm 2", "Charm 3"].map(at).filter((slot) => slot !== undefined);
  const ring3 = at("Ring 3");

  return (
    <VStack as="section" aria-label="Equipment" gap="md" padding="md" className="rounded-lg border bg-background/40">
      <HStack gap="sm" align="start">
        <VStack justify="between" style={{ height }}>
          {cell("Weapon 1")}
          {cell("Gloves")}
        </VStack>
        <VStack gap="sm" justify="center" style={{ height }}>
          {cell("Ring 1")}
          {ring3 && <SlotCell slot={ring3} selected={ring3.name === selected} onSelect={onSelect} />}
        </VStack>
        <VStack justify="between" style={{ height }}>
          {cell("Helmet")}
          {cell("Body Armour")}
          {cell("Belt")}
        </VStack>
        <VStack gap="sm" justify="center" style={{ height }}>
          {cell("Amulet")}
          {cell("Ring 2")}
        </VStack>
        <VStack justify="between" style={{ height }}>
          {cell("Weapon 2")}
          {cell("Boots")}
        </VStack>
      </HStack>
      <HStack gap="sm" align="end">
        {flasks.map((slot) => (
          <SlotCell key={slot.name} slot={slot} selected={slot.name === selected} onSelect={onSelect} />
        ))}
        <Spacer />
        {charms.map((slot) => (
          <SlotCell key={slot.name} slot={slot} selected={slot.name === selected} onSelect={onSelect} />
        ))}
      </HStack>
    </VStack>
  );
}

/** Jewel sockets on the tree and on items, and any other slot PoB offers (transcendent limbs, coins). */
function OtherSlots({ items, selected, onSelect }: { items: Items; selected: string | null; onSelect: (slot: string) => void }) {
  const doll = new Set(Object.keys(SLOT_SHAPES));
  const others = items.slots.filter(
    (slot) => (slot.node !== null || slot.parent !== null || !doll.has(slot.place)) && (slot.item || slot.choices.length > 0 || slot.node !== null),
  );
  if (others.length === 0) return null;
  return (
    <VStack as="section" aria-label="Jewels and other slots" gap="sm">
      <Text variant="caption1" weight="medium" tone="tertiary" as="h2">
        Jewels and other slots
      </Text>
      <HStack gap="sm" wrap>
        {others.map((slot) => (
          <VStack key={slot.name} gap="xs" align="center">
            <SlotCell slot={slot} selected={slot.name === selected} onSelect={onSelect} />
            <Text variant="caption2" tone="tertiary">
              {slot.label}
            </Text>
          </VStack>
        ))}
      </HStack>
    </VStack>
  );
}

function SocketOverlay({ slot }: { slot: ItemSlot }) {
  const { runes } = slot;
  const columns = runes.length === 4 ? 2 : Math.min(3, runes.length);
  const rows = Math.ceil(runes.length / columns);
  const size = `min(26px, 34cqw, (100cqw - ${(columns - 1) * 4}px) / ${columns}, (100cqh - ${(rows - 1) * 4}px) / ${rows})`;
  return (
    <ZStack.Layer align="fill" className="pointer-events-none" style={{ containerType: "size" }}>
      <VStack gap="xs" align="center" justify="center" className="size-full">
        {Array.from({ length: rows }, (_, row) => (
          <HStack key={row} gap="xs">
            {runes.slice(row * columns, (row + 1) * columns).map((name, i) => (
              <RuneTooltip key={i} name={name} rune={slot.equipped_runes.find(rune => rune.name === name)}>
                <ZStack className={name === EMPTY_RUNE ? undefined : "pointer-events-auto"} onPointerMove={event => event.stopPropagation()}>
                  <RuneSocket name={name} size={size} />
                </ZStack>
              </RuneTooltip>
            ))}
          </HStack>
        ))}
      </VStack>
    </ZStack.Layer>
  );
}

/** A slot as an inventory cell: the item's picture on its rarity's colour, or the slot's outline when empty. */
function SlotCell({ slot, selected, onSelect }: { slot: ItemSlot; selected: boolean; onSelect: (slot: string) => void }) {
  const note = useNote({ kind: "slot", slot: slot.name });
  const shape = shapeOf(slot);
  const item = slot.item;
  const drag = useContext(GearDrag);
  const source = drag?.source;
  const displayItem = item ?? slot.blocked_by;
  const accepts = !slot.blocked_by && source && (!("id" in source) || slot.choices.includes(source.id));
  const color = item?.color ?? null;
  const switchedOff = slot.active === false && item !== null;
  const label = slot.blocked_by ? `${slot.label}: unavailable with ${slot.blocked_by.name}`
    : item ? `${slot.label}: ${item.name}${switchedOff ? " (off)" : ""}` : `${slot.label}: empty`;

  return (
    <ItemHover item={item ? { id: item.id, slot: slot.name } : null} noteSlot={slot.name}>
      <button
        type="button"
        aria-label={label}
        aria-description={slot.runes.length ? slot.runes.map((name, i) => `Socket ${i + 1}: ${name === EMPTY_RUNE ? "Empty" : name}`).join(", ") : undefined}
        aria-pressed={selected}
        onDragOver={event => { if (accepts) event.preventDefault(); }}
        onDrop={event => {
          if (!accepts || !drag) return;
          event.preventDefault();
          drag.start(null);
          drag.equip("id" in source ? {kind:"equip", slot:slot.name, item:source.id}
            : {kind:"import_item", slot:slot.name, name:source.name, rare:source.rare});
          onSelect(slot.name);
        }}
        onClick={() => onSelect(slot.name)}
        className={`rounded-md border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 ${
          selected || (accepts && "id" in source) ? "ring-2 ring-primary" : "hover:border-foreground/30"
        } ${switchedOff ? "opacity-45" : ""}`}
        style={{
          width: span(shape.width),
          height: span(shape.height),
          borderColor: color ? `color-mix(in srgb, ${color} 55%, transparent)` : undefined,
          background: color
            ? `radial-gradient(circle at 50% 45%, color-mix(in srgb, ${color} 16%, transparent), color-mix(in srgb, ${color} 5%, transparent) 75%)`
            : "var(--color-muted)",
        }}
      >
        <ZStack padding="xs" className={slot.blocked_by ? "size-full opacity-40" : "size-full"} style={{ gridTemplate: "100% / 100%" }}>
          {displayItem ? <ItemArt item={displayItem} icon={shape.icon} /> : (
            <shape.icon aria-hidden className="text-muted-foreground/50" size={`clamp(20px, ${CELL} * 0.4, 36px)`} />
          )}
          {slot.runes.length > 0 && <SocketOverlay slot={slot} />}
          {note?.note.text && <ZStack.Layer align="top-end">
            <NotebookPen aria-hidden className="size-3.5 rounded-sm bg-background text-primary" />
          </ZStack.Layer>}
        </ZStack>
      </button>
    </ItemHover>
  );
}

/** A slot this build doesn't have, kept so the inventory keeps its shape. */
function EmptyCell({ place }: { place: string }) {
  const shape = SLOT_SHAPES[place] ?? OTHER_SHAPE;
  return <VStack aria-hidden style={{ width: span(shape.width), height: span(shape.height) }} />;
}

function SlotPanel({ items, slot, display, onEdit, onOpen }: {
  display: CalcResult["stats"]["display"];
  items: Items; slot: ItemSlot; onEdit: (edit: ItemEdit) => Promise<boolean>; onOpen: (draft: ItemSource) => void;
}) {
  const [source, setSource] = useState(0);
  const item = slot.item;
  const target = item ? JSON.stringify({ id: item.id, slot: slot.name }) : null;
  const advice = SLOT_SHAPES[slot.place] && !slot.parent && slot.node === null && slot.active === null &&
    <StatAdvice key={slot.name} slot={slot} display={display} />;
  const { value: tooltip, error } = useEngine(target ? () => itemTooltip(JSON.parse(target)) : null, [target, items]);
  const activeId = useId();
  return (
    <>
      <HStack gap="sm" paddingX="md" className="h-12 shrink-0 border-b">
        <Text variant="subheadline" weight="medium">
          {slot.label}
        </Text>
        <Spacer />
        <NoteButton target={{ kind: "slot", slot: slot.name }} />
        {item && <IconButton label="Edit item" disabled={false} onClick={() => onOpen({item:item.id, slot:slot.name})}><Pencil /></IconButton>}
        {slot.active !== null && item && (
          <HStack gap="xs">
            <Checkbox
              id={activeId}
              checked={slot.active}
              onCheckedChange={(checked) => onEdit({ kind: "active", slot: slot.name, active: checked === true })}
            />
            <Text as="label" htmlFor={activeId} variant="footnote" className="cursor-pointer">
              In use
            </Text>
          </HStack>
        )}
        {item && (
          <IconButton label="Take it off" disabled={false} onClick={() => onEdit({ kind: "equip", slot: slot.name })}>
            <X />
          </IconButton>
        )}
        {item && <DeleteItemButton item={item} onEdit={onEdit} />}
      </HStack>
      {!slot.blocked_by && (
        <HStack padding="sm">
          <SegmentedControl stretch label="Item source" options={["Details", "Build", "Uniques", "Rares"]} value={source} onChange={setSource} />
        </HStack>
      )}
      <ScrollArea key={source} fillContent className="min-h-0 flex-1">
        <VStack fill gap="sm" padding="sm">
          {item && !slot.blocked_by && source === 0 && <HStack gap="sm" wrap>
            {advice}
            <TradeDialog key={item.id} slot={slot.name} name={item.name} />
          </HStack>}
          {slot.blocked_by ? (
            <VStack fill gap="sm" align="center" justify="center">
              <Shield aria-hidden className="size-5 text-muted-foreground" />
              <Text variant="subheadline" weight="medium">Off-hand unavailable</Text>
              <Text variant="footnote" tone="secondary" align="center">
                {slot.blocked_by.name} in Weapon 1 prevents you from equipping an off-hand item.
              </Text>
            </VStack>
          ) : source !== 0 ? (
            <Picker items={items} slot={slot} source={source} onOpen={onOpen} onEdit={async edit => {
              if (await onEdit(edit)) setSource(0);
            }} />
          ) : !item ? (
            <EmptySlot
              icon={shapeOf(slot).icon}
              onCraft={() => onOpen({ slot: slot.name })}
              onChoose={slot.choices.length ? () => setSource(1) : undefined}
            >{advice}</EmptySlot>
          )
            : tooltip ? <VStack gap="md" className="max-w-[480px]">
                <ItemTooltipView tooltip={{ ...tooltip, comparisons: [] }} />
                {slot.runes.length > 0 && (
                  <VStack as="ul" gap="xs" aria-label="Rune sockets">
                    {slot.runes.map((name, i) => (
                      <RuneTooltip key={i} name={name} rune={slot.equipped_runes.find(rune => rune.name === name)}>
                        <HStack as="li" gap="sm" tabIndex={name === EMPTY_RUNE ? undefined : 0}
                          className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          <RuneSocket name={name} />
                          <Text variant="caption1" tone="secondary">Socket {i + 1}</Text>
                          <Text variant="subheadline">{name === EMPTY_RUNE ? "Empty" : name}</Text>
                        </HStack>
                      </RuneTooltip>
                    ))}
                  </VStack>
                )}
                {tooltip.comparisons.map((comparison, i) => <Comparison key={i} comparison={comparison} />)}
              </VStack>
            : error ? <Text className="text-loss">{error}</Text>
            : <Text tone="secondary">Reading item…</Text>}
        </VStack>
      </ScrollArea>
    </>
  );
}
