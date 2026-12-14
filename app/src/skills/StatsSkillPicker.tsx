import { useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { HStack, VStack } from "@/components/ui/layout";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { type CalcResult, editSkills, type SkillEdit, type SocketGroup } from "@/engine";
import { useSkills } from "./SkillData";
import { SkillOption } from "./GemIcon";
import { SkillVariants } from "./SkillVariants";
import { SkillUnavailable } from "./SkillUnavailable";

/**
 * PoB's main skill controls at the top of its sidebar: which skill the stat column is calculated
 * for, which of its skills when it grants several, and why PoB turned it off.
 */
export function StatsSkillPicker({ result, onResult }: { result: CalcResult | null; onResult: (result: CalcResult) => void }) {
  const { value: skills, error: loadError, set: setSkills } = useSkills();
  const [editError, setEditError] = useState<string | null>(null);
  const busyRef = useRef(false);

  async function choose(edit: SkillEdit) {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const change = await editSkills(edit);
      setSkills(change.skills);
      setEditError(change.message);
      if (change.result) onResult(change.result);
    } catch (err) {
      setEditError(String(err));
    } finally {
      busyRef.current = false;
    }
  }

  const groups = skills?.groups ?? [];
  const main = skills?.main_group ?? null;
  const group = main === null ? null : groups[main];
  const skill = group?.skills[group.main_skill];
  const disabled = result?.stats.character.main_skill_disabled;
  const error = editError ?? loadError;

  return (
    <VStack gap="sm">
      <Text variant="caption1" tone="secondary">
        Stats for
      </Text>
      {groups.length === 0 ? (
        <Text variant="callout" weight="medium" lines={1}>
          {result?.stats.character.main_skill ?? "No skills yet"}
        </Text>
      ) : (
        <Select value={main === null ? undefined : String(main)} onValueChange={(value) => choose({ kind: "set_main", group: Number(value) })}>
          <SelectTrigger aria-label="Skill the stats are for" className="w-full">
            <SelectValue placeholder="Choose a skill" />
          </SelectTrigger>
          <SelectContent>
            {groups.map((g, i) => (
              <SelectItem key={i} value={String(i)}>
                <GroupName group={g} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {group && main !== null && group.skills.length > 1 && (
        <Select
          value={String(group.main_skill)}
          onValueChange={(value) => choose({ kind: "set_main", group: main, skill: Number(value) })}
        >
          <SelectTrigger size="sm" aria-label="Which of its skills" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {group.skills.map((skill, i) => (
              <SelectItem key={i} value={String(i)} textValue={skill.name}>
                <SkillOption group={group} skill={i} name={skill.name} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {main !== null && group && skill && (
        <SkillVariants skill={skill} group={main} position={group.main_skill} onEdit={choose} stretch />
      )}
      {disabled && <SkillUnavailable reason={disabled} />}
      {error && (
        <HStack gap="xs" align="start" className="text-loss">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
          <Text variant="caption1">{error}</Text>
        </HStack>
      )}
    </VStack>
  );
}

/** A skill by its gems' names, as the Skills list shows it, then the label the build gives it. */
function GroupName({ group }: { group: SocketGroup }) {
  const names = group.gems.filter((gem) => !gem.support).map((gem) => gem.name);
  const name = names.join(", ") || group.display_label || "Empty skill";
  const label = group.label && !names.includes(group.label) ? group.label : null;
  const notes = [label, !group.enabled && "off"].filter(Boolean).join(" · ");
  return (
    <>
      <SkillOption group={group} name={name} />
      {notes && (
        <Text as="span" variant="caption1" tone="tertiary">
          {notes}
        </Text>
      )}
    </>
  );
}
