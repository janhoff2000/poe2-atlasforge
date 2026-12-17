import { Info, ListOrdered } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { HelpButton } from "@/components/ui/help-button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { itemBases, itemStatGains, type DisplayStat, type ItemSlot } from "@/engine";
import { labelColor } from "@/lib/label-color";
import { useEngine } from "@/use-engine";
import { statGoals } from "./stat-goals";
import { RegexOutput } from "./RegexView";
import { initialModifiers, modifierTerms, toggleTerms } from "./vendor-regex";

type Advice = Awaited<ReturnType<typeof itemStatGains>>;
type Metric = Advice["baseline"][number];
type AdviceProps = { slot: ItemSlot; display: DisplayStat[] };
const labels: Record<string, string> = {
  ...statGoals, FireResist: "Fire", ColdResist: "Cold", LightningResist: "Lightning", ChaosResist: "Chaos",
  EffectiveMovementSpeedMod: "Move speed", Str: "Strength", Dex: "Dexterity", Int: "Intelligence",
  ManaRegenRecovery: "Mana regen/s", StunAvoidChance: "Stun avoidance", StunThreshold: "Stun threshold",
};

function amount({ stat, value }: Metric, delta = false) {
  const format: Intl.NumberFormatOptions = { maximumSignificantDigits: 4, signDisplay: delta ? "always" : "auto" };
  if (stat === "EffectiveMovementSpeedMod") format.style = "percent";
  return value.toLocaleString(undefined, format) + (stat.endsWith("Resist") || stat === "StunAvoidChance" ? "%" : "");
}

function gearTip(slot: ItemSlot, advice: Advice) {
  const has = (pattern: RegExp) => advice.gains.some(row => pattern.test(row.modifier));
  if (slot.place === "Boots" && has(/movement speed/i)) return "Look for movement speed alongside life or resistances. It helps you reposition between attacks.";
  if (advice.baseline.some(metric => metric.stat === "Spirit")) return "Check minion skill levels and Spirit. Extra Spirit only helps if it lets you reserve another skill or minion.";
  if (slot.place.startsWith("Weapon") && has(/spell skills|cast speed/i)) return "Compare spell levels with cast speed. Check that you can sustain the higher mana cost.";
  if (slot.place.startsWith("Weapon") && has(/increased physical damage/i)) return "Flat physical damage and increased physical damage work together. Compare them with elemental rolls for your skill.";
  if (advice.baseline.some(metric => metric.missing && metric.stat !== "ChaosResist")) return "Look for missing elemental resistances first. PoB counts only the part of a roll that fits under your cap.";
  return "Keep your resistances capped when swapping gear. Compare life and the defences your build already scales.";
}

function MetricRow({ metrics, label }: { metrics: (Metric & { color?: string })[]; label: string }) {
  if (!metrics.length) return null;
  return <HStack as="section" aria-label={label} wrap align="stretch" paddingY="sm" className="divide-x">
    {metrics.map(metric => <VStack key={metric.stat} fill gap="xs" paddingX="md" paddingY="xs"
      className={metric.stat.endsWith("Resist") ? "min-w-40" : "min-w-28"}>
      <Text variant="subheadline" weight="medium" tone="secondary" style={{ color: metric.color }}>{labels[metric.stat]}</Text>
      <HStack gap="sm" align="baseline" wrap>
        <Text variant="callout" weight="semibold" className="tabular-nums">{amount(metric)}</Text>
        {!!metric.missing && <Text variant="footnote" className="text-loss">{metric.missing}% short</Text>}
      </HStack>
    </VStack>)}
  </HStack>;
}

function BuildSummary({ advice, slot, display }: AdviceProps & { advice: Advice }) {
  const colors = new Map(display.filter(stat => stat.color).map(stat => [stat.key, stat.color]));
  const metrics = advice.baseline.map(metric => ({
    ...metric, color: labelColor(colors.get(metric.stat) ?? colors.get("Spec:" + metric.stat + "Inc") ?? null),
  }));
  const isResistance = (metric: Metric) => metric.stat.endsWith("Resist");
  return <VStack gap="none" className="divide-y rounded-lg border bg-background">
    <MetricRow label="Build stats" metrics={metrics.filter(metric => !isResistance(metric))} />
    <MetricRow label="Resistances" metrics={metrics.filter(isResistance)} />
    <HStack paddingX="md" paddingY="sm">
      <Text variant="footnote" tone="secondary"><strong>Gear tip · </strong>{gearTip(slot, advice)}</Text>
    </HStack>
  </VStack>;
}

function PreviewBase({ slot, base, setBase }: { slot: ItemSlot; base: string | null; setBase: (base: string | null) => void }) {
  const { value, error } = useEngine(() => itemBases(slot.name), [slot.name]);
  const automatic = "Automatic";
  return <HStack gap="sm" wrap>
    <Text variant="subheadline" tone="secondary">Preview base</Text>
    <SearchableSelect size="sm" label="Preview base" value={base ?? automatic} options={[automatic, ...value ?? []]}
      searchPlaceholder="Search bases…" emptyMessage="No matching bases."
      onValueChange={name => setBase(name === automatic ? null : name)} />
    <HelpButton icon={Info} label="preview base"
      hint="Automatic picks a sample base for your level and build. Found an item? Select its base to see which prefixes and suffixes to look for without equipping it." />
    {error && <Text role="alert" className="text-loss">{error}</Text>}
  </HStack>;
}

function Rankings({ slot, display, goal, base }: AdviceProps & { goal: string; base: string | null }) {
  const { value, error } = useEngine(() => itemStatGains(slot.name, goal, base), [slot, goal, base]);
  const [selection, setSelection] = useState<string[] | null>(null);
  if (error) return <Text role="alert" className="text-loss">{error}</Text>;
  if (!value) return <Text role="status" tone="secondary">Testing modifiers in Path of Building…</Text>;
  const selected = selection ?? initialModifiers(value.gains.map(row => row.modifier));
  return <>
    {(value.preview_base || value.preview_weapon) && <Text variant="subheadline" tone="secondary">
      {value.skill && <strong>{value.skill} · </strong>}
      {value.preview_base && <>Testing modifiers on <strong>{value.preview_base}</strong>. </>}
      {value.preview_weapon && <>Assuming <strong>{value.preview_weapon}</strong> in your empty main hand.</>}
    </Text>}
    {goal === "Build" && <BuildSummary advice={value} slot={slot} display={display} />}
    {!value.gains.length ? <Text role="status" tone="secondary">
      No tested modifier improved this goal. Try another goal or check your skill and configuration.
    </Text> : <>
      <RegexOutput terms={selected.flatMap(modifierTerms)} />
      <Grid columns={{ base: 1, md: 2 }} align="start" gap="lg" className="max-h-[42vh] overflow-y-auto">
        {["prefix", "suffix"].map(kind => {
          const rows = value.gains.filter(row => row.kind === kind);
          return <VStack key={kind} as="section" gap="sm" className="min-w-0">
            <HStack gap="sm" justify="between">
              <Text as="h3" variant="headline">{kind === "prefix" ? "Prefixes" : "Suffixes"}</Text>
              <Text variant="footnote" tone="secondary">{rows.length} improvements</Text>
            </HStack>
            {!rows.length && <Text variant="footnote" tone="secondary">No gains for this goal.</Text>}
            <VStack as="ol" gap="none" className="divide-y border-y">
              {rows.map((row, index) => {
                const { modifier, changes } = row;
                return (
                  <HStack as="li" key={index} gap="sm" paddingY="sm" paddingX="xs">
                    <Checkbox aria-label={modifier} checked={selected.includes(modifier)}
                      onCheckedChange={() => setSelection(toggleTerms(selected, [modifier]))} />
                    <VStack gap="xs" fill>
                      <Text variant="subheadline" title={`This roll tier starts at item level ${row.tier_level}`}>{modifier}</Text>
                      {row.priority && <Text variant="caption1" tone="secondary">Priority · {row.priority}</Text>}
                      <HStack gap="sm" wrap>
                        {changes.map(change => <Text key={change.stat} variant="caption1" className={change.value > 0 ? "text-gain" : "text-loss"}>
                          {amount(change, true)} {labels[change.stat]}
                        </Text>)}
                      </HStack>
                    </VStack>
                  </HStack>
                );
              })}
            </VStack>
          </VStack>;
        })}
      </Grid>
    </>}
    <Text variant="footnote" tone="secondary">
      Estimated item level {value.character_level} matches your character level. PoB tests one modifier at a time using a mid-range roll
      from the highest eligible tier. Actual drops can vary.
    </Text>
  </>;
}

export function StatAdvice({ slot, display }: AdviceProps) {
  const [goal, setGoal] = useState("Build");
  const [base, setBase] = useState<string | null>(null);
  return <Dialog>
    <DialogTrigger asChild>
      <Button variant="outline" size="sm"><ListOrdered /> Stats to look for</Button>
    </DialogTrigger>
    <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>Stats to look for · {slot.label}</DialogTitle>
        {slot.item ? <HStack gap="xs">
          <DialogDescription>{slot.item.name}</DialogDescription>
          <HelpButton icon={Info} label="equipped item"
            hint={`Your build has ${slot.item.title || slot.item.name} equipped in ${slot.label}. ${slot.item.base ? "The " + slot.item.base + " base" : "Its base"} determines which rare prefixes and suffixes PoB tests. PoB adds one modifier at a time to a copy, keeping your current stats intact.`} />
        </HStack> : <DialogDescription>Preview upgrades for your build without equipping anything.</DialogDescription>}
      </DialogHeader>
      <HStack gap="lg" wrap>
        <HStack gap="sm">
          <Text variant="subheadline" tone="secondary">Optimize for</Text>
          <Select value={goal} onValueChange={setGoal}>
            <SelectTrigger aria-label="Stat to improve" size="sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Build">Your build</SelectItem>
              {Object.entries(statGoals).map(([field, label]) =>
                <SelectItem key={field} value={field}>{label === "EHP" ? "Effective hit pool" : label}</SelectItem>)}
            </SelectContent>
          </Select>
          <HelpButton icon={Info} label="optimization goal"
            hint="Your build combines PoB gains in damage, survivability, movement speed and Spirit with gearing priorities like missing resistances, skill scaling and unmet requirements. Priority labels explain the extra weight. Choose a single stat like Life to rank only by gains to that stat." />
        </HStack>
        {!slot.item && <PreviewBase slot={slot} base={base} setBase={setBase} />}
      </HStack>
      <Rankings key={goal + (slot.item?.id ?? base)} slot={slot} display={display} goal={goal} base={slot.item ? null : base} />
    </DialogContent>
  </Dialog>;
}
