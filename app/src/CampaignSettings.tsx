import { useState } from "react";
import { pointSummary } from "./point-summary";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HStack, VStack } from "@/components/ui/layout";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SummaryStat } from "@/components/ui/summary-stat";
import { Text } from "@/components/ui/text";
import { LabeledCheckbox } from "@/skills/LabeledCheckbox";
import type { ConfigEdit, Configuration, PassivePoints } from "@/engine";

type Preset = Configuration["presets"][number];
const storageKey = "atlasforge.campaignPresets.v1";

function loadPresets(): { saved: Preset[]; error: string } {
  try {
    const saved: Preset[] = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(saved) || !saved.every(p => typeof p?.name === "string" && p.values && typeof p.values === "object")) {
      throw new Error("Invalid campaign presets.");
    }
    return { saved, error: "" };
  } catch (error) {
    return { saved: [], error: String(error) };
  }
}

export function CampaignSettings({ data, points, level, busy, edit, setLevel }: {
  data: Configuration; points: PassivePoints; level: number; busy: boolean;
  edit: (edit: ConfigEdit) => void; setLevel: (level: number) => void;
}) {
  const [{ saved, error }, setStorage] = useState(loadPresets);
  const [selected, setSelected] = useState("");
  const [useLevel, setUseLevel] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const choices = [...data.presets, ...saved];
  const preset = choices.find(p => p.name === selected);
  const penalty = data.fields.find(f => f.id === "resistancePenalty");
  const summary = pointSummary(points);
  const suggestion = data.presets.find(p => p.name === points.suggested_campaign);
  const guidance = !preset ? summary.explanation ?? "Choose a campaign preset or select the rewards you earned below."
    : saved.includes(preset) ? "Restores the saved rewards, choices and resistance penalty for this variant."
    : preset.level == null ? "Selects rewards once using area levels. Keeps your choices and resistance penalty."
    : preset.level === 1 ? "Clears rewards and choices and resets the resistance penalty."
    : "Includes optional rewards. Keeps choices through this stage and clears later ones.";
  const duplicate = choices.some(p => p.name.toLowerCase() === name?.trim().toLowerCase());
  const over = points.passives.used > points.level_limit || points.weapon_sets.some(set => set.used > points.set_limit);

  function choose(value: string) {
    setSelected(value);
    setRemoving(false);
    setUseLevel(false);
    setName(null);
  }

  function store(next: Preset[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setStorage({ saved: next, error: "" });
      choose("");
    } catch (err) {
      setStorage({ saved, error: String(err) });
    }
  }

  function save() {
    if (!name?.trim() || duplicate) return;
    const values = Object.fromEntries(data.fields.filter(f => f.section === "Quest Rewards" || f.id === "resistancePenalty")
      .map(f => [f.id, f.value]));
    store([...saved, { name: name.trim(), level, values, points: points.quest_points }]);
  }

  return <VStack gap="sm" padding="md" className="border-t">
    <HStack gap="sm" justify="between" wrap>
      <Text variant="subheadline" weight="medium">Character level{points.automatic_level && " (automatic)"}</Text>
      <NumberStepper label="Character level" min={1} max={100} maxLength={3} strictMax value={level} disabled={busy} onCommit={setLevel} />
    </HStack>
    <HStack gap="sm" wrap>
      <Select value={selected} onValueChange={choose} disabled={busy}>
        <SelectTrigger aria-label="Campaign preset" className="min-w-48"><SelectValue placeholder="Choose campaign preset" /></SelectTrigger>
        <SelectContent>
          {choices.map(p => <SelectItem key={p.name} value={p.name}>{p.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button variant="outline" disabled={busy || !!points.manual_budget || summary.incomplete} onClick={() => {
        choose(""); setName("");
      }}>Save as preset</Button>
      {preset && saved.includes(preset) && <Button variant="ghost" onClick={() => setRemoving(true)}>Delete preset</Button>}
    </HStack>
    {removing && <HStack gap="sm" wrap>
      <Text variant="footnote">Delete “{selected}” from this device?</Text>
      <Button variant="outline" onClick={() => setRemoving(false)}>Cancel</Button>
      <Button variant="destructive" onClick={() => store(saved.filter(p => p.name !== selected))}>Delete</Button>
    </HStack>}
    {name !== null && <VStack gap="xs">
      <HStack gap="sm">
        <Input autoFocus aria-label="Preset name" placeholder="Preset name" value={name} maxLength={60}
          onChange={e => setName(e.target.value)} />
        <Button disabled={busy || !name.trim() || duplicate} onClick={save}>Save</Button>
        <Button variant="ghost" onClick={() => setName(null)}>Cancel</Button>
      </HStack>
      <Text variant="footnote" tone="secondary">{duplicate ? "Choose a unique name." : "Save the current level, rewards and resistance penalty on this device for reuse across builds."}</Text>
    </VStack>}
    {error && <Text variant="footnote" className="text-loss" role="alert">{error}</Text>}
    {preset && !removing && <VStack gap="sm" padding="sm" className="rounded-md border bg-background">
      <Text variant="subheadline" weight="medium">Preset preview</Text>
      <HStack gap="xl" wrap>
        <SummaryStat label="Quest points" value={preset.points} />
        {preset.values.resistancePenalty && penalty && <SummaryStat label="Resistance penalty" value={penalty.options[Number(preset.values.resistancePenalty) - 1]} />}
      </HStack>
      <Text variant="footnote" tone="secondary">{guidance}</Text>
      {preset.level != null && <LabeledCheckbox checked={useLevel} onChange={setUseLevel} label={`Also set character level to ${preset.level}`} />}
      <HStack>
        <Button disabled={busy} onClick={() => {
          edit({ action: "applyCampaign", values: preset.values, level: useLevel ? preset.level : null });
          choose("");
        }}>Apply preset</Button>
        {suggestion && <Button variant="outline" disabled={busy} onClick={() => choose("")}>Back to suggestion</Button>}
      </HStack>
    </VStack>}
    {!preset && suggestion ? <VStack gap="sm" padding="sm" className="rounded-md border bg-background">
      <Text variant="subheadline" weight="medium">Suggested preset for this import</Text>
      <HStack gap="xl" wrap>
        <SummaryStat label="Campaign" value={suggestion.name} />
        <SummaryStat label="Quest points" value={suggestion.points} />
      </HStack>
      <Text variant="footnote" tone="secondary">
        Your level and passive tree suggest this stage. The import didn’t list passive point rewards.
        Apply just those rewards to keep your level, resistance penalty and other quest choices.
      </Text>
      <HStack wrap gap="sm">
        <Button disabled={busy} onClick={() => {
          const values = Object.fromEntries(data.fields.filter(f => f.quest_points != null)
            .map(f => [f.id, suggestion.values[f.id]]));
          edit({ action: "applyCampaign", values, level: null });
        }}>Apply point rewards only</Button>
        <Button variant="outline" disabled={busy} onClick={() => choose(suggestion.name)}>Preview full preset</Button>
      </HStack>
    </VStack> : !preset && <Text variant="footnote" tone="secondary">{guidance}</Text>}
    {points.manual_budget && <HStack gap="sm" wrap>
      <Text variant="footnote">Saved manual totals override quest points until you apply a preset or switch to rewards.</Text>
      <Button variant="outline" disabled={busy} onClick={() => edit({ action: "automaticPoints" })}>Use quest rewards</Button>
    </HStack>}
    <HStack gap="xl" wrap>
      <SummaryStat label="Passives spent" value={summary.spent} />
      {!points.manual_budget && <>
        <SummaryStat label="From leveling" value={points.level_points} />
        <SummaryStat label="From quests" value={summary.questPoints} />
        {points.extra_points !== 0 && <SummaryStat label="Bonus points" value={points.extra_points} />}
      </>}
      <SummaryStat label="Limit per weapon set" value={summary.setLimit} />
    </HStack>
    {over && <Text variant="footnote" tone="secondary">Your tree exceeds this budget. Existing nodes stay allocated.</Text>}
  </VStack>;
}
