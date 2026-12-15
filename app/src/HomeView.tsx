import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { ArrowRight, Network } from "lucide-react";
import { ClassPortrait } from "@/ClassPortrait";
import { HStack, VStack } from "@/components/ui/layout";
import { ListRow } from "@/components/ui/list-row";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Text } from "@/components/ui/text";
import { formatStat, items, type CalcResult, type TreeLayout } from "@/engine";
import { PaperDoll } from "@/items/ItemsView";
import { labelColor } from "@/lib/label-color";
import { groupGem, GroupIcon } from "@/skills/GemIcon";
import { EmptySkills } from "@/skills/EmptySkills";
import { GemHover } from "@/skills/GemTooltip";
import { useSkills } from "@/skills/SkillData";
import { NodeHover } from "@/tree/NodeTooltip";
import { useEngine } from "@/use-engine";

type Open = (target: { id: "items"; slot?: string } | { id: "skills"; group?: number | "new" } | { id: "tree" }) => void;

const resources = [
  ["Life", "Life"], ["EnergyShield", "Energy shield"], ["Mana", "Mana"],
  ["Spirit", "Spirit"], ["TotalEHP", "Effective HP"],
];

function SkillHover({ index, children }: { index: number | null; children: ReactElement }) {
  const { value } = useSkills();
  if (index == null || !value) return children;
  const group = value.groups[index];
  const gem = groupGem(group, group.main_skill);
  if (!gem?.has_tooltip) return children;
  return <GemHover gem={{ group: index, gem: group.gems.indexOf(gem) }} art={gem}>{children}</GemHover>;
}

function Summary({ result }: { result: CalcResult }) {
  const { character, display } = result.stats;
  const { value: skills } = useSkills();
  const main = skills?.main_group == null ? null : skills.groups[skills.main_group];
  const byKey = new Map(display.map(stat => [stat.key, stat]));
  const damage = byKey.get("CombinedDPS") ?? display.find(stat => /^With.+DPS$/.test(stat.key))
    ?? byKey.get("TotalDPS") ?? byKey.get("AverageDamage") ?? byKey.get("FullDPS");
  return (
    <VStack as="section" gap="md" padding="md" className="rounded-lg border bg-background/50">
      <HStack gap="md" justify="between" wrap>
        <SkillHover index={skills?.main_group ?? null}>
          <HStack gap="md" tabIndex={main ? 0 : undefined} className="min-w-0 max-w-full rounded-md focus-visible:ring-2 focus-visible:ring-ring">
            {main && <GroupIcon group={main} skill={main.main_skill} size="lg" />}
            <VStack gap="xs" className="min-w-0">
              <Text variant="footnote" tone="secondary">Main skill</Text>
              <Text as="h2" variant="title2" lines={2}>{character.main_skill || "Choose a skill"}</Text>
            </VStack>
          </HStack>
        </SkillHover>
        {damage && !character.main_skill_disabled && (
          <VStack gap="none" align="end">
            <Text variant="footnote" tone="secondary">{damage.label}</Text>
            <Text as="strong" variant="title1" className="tabular-nums">{formatStat(damage)}</Text>
          </VStack>
        )}
      </HStack>
      {character.main_skill_disabled && <Text variant="footnote" className="text-loss">{character.main_skill_disabled}</Text>}
      <HStack gap="md" wrap justify="between" className="border-t" paddingY="sm">
        {resources.map(([key, label]) => {
          const stat = byKey.get(key);
          if (!stat) return null;
          const free = key === "Spirit" && byKey.get("SpiritUnreserved");
          return (
            <VStack gap="xs" key={key}>
              <Text variant="footnote" tone="secondary" style={{ color: labelColor(stat.color) }}>
                {free ? "Free spirit" : label}
              </Text>
              <Text as="strong" variant="title3" className="tabular-nums">
                {free && <Text as="span" variant="title3" className={free.value < 0 ? "text-loss" : undefined}>{formatStat(free)} / </Text>}
                {formatStat(stat)}
              </Text>
            </VStack>
          );
        })}
      </HStack>
    </VStack>
  );
}

function SectionLink({ label, open }: { label: string; open: () => void }) {
  return (
    <Text as="h2" variant="headline">
      <button type="button" onClick={open} className="rounded-sm hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
        <HStack gap="xs">{label}<ArrowRight aria-hidden className="size-4 text-muted-foreground" /></HStack>
      </button>
    </Text>
  );
}

function SkillList({ onOpen }: { onOpen: Open }) {
  const { value, error } = useSkills();
  if (!value) return <Text tone="secondary">{error ?? "Loading skills…"}</Text>;
  if (!value.groups.length) return (
    <EmptySkills compact description="Choose a skill gem to see its stats and available supports."
      onAdd={() => onOpen({ id: "skills", group: "new" })} />
  );
  return (
    <VStack as="ul" gap="none" className="divide-y">
      {value.groups.map((group, index) => {
        const supports = group.gems.filter(gem => gem.support);
        const label = group.display_label || "Empty skill";
        return (
          <li key={index}>
            <SkillHover index={index}>
              <ListRow
                leading={<GroupIcon group={group} skill={group.main_skill} size="sm" />}
                title={label}
                subtitle={supports.length ? supports.map(gem => gem.enabled ? gem.name : `${gem.name} (off)`).join(", ") : null}
                trailing={!group.enabled ? "Off" : index === value.main_group ? "Main" : undefined}
                className={group.enabled ? undefined : "opacity-60"}
                onClick={() => onOpen({ id: "skills", group: index })}
              />
            </SkillHover>
          </li>
        );
      })}
    </VStack>
  );
}

function Passives({ result, layout }: { result: CalcResult; layout: TreeLayout }) {
  const allocated = new Map(result.allocation.nodes.map(node => [node.id, node]));
  const picks = layout.nodes.filter(node => allocated.has(node.id) && (node.kind === "Keystone" || node.kind === "Notable"));
  if (!picks.length) return <Text tone="secondary" variant="subheadline">No keystones or notables allocated yet.</Text>;
  return (
    <HStack as="ul" gap="sm" wrap>
      {picks.map(node => {
        const chosen = allocated.get(node.id)?.chosen;
        const { name } = chosen ?? node;
        const sprite = layout.sprites[chosen?.icon ?? ""] ?? layout.sprites[node.icon ?? ""];
        return (
          <li key={node.id}>
            <NodeHover id={node.id}>
              <HStack gap="xs" tabIndex={0} aria-label={name} className="cursor-help rounded-full ring-1 ring-border hover:ring-primary focus-visible:ring-primary">
                {sprite ? <ClassPortrait size={32} version={layout.version} sprite={sprite} /> : <Network className="size-8" />}
                {node.kind === "Keystone" && <HStack paddingX="sm" gap="none"><Text variant="footnote">{name}</Text></HStack>}
              </HStack>
            </NodeHover>
          </li>
        );
      })}
    </HStack>
  );
}

export function HomeView({ result, layout, about, points, onOpen }: {
  result: CalcResult;
  layout: TreeLayout | null;
  about: string;
  points: ReactNode;
  onOpen: Open;
}) {
  const gear = useEngine(items, [result]);
  const { value: skills } = useSkills();
  const equipmentPanel = useRef<HTMLElement>(null);
  const skillsPanel = useRef<HTMLElement>(null);
  const emptySkills = skills?.groups.length === 0;
  const [widePassives, setWidePassives] = useState(false);
  useLayoutEffect(() => {
    const equipment = equipmentPanel.current;
    const panel = skillsPanel.current;
    if (!equipment || !panel) return;
    const measure = () => {
      const gearBounds = equipment.getBoundingClientRect();
      const skillBounds = panel.getBoundingClientRect();
      setWidePassives(gearBounds.top === skillBounds.top && (emptySkills || skillBounds.height <= gearBounds.height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(equipment);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [emptySkills]);
  const passives = (
    <VStack as="section" gap="sm" style={{ containerType: "inline-size" }}>
      <SectionLink label="Passive tree" open={() => onOpen({ id: "tree" })} />
      {layout?.version === result.allocation.version ? <Passives result={result} layout={layout} />
        : <Text tone="secondary">Loading passives…</Text>}
      {points}
    </VStack>
  );
  return (
    <ScrollArea className="min-h-0 flex-1">
      <VStack align="center" gap="none" padding="md">
        <VStack gap="md" className="w-full" style={{ maxWidth: "clamp(64rem, 52vw, 84rem)" }}>
          <Text tone="secondary" variant="subheadline">{about}</Text>
          <Summary result={result} />
          <HStack align={emptySkills && widePassives ? "stretch" : "start"} gap="lg" wrap>
            <VStack gap="md" className="min-w-64 max-w-full" style={{ "--equipment-cell": "clamp(24px, min(2.2vw, 4.4vh), 60px)" } as CSSProperties}>
              <VStack as="section" ref={equipmentPanel} gap="sm">
                <SectionLink label="Equipment" open={() => onOpen({ id: "items" })} />
                {gear.value ? <PaperDoll items={gear.value} selected={null} onSelect={slot => onOpen({ id: "items", slot })} />
                  : <Text tone="secondary">{gear.error ?? "Loading equipment…"}</Text>}
              </VStack>
              {!widePassives && passives}
            </VStack>
            <VStack as="section" ref={skillsPanel} fill gap="sm" className="min-w-60">
              <SectionLink label="Skills" open={() => onOpen({ id: "skills" })} />
              <SkillList onOpen={onOpen} />
            </VStack>
          </HStack>
          {widePassives && passives}
        </VStack>
      </VStack>
    </ScrollArea>
  );
}
