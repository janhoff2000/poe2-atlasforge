import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { HelpTooltip } from "@/components/ui/tooltip";
import type { CalcControl } from "@/engine";
import { SkillOption } from "@/skills/GemIcon";
import { useSkills } from "@/skills/SkillData";

const modes: Record<string, string> = {
  Unbuffed: "Town stats without auras or buffs.",
  Buffed: "Includes auras and buff skills, as in your hideout.",
  "In Combat": "Adds charges and combat buffs such as Onslaught.",
  "Effective DPS": "Includes buffs, enemy resistances, curses and other combat conditions.",
};

type FieldProps = { field: CalcControl; disabled: boolean; change: (value: string) => void; group: number };

function Library({ field, disabled, change }: FieldProps) {
  const [query, setQuery] = useState("");
  const [recommended, setRecommended] = useState(false);
  const matches = field.library.filter((entry) =>
    (!recommended || entry.recommended) && `${entry.name} ${entry.category}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline">Manage {field.label}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{field.label}</DialogTitle></DialogHeader>
        <Input placeholder="Find by name or type" aria-label="Find minions" value={query} onChange={(e) => setQuery(e.target.value)} />
        <HStack gap="sm">
          <Checkbox id="recommended" checked={recommended} onCheckedChange={(v) => setRecommended(v === true)} />
          <Text as="label" htmlFor="recommended" variant="subheadline">Recommended only</Text>
        </HStack>
        <VStack gap="sm" className="max-h-[55vh] overflow-y-auto">
          {matches.map((entry) => (
            <HStack key={entry.id} gap="sm">
              <Checkbox id={entry.id} disabled={disabled} checked={entry.selected} onCheckedChange={() => change(entry.id)} />
              <Text as="label" htmlFor={entry.id} variant="subheadline">{entry.name}</Text>
              <Text variant="caption1" tone="secondary">{entry.category}</Text>
            </HStack>
          ))}
          {!matches.length && <Text variant="subheadline">No matching minions</Text>}
        </VStack>
      </DialogContent>
    </Dialog>
  );
}

function Field(props: FieldProps) {
  const { field, disabled, change, group } = props;
  const groups = useSkills().value?.groups;
  if (field.library.length) return <Library {...props} />;
  if (field.id === "showMinion") return (
    <HStack gap="sm">
      <Checkbox id={field.id} disabled={disabled} checked={field.value === "true"} onCheckedChange={(v) => change(String(v))} />
      <Text as="label" htmlFor={field.id} variant="subheadline">{field.label}</Text>
    </HStack>
  );
  return (
    <VStack gap="xs" className="min-w-0">
      <Text as="label" htmlFor={field.id} variant="caption1" tone="secondary">{field.label}</Text>
      {field.options.length ? (
        <Select disabled={disabled || field.options.length === 1} value={field.value} onValueChange={change}>
          <SelectTrigger id={field.id} title={field.options[Number(field.value) - 1]} className="w-full disabled:opacity-80"><SelectValue /></SelectTrigger>
          <SelectContent>
            {field.options.map((label, index) => {
              const socket = field.id === "mainSocketGroup" ? groups?.[index] : field.id === "mainSkill" ? groups?.[group] : undefined;
              return (
                <HelpTooltip key={index} hint={field.hints[index] ?? modes[label]} side="right">
                  <SelectItem value={String(index + 1)} textValue={label}>
                    <SkillOption group={socket} skill={field.id === "mainSkill" ? index : undefined} name={label} />
                  </SelectItem>
                </HelpTooltip>
              );
            })}
          </SelectContent>
        </Select>
      ) : (
        <Input key={field.value} disabled={disabled} id={field.id} defaultValue={field.value} inputMode="numeric" maxLength={9}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.value = field.value;
            if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            if (!/^\d*$/.test(e.target.value)) e.target.value = field.value;
            if (e.target.value !== field.value) change(e.target.value);
          }} />
      )}
    </VStack>
  );
}

export function CalculationControls({ controls, disabled, change }: {
  controls: CalcControl[]; disabled: boolean; change: (id: string, value: string) => void;
}) {
  const mode = controls.find((field) => field.id === "mode");
  const group = Number(controls.find(field => field.id === "mainSocketGroup")?.value) - 1;
  return (
    <VStack gap="sm">
      <Grid minItemWidth="xs" gap="sm" align="end">
        {controls.map((field) => <Field key={field.id} field={field} group={group} disabled={disabled} change={(v) => change(field.id, v)} />)}
      </Grid>
      {mode && <Text variant="footnote" tone="secondary">{modes[mode.options[Number(mode.value) - 1]]} The sidebar always uses Effective DPS.</Text>}
    </VStack>
  );
}
