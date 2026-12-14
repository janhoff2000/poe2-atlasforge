import { dpsHelp } from "@/lib/stat-help";
import { Check, LayoutGrid, X } from "lucide-react";
import { memo, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ShortcutHint } from "@/components/ui/kbd";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { rankGems, SORT_FIELDS, type GemInfo, type RankedGem, type GemOptions, type Skills } from "@/engine";
import { useEngine, type Loaded } from "@/use-engine";
import { lineageWarning, type LineageIndex } from "./lineage";
import { LineageBadge, lineageColor } from "./LineageBadge";
import { gemCatalog, supportPreference, supportSelection } from "./gem-catalog";
import { GemHover } from "./GemTooltip";
import { GemIcon } from "./GemIcon";
import { GemSettingsPopover } from "./GemSettingsPopover";
import { SpiritBalance } from "./SpiritBalance";

export type PickerTarget = { group: number | null; supports: boolean };
type PickerProps = PickerTarget & {
  catalog: Loaded<GemInfo[]>;
  lineage: LineageIndex;
  spirit: Skills["spirit"];
  weaponIcons: Skills["weapon_icons"];
  firstSkill: boolean;
  characterLevel: number | null;
  options: GemOptions;
  onOptionsChange: (next: GemOptions) => void;
  onPick: (id: string) => void;
  onClose: () => void;
};

const orders = ["impact", "tier", "name"] as const;
const attributes = { Strength: "#E05030", Dexterity: "#70FF70", Intelligence: "#7070FF" };

function gemNameColor(color: string | null) {
  return color ? `color-mix(in srgb, ${color} 75%, white)` : undefined;
}

export function GemPicker({ catalog, lineage, group, supports, spirit, weaponIcons, firstSkill, characterLevel, options, onOptionsChange, onPick, onClose }: PickerProps) {
  const { value: gems, error } = catalog;
  const [sort, setSort] = useState(!options.sort_by_dps ? 2 : firstSkill ? 1 : 0);
  const order = orders[sort];
  const compare = !firstSkill || order === "impact";
  const { value: ranking, error: rankError } = useEngine(compare ? () => rankGems(group, supports) : null, [
    group, supports, options.sort_field, options.default_level, options.default_quality, compare,
  ], {
    clearOnReload: true,
  });
  const [search, setSearch] = useState("");
  const [selectedFilters, setSelectedFilters] = useState(() => supports ? supportSelection(options.show_supports) : []);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLElement>(null);
  const field = options.sort_field;
  const metric = SORT_FIELDS.find((entry) => entry.field === field)?.label ?? field;
  const ranks = useMemo(() => new Map(ranking?.gems.map((gem) => [gem.id, gem])), [ranking]);
  const { categories, sections } = useMemo(() => gemCatalog(gems ?? [], compare ? ranking : null, {
    weaponIcons, options, characterLevel, supports, search, selectedFilters, order,
  }), [gems, ranking, compare, weaponIcons, options, characterLevel, supports, search, selectedFilters, order]);
  const count = sections.reduce((total, section) => total + section.gems.length, 0);
  const countLabel = count === 1 ? "1 gem" : `${count} gems`;
  const resetResults = () => {
    results.current?.scrollTo(0, 0);
  };

  function changeSettings(change: Partial<GemOptions>) {
    if (change.sort_by_dps !== undefined) setSort(change.sort_by_dps ? 0 : 2);
    onOptionsChange({ ...options, ...change });
    resetResults();
  }

  function toggleFilter(name: string) {
    const next = name === "All" ? [] : selectedFilters.includes(name)
      ? selectedFilters.filter((value) => value !== name)
      : [...selectedFilters, name];
    setSelectedFilters(next);
    if (supports) {
      const show_supports = supportPreference(next);
      if (show_supports !== options.show_supports) onOptionsChange({ ...options, show_supports });
    }
    resetResults();
    input.current?.focus();
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="h-[min(88vh,54rem)] overflow-hidden scheme-dark shadow-2xl sm:max-w-[min(94vw,74rem)]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.focus();
        }}
      >
        <VStack gap="md" className="min-h-0">
          <HStack gap="sm">
            <DialogTitle className="shrink-0">{supports ? "Add support gem" : group === null ? "New skill" : "Choose skill gem"}</DialogTitle>
            <HStack gap="xs" fill className="overflow-x-auto [scrollbar-width:thin]">
              {selectedFilters.map((name) => (
                <Button key={name} size="xs" variant="secondary" aria-label={`Remove ${name} filter`} onClick={() => toggleFilter(name)}>
                  {name}
                  <X />
                </Button>
              ))}
            </HStack>
            {selectedFilters.length > 0 && (
              <Button size="xs" variant="ghost" onClick={() => toggleFilter("All")}>Clear filters</Button>
            )}
            <DialogClose asChild>
              <Button size="icon-sm" variant="ghost" aria-label="Close"><X /></Button>
            </DialogClose>
          </HStack>
          <HStack gap="md">
            <Input
              ref={input}
              aria-label="Search gems"
              placeholder={supports ? "Search by name or tag" : "Search by name, tag or weapon"}
              value={search}
              onChange={(event) => { setSearch(event.target.value); resetResults(); }}
            />
            <SegmentedControl
              label="Sort gems by"
              options={[metric, "Tier", "Name"]}
              optionHint={dpsHelp}
              value={sort}
              onChange={(value) => { setSort(value); resetResults(); }}
              className="h-8 shrink-0"
            />
            <GemSettingsPopover metric={metric} options={options} onChange={changeSettings} />
          </HStack>
          <HStack gap="sm" align="stretch" fill className="min-h-0 border-y">
            <VStack as="aside" gap="none" className="w-52 shrink-0 border-r">
              <VStack as="nav" aria-label="Gem categories" gap="sm" paddingY="sm" paddingX="xs" fill className="min-h-0 overflow-y-auto [scrollbar-width:thin]">
                {categories.map(({ heading, entries }) => (
                  <VStack key={heading} gap="none" as="section" aria-label={heading || undefined}>
                    {heading && (
                      <HStack gap="none" paddingX="sm" paddingY="sm" className="border-t">
                        <Text as="h3" variant="caption1" tone="secondary" weight="medium">{heading}</Text>
                      </HStack>
                    )}
                    {entries.map(({ name, count, example, checked }) => {
                      const icon = weaponIcons[name];
                      const art = icon ? { icon, game_id: null, support: false, color: null } : example;
                      return (
                        <Button
                          key={name}
                          variant="ghost"
                          size="sm"
                          aria-pressed={checked}
                          className={`h-8 ${checked ? "bg-accent" : "text-muted-foreground"}`}
                          onClick={() => toggleFilter(name)}
                        >
                          <HStack gap="sm" fill justify="between">
                            {name === "All" ? <LayoutGrid aria-hidden className="size-6" /> : <GemIcon gem={art ?? null} size="xs" />}
                            <HStack gap="none" fill>
                              <Text variant="subheadline" lines={1}>{name}</Text>
                            </HStack>
                            {checked && name !== "All" && <Check className="size-3.5 text-primary" />}
                            <Text variant="caption1" tone="tertiary" className="tabular-nums">{count}</Text>
                          </HStack>
                        </Button>
                      );
                    })}
                  </VStack>
                ))}
              </VStack>
              <HStack gap="none" padding="sm" className="border-t">
                <SpiritBalance spirit={spirit} />
              </HStack>
            </VStack>
            <VStack
              ref={results}
              role="group"
              aria-label={supports ? "Support gems" : "Skill gems"}
              gap="md" fill paddingY="sm" className="min-h-0 overflow-y-auto [scrollbar-width:thin]"
            >
              {compare && rankError && <Text variant="caption1" className="text-loss" role="alert">{rankError}</Text>}
              {!count && (
                <VStack gap="sm" align="center" padding="lg">
                  <Text tone="secondary">{error ?? (gems ? "No gems match these filters." : "Loading gems…")}</Text>
                  {gems && (search || selectedFilters.length > 0) && (
                    <Button variant="outline" size="sm" onClick={() => { setSearch(""); toggleFilter("All"); }}>
                      Reset search and filters
                    </Button>
                  )}
                </VStack>
              )}
              {sections.map(({ heading, gems }) => (
                <VStack key={heading} gap="xs" role="group" aria-label={heading}>
                  <HStack gap="sm" paddingX="sm">
                    <Text variant="caption1" weight="medium" tone="secondary">{heading}</Text>
                    <Text variant="caption1" tone="tertiary">{gems.length}</Text>
                  </HStack>
                  <Grid minItemWidth="lg" gap="xs">
                    {gems.map((gem) => (
                      <GemOption
                        key={gem.id}
                        gem={gem}
                        group={group}
                        onPick={onPick}
                        rank={ranks.get(gem.id)}
                        warning={lineageWarning(lineage.get(gem.id), group)}
                        showFit={supports && order === "tier"}
                        base={compare ? ranking?.base : undefined}
                      />
                    ))}
                  </Grid>
                </VStack>
              ))}
            </VStack>
          </HStack>
          <Grid columns={3} gap="sm" align="center">
            <Text variant="caption1" tone="secondary" role="status">{countLabel}</Text>
            <HStack gap="md" justify="center" wrap aria-label="Gem attributes">
              {Object.entries(attributes).map(([name, color]) => (
                <HStack key={name} gap="xs">
                  <HStack aria-hidden className="size-2 rounded-full" style={{ backgroundColor: gemNameColor(color) }} />
                  <Text variant="caption1" tone="secondary">{name}</Text>
                </HStack>
              ))}
            </HStack>
            <HStack justify="end">
              <ShortcutHint keys="Esc">Cancel</ShortcutHint>
            </HStack>
          </Grid>
        </VStack>
      </DialogContent>
    </Dialog>
  );
}

const GemOption = memo(function GemOption({
  gem, group, onPick, rank, showFit, base, warning,
}: {
  warning?: string;
  gem: GemInfo;
  group: number | null;
  onPick: (id: string) => void;
  rank: RankedGem | undefined;
  showFit: boolean;
  base: number | undefined;
}) {
  const tags = gem.lineage ? gem.tags.split(", ").filter((tag) => tag !== "Lineage").join(", ") : gem.tags;
  return (
    <GemHover gem={group === null ? { new_group: gem.id } : { id: gem.id, group }} art={gem}>
      <button
        type="button"
        className="min-w-0 cursor-pointer rounded-md hover:bg-accent focus-visible:bg-accent"
        onClick={() => onPick(gem.id)}
      >
        <HStack gap="sm" padding="sm">
          <GemIcon gem={gem} size="sm" />
          <VStack fill gap="none" className="min-w-0">
            <Text align="start" variant="subheadline" weight="medium" lines={1} style={{ color: gem.lineage ? lineageColor : gemNameColor(gem.color) }}>
              {gem.name}
            </Text>
            <HStack gap="xs">
              {gem.lineage && <LineageBadge />}
              <Text align="start" variant="caption1" tone="tertiary" lines={1}>{[gem.lineage ? null : gem.gem_type, tags].filter(Boolean).join(" · ")}</Text>
            </HStack>
            {warning && <Text align="start" variant="caption1" className="text-loss">{warning}. Only one copy per build.</Text>}
          </VStack>
          {gem.tier !== null && <Text align="start" variant="caption1" tone="secondary">T{gem.tier}</Text>}
          {showFit && rank && <Text align="start" variant="caption1" tone="secondary">{rank.can_support ? "Fits" : "Incompatible"}</Text>}
          {base !== undefined && <GemChange value={rank?.value ?? null} base={base} />}
        </HStack>
      </button>
    </GemHover>
  );
});

function GemChange({ value, base }: { value: number | null; base: number }) {
  if (value === null || value === base) return null;
  const gain = value > base;
  const text = base > 0 ? `${gain ? "+" : "−"}${Math.abs((value / base - 1) * 100).toFixed(1)}%` : `${gain ? "+" : "−"}${Math.abs(value - base).toFixed(0)}`;
  return (
    <Text variant="caption1" weight="medium" className={`shrink-0 tabular-nums ${gain ? "text-gain" : "text-loss"}`}>
      {text}
    </Text>
  );
}
