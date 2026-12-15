import { HelpTooltip } from "@/components/ui/tooltip";
import { dpsHelp } from "@/lib/stat-help";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HStack, VStack } from "@/components/ui/layout";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { SORT_FIELDS, type DefaultGemLevel, type GemOptions } from "@/engine";
import { LabeledCheckbox } from "./LabeledCheckbox";

const DEFAULT_LEVELS: { value: DefaultGemLevel; label: string; about: string }[] = [
  { value: "normal_maximum", label: "Normal maximum", about: "The highest level without corruption." },
  { value: "corrupted_maximum", label: "Corrupted maximum", about: "The highest level, corrupted for +1." },
  { value: "character_level", label: "Match character level", about: "The highest level your character can use; hides gems it can't." },
];

export function GemSettingsPopover({ options, metric, onChange }: {
  metric: string;
  options: GemOptions;
  onChange: (change: Partial<GemOptions>) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" aria-label="Gem settings" title="Gem settings">
          <Settings2 />Gem level · {DEFAULT_LEVELS.find(level => level.value === options.default_level)?.label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Gem settings" collisionPadding={8}>
        <VStack gap="md" padding="xs">
          <Text as="h3" variant="subheadline" weight="medium">Gem settings</Text>
          <VStack gap="xs">
            <Text variant="caption1" tone="secondary">Default sort</Text>
            <Select
              value={options.sort_by_dps ? options.sort_field : "name"}
              onValueChange={(field) => onChange(field === "name"
                ? { sort_by_dps: false }
                : { sort_by_dps: true, sort_field: field })}
            >
              <HelpTooltip hint={options.sort_by_dps ? dpsHelp(metric) : undefined}>
                <SelectTrigger size="sm" aria-label="Default sort" className="w-full">
                  <SelectValue />
                </SelectTrigger>
              </HelpTooltip>
              <SelectContent>
                {SORT_FIELDS.map(({ field, label }) => (
                  <HelpTooltip key={field} hint={dpsHelp(label)}>
                    <SelectItem value={field}>{label}</SelectItem>
                  </HelpTooltip>
                ))}
                <SelectItem value="name">Name</SelectItem>
              </SelectContent>
            </Select>
          </VStack>
          <VStack gap="xs">
            <Text variant="caption1" tone="secondary">Default gem level</Text>
            <Select value={options.default_level} onValueChange={(level) => onChange({ default_level: level as DefaultGemLevel })}>
              <SelectTrigger size="sm" aria-label="Default gem level" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEFAULT_LEVELS.map(({ value, label, about }) => (
                  <SelectItem key={value} value={value} title={about}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Text variant="caption1" tone="secondary">{DEFAULT_LEVELS.find(({ value }) => value === options.default_level)?.about}</Text>
          </VStack>
          <HStack gap="sm" justify="between">
            <Text variant="subheadline">Default gem quality</Text>
            <NumberStepper
              label="Default gem quality"
              value={options.default_quality}
              min={0}
              max={23}
              suffix="%"
              onCommit={(quality) => onChange({ default_quality: Math.min(quality, 23) })}
            />
          </HStack>
          <LabeledCheckbox label="Show legacy gems" checked={options.show_legacy} onChange={(show_legacy) => onChange({ show_legacy })} />
        </VStack>
      </PopoverContent>
    </Popover>
  );
}
