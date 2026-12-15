import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FloatingPanel } from "@/components/ui/floating-panel";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Text } from "@/components/ui/text";
import { calculatorsLabel } from "./label";
import { calculations, editCalcs, type CalcResult, type CalcSection } from "@/engine";
import { useSkills } from "@/skills/SkillData";
import { useEngine } from "@/use-engine";
import { CalculationControls } from "./CalculationControls";
import { CalculationTable, statLabel, titleFor } from "./CalculationTable";

const groups = ["All", "Offence", "Resources", "Defence"];

function category(section: CalcSection) {
  return section.id === "DamageTaken" ? 3 : section.group;
}

function wide(section: CalcSection) {
  return section.id === "SkillSelect" || section.parts.some(part => part.rows.some(row => row.cells.length > 1));
}

function matches(section: CalcSection, query: string) {
  return titleFor(section).toLowerCase().includes(query) || section.parts.some(part =>
    part.title.toLowerCase().includes(query) || part.rows.some(row =>
      row.label.toLowerCase().includes(query) || statLabel(row.label).toLowerCase().includes(query) || row.cells.some(cell => cell.value.toLowerCase().includes(query))));
}

export function CalcsView({ active, result, onResult }: {
  active: boolean; result: CalcResult | null; onResult: (result: CalcResult) => void;
}) {
  const [floating, setFloating] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [group, setGroup] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const needed = active || floating.length > 0;
  const { value, error } = useEngine(needed && result ? calculations : null, [needed, result]);
  const { value: skills } = useSkills();
  if (!needed) return null;
  const main = skills?.main_group;
  const selected = main != null ? skills?.groups[main] : null;
  const skill = selected?.skills[selected.main_skill];
  const sidebar = { mainSocketGroup: main, mainSkill: selected?.main_skill, statSet: skill?.stat_set, mainSkillPart: skill?.part };
  const different = value?.controls.some(field => {
    const index = sidebar[field.id as keyof typeof sidebar];
    return index != null && Number(field.value) !== index + 1;
  });
  const query = filter.trim().toLowerCase();
  const sections = value?.sections ?? [];
  const visible = sections.filter(s => !floating.includes(s.id) && (!group || category(s) === group) && matches(s, query));

  async function change(id: string, selection: string) {
    setBusy(true);
    setFailure("");
    try {
      onResult(await editCalcs(id, selection));
    } catch (reason) {
      setFailure(String(reason));
    } finally {
      setBusy(false);
    }
  }

  function table(section: CalcSection) {
    const pinned = floating.includes(section.id);
    return <CalculationTable key={section.id} section={section} query={pinned ? "" : query} floating={pinned}
      toggle={() => setFloating(pinned ? floating.filter(id => id !== section.id) : [...floating, section.id])} />;
  }

  return (
    <>
      {active && (
        <VStack gap="none" fill className="min-h-0">
          <VStack padding="md" gap="md" className="border-b">
            <HStack gap="md" wrap>
              <Text variant="title3">{calculatorsLabel}</Text>
              <Text variant="footnote" tone="secondary">Select an underlined value to see how it was calculated.</Text>
              {!!floating.length && <Button variant="ghost" size="sm" onClick={() => setFloating([])}>Dock all</Button>}
            </HStack>
            {value && (
              <HStack gap="md" align="center" wrap>
                <VStack gap="none" fill className="min-w-[min(100%,680px)]">
                  {different && <HStack gap="sm" wrap>
                    <Text variant="footnote">Viewing a different skill or part. Sidebar · {result?.stats.character.main_skill}</Text>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => change("matchSidebar", "")}>Match sidebar</Button>
                  </HStack>}
                  <CalculationControls controls={value.controls} change={change} disabled={busy} />
                </VStack>
                <HStack gap="md" wrap>
                  <SegmentedControl label="Calculation category" options={groups} value={group} onChange={setGroup} />
                  <Input type="search" className="h-7 w-60" aria-label="Search calculations" placeholder="Find a stat or effect" value={filter}
                    onChange={(e) => setFilter(e.target.value)} onKeyDown={e => { if (e.key === "Escape") setFilter(""); }} />
                </HStack>
              </HStack>
            )}
          </VStack>
          <ScrollArea key={group} className="min-h-0 flex-1">
            <VStack gap="md" padding="md">
              {(failure || error) && <Text role="alert" variant="footnote" className="text-loss">{failure || error}</Text>}
              {!value && !error && <Text tone="secondary">Loading calculations…</Text>}
              {value && !visible.length && (
                <HStack gap="sm">
                  <Text variant="subheadline" tone="secondary">No matching sections in this view.</Text>
                  <Button size="sm" variant="outline" onClick={() => { setGroup(0); setFilter(""); setFloating([]); }}>Show all</Button>
                </HStack>
              )}
              {groups.slice(1).map((name, index) => {
                const batch = visible.filter(s => category(s) === index + 1);
                if (!batch.length) return null;
                const narrow = batch.filter(s => !wide(s));
                const matrices = batch.filter(wide);
                return (
                  <VStack gap="sm" key={name} className="shrink-0">
                    {!group && <Text variant="subheadline" weight="semibold">{name}</Text>}
                    <HStack gap="md" align="start" wrap>
                      {!!matrices.length && (
                        <VStack gap="sm" fill className="min-w-[min(100%,680px)] max-w-5xl">
                          {matrices.map(table)}
                        </VStack>
                      )}
                      {!!narrow.length && (
                        <Grid gap="sm" fill minItemWidth="xl" align="start" className="min-w-[min(100%,648px)]">
                          {narrow.map(table)}
                        </Grid>
                      )}
                    </HStack>
                  </VStack>
                );
              })}
            </VStack>
          </ScrollArea>
        </VStack>
      )}
      {floating.map((id, index) => {
        const section = sections.find(s => s.id === id);
        return section && <FloatingPanel index={index} key={id} wide={wide(section)}>{table(section)}</FloatingPanel>;
      })}
    </>
  );
}
