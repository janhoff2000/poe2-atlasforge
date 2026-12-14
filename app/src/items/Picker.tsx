import { Backpack, Pencil, SearchX } from "lucide-react";
import { useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { HStack, VStack } from "@/components/ui/layout";
import { ListRow } from "@/components/ui/list-row";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { itemCatalog, type ItemSource, type ItemEdit, type Items, type ItemSlot } from "@/engine";
import { useEngine } from "@/use-engine";
import { GearDrag } from "./drag";
import { ItemArt } from "./ItemArt";
import { ItemHover } from "./ItemTooltip";

const sorts = { Name: "Name", TotalDPS: "Hit DPS", CombinedDPS: "Combined DPS", FullDPS: "Full DPS", Life: "Life", Mana: "Mana", Armour: "Armour", Evasion: "Evasion", EnergyShield: "Energy shield" };

function Filter({ label, value, options, change }: {
  label: string; value: string; options: string[]; change: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={change}>
      <SelectTrigger aria-label={label} size="sm" className="max-w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function Picker({ items, slot, source, onEdit, onOpen }: {
  items: Items; slot: ItemSlot; source: number; onEdit: (edit: ItemEdit) => void; onOpen: (draft: ItemSource) => void;
}) {
  const drag = useContext(GearDrag);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All types");
  const [league, setLeague] = useState("All leagues");
  const [requirements, setRequirements] = useState("Any requirements");
  const [availability, setAvailability] = useState("Obtainable");
  const [sort, setSort] = useState("Name");
  const rare = source === 3;
  const sortKey = Object.entries(sorts).find(([, label]) => label === sort)?.[0] ?? "Name";
  const { value, error } = useEngine(source > 1 ? () => itemCatalog(slot.name, rare, sortKey) : null,
    [slot.name, items, rare, sortKey], { clearOnReload: true });
  const catalog = value ?? [];
  const types = [...new Set(catalog.map(row => row.category))].sort();
  const leagues = [...new Set(catalog.map(row => row.league ?? "No league"))].sort();
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = (text: string) => terms.every(term => text.toLowerCase().includes(term));
  const rows = source === 1
    ? items.items.filter(({item}) => slot.choices.includes(item.id) && matches(item.name))
        .map(({item, slot: where}) => ({item, where, raw: null}))
    : catalog.filter(row => (category === "All types" || row.category === category)
        && (league === "All leagues" || (row.league ?? "No league") === league)
        && (rare || availability === "All sources" || row.obtainable === (availability === "Obtainable"))
        && (requirements !== "Current level" && requirements !== "Usable" || row.meets_level)
        && (requirements !== "Current attributes" && requirements !== "Usable" || row.meets_attributes)
        && matches(row.item.name + " " + row.raw))
      .map(({item, raw}) => ({item, where: null, raw}));
  if (source === 1 && !slot.choices.length) {
    return (
      <VStack fill align="center" justify="center" gap="sm">
        <Backpack aria-hidden="true" className="size-6 text-muted-foreground" />
        <Text variant="footnote" tone="secondary">No gear for this slot</Text>
        <Button size="sm" variant="outline" onClick={() => onOpen({slot: slot.name})}>Craft item</Button>
      </VStack>
    );
  }
  return (
    <VStack fill={!rows.length} gap="sm" className="min-w-0">
      <Input aria-label="Search compatible items" placeholder={source === 1 ? "Search build items" : "Search names or modifiers"}
        value={query} onChange={event => setQuery(event.target.value)} />
      {source > 1 && <HStack gap="xs" wrap>
        <Filter label="Sort by" value={sort} options={Object.values(sorts)} change={setSort} />
        {types.length > 1 && <Filter label="Type" value={category} options={["All types", ...types]} change={setCategory} />}
        {!rare && <>
          <Filter label="Requirements" value={requirements} options={["Any requirements","Current level","Current attributes","Usable"]} change={setRequirements} />
          <Filter label="Source" value={availability} options={["Obtainable","All sources","Unobtainable"]} change={setAvailability} />
          {leagues.length > 1 && <Filter label="League" value={league} options={["All leagues", ...leagues]} change={setLeague} />}
        </>}
      </HStack>}
      {error && <Text variant="caption1" tone="secondary">{error}</Text>}
      {!error && source > 1 && !value && <Text variant="caption1" tone="secondary">Reading PoB items…</Text>}
      {!error && (source === 1 || value) && !rows.length && (
        <VStack fill align="center" justify="center" gap="sm">
          <SearchX aria-hidden="true" className="size-5 text-muted-foreground" />
          <Text variant="footnote" tone="secondary">No matching items</Text>
        </VStack>
      )}
      {rows.map(({item, where, raw}) => {
        const equipped = raw === null && slot.item?.id === item.id;
        const target = raw === null ? {id: item.id, slot: slot.name} : {name: item.name, rare, slot: slot.name};
        return (
          <HStack gap="xs" key={item.name + item.id}>
            <ItemHover item={target} side="left">
              <ListRow className="min-w-0 flex-1" draggable
                onDragStart={event => {
                  event.dataTransfer.setData("text/plain", item.name);
                  drag?.start(raw === null ? { id: item.id } : { name: item.name, rare });
                }}
                onDragEnd={() => drag?.start(null)}
                leading={<ItemArt item={item} className="size-8" />}
                title={<Text as="span" variant="footnote" style={{color:item.color ?? undefined}}>{item.title ?? item.name}</Text>}
                subtitle={equipped ? "Equipped" : where ? "In " + where : item.base}
                onClick={() => onEdit(raw === null ? {kind:"equip", slot:slot.name, item:equipped ? undefined : item.id}
                  : {kind:"import_item", slot:slot.name, name:item.name, rare})} />
            </ItemHover>
            <IconButton label={"Edit " + item.name} disabled={false}
              onClick={() => onOpen(raw === null ? {item:item.id, slot:slot.name} : {text:raw, slot:slot.name})}><Pencil /></IconButton>
          </HStack>
        );
      })}
    </VStack>
  );
}
