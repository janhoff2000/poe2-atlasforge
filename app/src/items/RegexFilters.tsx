import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { itemBases } from "@/engine";
import { useEngine } from "@/use-engine";
import { groups, toggleTerms } from "./vendor-regex";
import { rollToken, type Mod } from "./regex-catalog";
import { rarities, tabletTypes, yields, type Picked, type Search, type Tab } from "./regex-search";

export type Controls = { search: Search; update: (patch: Partial<Search>) => void };
type Fields = { fields: Search["fields"]; set: (key: string, value: string) => void };

function Numbers({ fields, set, names }: Fields & { names: string[] }) {
  return <Grid gap="sm" columns={{ base: 2, lg: names.length === 2 ? 2 : 4 }}>
    {names.map(name => <VStack key={name} gap="xs">
      <Text variant="caption1" tone="secondary">{name}</Text>
      <Input type="number" placeholder="Any" min={0} aria-label={name}
        value={fields[name] ?? ""} onChange={event => set(name, event.target.value)} />
    </VStack>)}
  </Grid>;
}

function Choices({ fields, set, names }: Fields & { names: string[] }) {
  return <HStack wrap gap="xs">
    {names.map(name => <Button key={name} size="sm" variant={fields[name] ? "default" : "outline"}
      aria-pressed={!!fields[name]} onClick={() => set(name, fields[name] ? "" : "1")}>{name}</Button>)}
  </HStack>;
}

export function fieldControls({ search, update }: Controls): Fields {
  return { fields: search.fields, set: (key, value) => update({ fields: { ...search.fields, [key]: value } }) };
}

export function VendorFilters({ search, update }: Controls) {
  const [input, setInput] = useState("");
  const [index, setIndex] = useState(0);
  const current = Math.min(index, search.groups.length - 1);
  const { terms, all } = search.groups[current];
  const change = (next: string[], mode = all) => update({ groups: search.groups.map((g, i) => i === current ? { terms: next, all: mode } : g) });
  const filter = input.trim().toLowerCase();
  function add() {
    if (!filter || filter.includes('"')) return;
    change([...new Set([...terms, filter])]);
    setInput("");
  }
  return <>
    <HStack gap="sm" wrap justify="between">
      <SegmentedControl label="Match stats" options={["Match any", "Match all"]} value={Number(all)} onChange={mode => change(terms, !!mode)} />
      <HStack gap="xs" wrap>
        {search.groups.length > 1 && <SegmentedControl wrap label="Current group" options={search.groups.map((_, i) => "Group " + (i + 1))}
          value={current} onChange={setIndex} />}
        <Button size="sm" variant="outline" onClick={() => {
          setIndex(search.groups.length);
          update({ groups: [...search.groups, { terms: [], all: false }] });
        }}>Add group</Button>
        {search.groups.length > 1 && <Button variant="ghost" size="sm" onClick={() => {
          update({ groups: search.groups.filter((_, i) => i !== current) });
          setIndex(0);
        }}>Remove group</Button>}
      </HStack>
    </HStack>
    {search.groups.length > 1 && <Text variant="footnote" tone="secondary">Items must match every group. Choose how to match the stats inside each group.</Text>}
    <HStack gap="sm">
      <Input aria-label="Find or add a stat" placeholder="Find a stat or type an item phrase" value={input}
        onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === "Enter") add(); }} />
      <Button variant="outline" disabled={!filter || filter.includes('"')} onClick={add}>Add phrase</Button>
      <Button variant="ghost" disabled={!terms.length} onClick={() => change([])}>Clear</Button>
    </HStack>
    {filter.includes('"') && <Text variant="footnote" className="text-loss">Enter the phrase without quotes.</Text>}
    {terms.length > 0 && <HStack gap="xs" wrap>
      {terms.map(term => <Button key={term} size="xs" variant="secondary" aria-label={"Remove " + term}
        onClick={() => change(toggleTerms(terms, [term]))}>{term} ×</Button>)}
    </HStack>}
    <Numbers {...fieldControls({search, update})} names={["Item min", "Item max", "Required min", "Required max"]} />
    {Object.entries(groups).map(([title, stats]) => {
      const matches = stats.filter(stat => stat.includes(filter));
      return matches.length > 0 && <VStack key={title} as="section" gap="sm">
        <Text variant="headline" as="h2">{title}</Text>
        <HStack gap="xs" wrap>
          {matches.map(stat => <Button key={stat} size="sm" variant={terms.includes(stat) ? "default" : "outline"}
            aria-pressed={terms.includes(stat)} onClick={() => change(toggleTerms(terms, [stat]))}>{stat}</Button>)}
        </HStack>
      </VStack>;
    })}
  </>;
}

export function MapFilters({ tab, controls }: { tab: Tab; controls: Controls }) {
  const fields = fieldControls(controls);
  const f = fields.fields;
  const states = ["Any state", "Corrupted", "Uncorrupted"];
  return <>
    <HStack gap="sm" justify="between" wrap>
      <Choices {...fields} names={rarities} />
      {tab === "Waystones" && <>
        <SegmentedControl label="Corruption" options={states} value={states.indexOf(f.Corruption || states[0])}
          onChange={i => fields.set("Corruption", i ? states[i] : "")} />
        <Choices {...fields} names={["Delirious"]} />
      </>}
    </HStack>
    {tab === "Waystones" ? <>
      <Numbers {...fields} names={["Min tier", "Max tier", "Min revives", "Max revives"]} />
      <Text variant="footnote" tone="secondary">Tiers 1–16 · Revives 0–6. Set maximum revives to 0 for six or more modifiers.</Text>
      <Text variant="headline">Minimum yield (%)</Text>
      <Numbers {...fields} names={yields} />
    </> : <>
      <Choices {...fields} names={tabletTypes} />
      <HStack gap="sm"><Text variant="subheadline">Minimum uses remaining</Text>
        <Input className="w-24" aria-label="Minimum uses remaining" type="number" min={1} max={18} placeholder="Any"
          value={f.Uses ?? ""} onChange={e => fields.set("Uses", e.target.value)} />
      </HStack>
    </>}
    <HStack gap="sm" wrap>
      <Checkbox id="round-rolls" checked={!!f.Round} onCheckedChange={v => fields.set("Round", v ? "1" : "")} />
      <Text as="label" htmlFor="round-rolls" variant="footnote">Round regex thresholds down to tens to save space</Text>
    </HStack>
  </>;
}

export function Price({ controls }: { controls: Controls }) {
  const fields = fieldControls(controls);
  return <VStack gap="sm" padding="md" className="rounded-lg border">
    <HStack gap="sm" justify="between" wrap>
      <Text variant="headline">Price range</Text>
      <SegmentedControl label="Currency" options={["Exalted", "Divine"]} value={Number(fields.fields.Currency === "divine")}
        onChange={i => fields.set("Currency", i ? "divine" : "exalted")} />
    </HStack>
    <Numbers {...fields} names={["Min", "Max"]} />
    <Choices {...fields} names={["Price in regex", "Price in trade"]} />
  </VStack>;
}

export function ItemFilters({ controls, similar }: { controls: Controls; similar: string[] }) {
  const { value, error } = useEngine(() => itemBases(null), []);
  const { fields, set } = fieldControls(controls);
  return <VStack gap="sm">
    <HStack gap="sm" wrap>
      <SearchableSelect label="Item base" options={value ?? []} value={fields.Base} searchPlaceholder="Search item bases"
        emptyMessage="No matching bases" disabled={!value} className="max-w-full"
        onValueChange={base => controls.update({ fields: { ...fields, Base: base }, picks: {} })} />
      <SegmentedControl label="Item rarity" options={["Rare", "Magic"]} value={Number(!!fields.Magic)}
        onChange={i => set("Magic", i ? "1" : "")} />
      <Checkbox id="similar-bases" checked={!fields.Exact} onCheckedChange={v => controls.update({
        fields: { ...fields, Exact: v ? "" : "1" }, picks: {},
      })} />
      <Text as="label" htmlFor="similar-bases" variant="subheadline">Match similar bases</Text>
    </HStack>
    {error && <Text role="alert" className="text-loss">{error}</Text>}
    {!fields.Exact && similar.length > 0 && <Text variant="footnote" tone="secondary">
      Also matches {similar.slice(0, 4).join(", ")}{similar.length > 4 ? " and " + (similar.length - 4) + " more." : "."}
    </Text>}
  </VStack>;
}

function RollFields({ mod, pick, set }: { mod: Mod; pick: Picked; set: (pick: Picked) => void }) {
  const tiers = mod.tiers;
  const count = tiers ? mod.label.split("#").length - 1 : Number(!!mod.range);
  if (!count) return null;
  return <VStack gap="xs">
    <HStack gap="sm" wrap>
      {Array.from({ length: count }, (_, i) => <Input key={i} className="w-24" type="number" min={0} step={tiers ? "any" : 1}
        aria-label={"Minimum " + (i + 1) + " for " + mod.label} placeholder={mod.range || "Min " + (i + 1)}
        value={pick.values[i] ?? ""} onChange={event => {
          const values = Array.from({ length: count }, (_, j) => pick.values[j] ?? "");
          values[i] = event.target.value;
          set({ ...pick, values });
        }} />)}
    </HStack>
    {tiers && tiers.length > 1 && <HStack gap="xs" wrap>
      {tiers.map((lines, index) => <Button key={index} size="xs" variant="outline" title={lines.join(" / ")}
        onClick={() => set({ ...pick, values: (lines.join(" / ").match(rollToken) ?? []).map(token => token.replace("(", "").split("-")[0]) })}>
        T{index + 1}
      </Button>)}
    </HStack>}
  </VStack>;
}

export function ModifierList({ tab, controls, mods }: { tab: Tab; controls: Controls; mods: Mod[] }) {
  const [filter, setFilter] = useState("");
  const [only, setOnly] = useState(false);
  const { search, update } = controls;
  const selected = mods.filter(m => search.picks[m.id]);
  const filtered = (only ? selected : mods).filter(m => m.label.toLowerCase().includes(filter.toLowerCase()));
  function set(id: string, value?: Picked) {
    const picks = { ...search.picks };
    if (value) picks[id] = value;
    else delete picks[id];
    if (!Object.keys(picks).length) setOnly(false);
    update({ picks });
  }
  const split = tab === "Relics" || tab === "Items";
  const kinds = split ? ["Prefix", "Suffix", "Corrupted", "Unique"] : [tab];
  const limit = search.fields.Magic ? 1 : 3;
  const conflicts = tab !== "Items" || search.mode !== 1 ? [] : ["Prefix", "Suffix"].flatMap(kind => {
    const rows = selected.filter(m => m.kind === kind);
    const warnings = rows.length > limit ? [kind + " limit exceeded (" + rows.length + "/" + limit + ")."] : [];
    for (const group of new Set(rows.map(m => m.group).filter(Boolean))) {
      const overlap = rows.filter(m => m.group === group);
      if (overlap.length > 1) warnings.push("Only one can roll from this group — " + overlap.map(m => m.label).join(" or ") + ".");
    }
    return warnings;
  });
  return <VStack gap="md">
    <HStack justify="between" gap="sm" wrap>
      <Text variant="headline" as="h2">Modifiers</Text>
      <SegmentedControl label="Match modifiers" options={split ? ["Match any", "Match all", "One of each"] : ["Match any", "Match all"]}
        value={search.mode} onChange={mode => update({ mode })} />
    </HStack>
    {conflicts.length > 0 && <VStack gap="xs" role="alert">
      {conflicts.map(message => <Text key={message} className="text-loss">{message}</Text>)}
      <Text variant="footnote">Pick fewer modifiers or switch to Match any.</Text>
    </VStack>}
    {search.mode === 2 && <Text variant="footnote" tone="secondary">Matches at least one modifier in each selected section.</Text>}
    <HStack gap="sm">
      <Input aria-label="Filter modifiers" placeholder="Filter modifiers…" value={filter} onChange={e => setFilter(e.target.value)} />
      <Button variant={only ? "default" : "outline"} disabled={!selected.length} onClick={() => setOnly(!only)}>Selected ({selected.length})</Button>
    </HStack>
    {filtered.length === 0 && <Text tone="secondary">No matching modifiers.</Text>}
    <Grid columns={split ? { base: 1, lg: 2 } : 1} gap="md" align="start">
      {kinds.map(kind => {
        const rows = filtered.filter(m => m.kind === kind);
        if (!rows.length) return null;
        return <VStack key={kind} gap="sm" className="min-w-0">
          {split && <Text variant="headline" as="h3">{kind}</Text>}
          <VStack as="ul" gap="none" className="divide-y border-y">
            {rows.map(mod => {
              const pick = search.picks[mod.id];
              const toggle = (exclude: boolean) => set(mod.id, pick?.exclude === exclude ? undefined : { exclude, values: pick?.values ?? [] });
              return <VStack as="li" gap="sm" paddingY="sm" key={mod.id}>
                <HStack gap="sm">
                  <Checkbox id={"mod-" + mod.id} aria-label={mod.label} checked={!!pick && !pick.exclude} onCheckedChange={() => toggle(false)} />
                  <VStack gap="xs" fill>
                    <Text variant="subheadline" as="label" htmlFor={"mod-" + mod.id} className="cursor-pointer">{mod.label}</Text>
                    {mod.range && <Text variant="caption1" tone="secondary">Roll {mod.range}</Text>}
                  </VStack>
                  {tab === "Waystones" && <Button size="xs" variant={pick?.exclude ? "destructive" : "outline"}
                    aria-pressed={!!pick?.exclude} aria-label={"Exclude " + mod.label} onClick={() => toggle(true)}>Exclude</Button>}
                </HStack>
                {pick && <RollFields mod={mod} pick={pick} set={next => set(mod.id, next)} />}
              </VStack>;
            })}
          </VStack>
        </VStack>;
      })}
    </Grid>
  </VStack>;
}
