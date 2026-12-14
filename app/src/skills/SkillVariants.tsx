import { SegmentedControl } from "@/components/ui/segmented-control";
import type { GroupSkill, SkillEdit } from "@/engine";

export function skillVariants(skill: GroupSkill) {
  return [
    { kind: "stat_set" as const, label: "Stat set", options: skill.stat_sets, value: skill.stat_set },
    { kind: "part" as const, label: "Skill part", options: skill.parts, value: skill.part },
  ].filter(({ options }) => options.length > 1);
}

export function SkillVariants({ skill, group, position, onEdit, stretch }: {
  skill: GroupSkill;
  group: number;
  position: number;
  onEdit: (edit: SkillEdit) => void;
  stretch?: boolean;
}) {
  return skillVariants(skill).map(({ kind, label, options, value }) => (
    <SegmentedControl
      key={kind}
      label={`${label} for ${skill.name}`}
      options={options}
      value={value}
      wrap
      stretch={stretch}
      onChange={(index) => onEdit({ kind, group, skill: position, index })}
    />
  ));
}
