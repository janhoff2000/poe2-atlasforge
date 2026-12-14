import { useState } from "react";
import { VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import type { BuildStats, DisplayStat } from "@/engine";
import { StatRow } from "./StatRow";

const sections = [
  "Offense", "Attributes", "Max hit taken", "Resources", "Mitigation", "Resistances", "Movement", "Utility",
] as const;

type Section = typeof sections[number];

function sectionFor({ key, group }: DisplayStat): Section {
  if (group === 0 || /^(MainHandAccuracy|OffHandAccuracy|FullDPS|FullDotDPS|SkillDPS)$/.test(key)) return "Offense";
  if (/^(Req)?(Str|Dex|Int)$|^(Devotion|Tribute)$/.test(key)) return "Attributes";
  if (key.endsWith("MaximumHitTaken")) return "Max hit taken";
  if (/^(Spec:)?(Life|Mana|EnergyShield|Ward|Nightguard|ReservedNightguard|Spirit|Rage|Net|TotalBuildDegen|TotalNetRegen)/.test(key)) return "Resources";
  if (/Resist(OverCap)?$/.test(key)) return "Resistances";
  if (/MovementSpeed/.test(key)) return "Movement";
  if (/Evasion|EvadeChance|Deflect|Armour|DamageReduction|BlockChance|DodgeChance|SuppressionChance|GuardAbsorb|TotalEHP|PvPTotalTakenHit/.test(key)) return "Mitigation";
  return "Utility";
}

export function StatList({ stats }: { stats: BuildStats }) {
  const [pin, setPin] = useState<string | null>(null);
  const byKey = new Map(stats.display.map(stat => [stat.key, stat]));
  if (pin && !byKey.get(pin)?.details.length) setPin(null);
  const groups = new Map<Section, DisplayStat[]>(sections.map(title => [title, []]));
  for (const stat of stats.display) {
    if (stat.key.startsWith("Req") && byKey.has(stat.key.slice(3))) continue;
    groups.get(sectionFor(stat))?.push(stat);
  }

  return (
    <VStack gap="none" paddingX="md" className="divide-y">
      {Array.from(groups, ([title, rows]) => rows.length > 0 && (
        <VStack as="section" key={title} gap="xs" paddingY="sm" aria-label={title}>
          <Text as="h2" variant="footnote" weight="semibold">{title}</Text>
          <VStack as="ul" gap="none">
            {rows.map(stat => {
              const req = "Req" + stat.key;
              return (
                <StatRow key={stat.key} stat={stat} pin={pin} setPin={setPin}
                  required={stats.output[req]} unmet={byKey.get(req)} />
              );
            })}
          </VStack>
        </VStack>
      ))}
    </VStack>
  );
}
