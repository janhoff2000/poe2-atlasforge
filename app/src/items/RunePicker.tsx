import { ChevronDown, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { HStack, VStack } from "@/components/ui/layout";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { HelpTooltip, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { rankRunes, type ItemDraft, type ItemPreview } from "@/engine";
import { dpsHelp } from "@/lib/stat-help";
import { useEngine } from "@/use-engine";
import { RuneTooltip } from "./RuneTooltip";
import { RuneIcon } from "./RuneIcon";
import { EMPTY_RUNE, runeGroups, type Rune } from "./rune-catalog";

const sorts = {
  Name: "Name", FullDPS: "Full DPS", CombinedDPS: "Skill DPS", TotalEHP: "EHP", Life: "Life",
  EnergyShield: "Energy Shield", Mana: "Mana", Spirit: "Spirit", Armour: "Armour", Evasion: "Evasion",
};

function RuneDetails({ name, choice }: { name: string; choice?: Rune }) {
  return (
    <HStack gap="sm" fill className="min-w-0">
      <RuneIcon name={name} />
      <VStack gap="none" fill className="min-w-0">
        <Text variant="subheadline" weight="medium">{name}</Text>
        {choice?.lines.map((line, i) => <Text key={i} variant="caption1" tone="secondary">{line}</Text>)}
      </VStack>
    </HStack>
  );
}

type Props = {
  index: number;
  draft: ItemDraft;
  preview: ItemPreview;
  disabled: boolean;
  onChange: (name: string) => void;
};

export function RunePicker({ index, draft, preview, disabled, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("Name");
  const input = useRef<HTMLInputElement>(null);
  const label = `Socket ${index + 1}`;
  const name = preview.runes[index];
  const empty = name === EMPTY_RUNE;
  const selected = empty ? undefined : preview.rune_choices.find(choice => choice.name === name);
  const byStat = sort !== "Name";
  const { value, error } = useEngine(open && byStat ? () => rankRunes(draft, index + 1, sort) : null,
    [open, draft, index, sort], { clearOnReload: true });
  const groups = open ? runeGroups(preview.rune_choices, query, byStat ? value : null) : [];

  function choose(next: string) {
    setOpen(false);
    if (next !== name) onChange(next);
  }

  return (
    <HStack gap="sm" justify="between">
      <Text variant="caption1" tone="secondary">{label}</Text>
      <Popover open={open} onOpenChange={next => { setOpen(next); setQuery(""); }}>
        <RuneTooltip name={name} rune={selected}>
          <PopoverTrigger asChild>
            <Button type="button" aria-label={label} disabled={disabled} variant="outline" className="max-w-[75%]">
              <RuneIcon name={name} className="size-5" />
              <Text as="span" variant="subheadline" lines={1}>{empty ? "Empty" : name}</Text>
              <ChevronDown className="size-4 text-muted-foreground" />
            </Button>
          </PopoverTrigger>
        </RuneTooltip>
        <PopoverContent aria-label={label} side="left" align="start" collisionPadding={12}
          className="w-[min(26rem,90vw)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto"
          onOpenAutoFocus={event => { event.preventDefault(); input.current?.focus(); }}>
          <HStack gap="sm" justify="between">
            <Text variant="headline">{label}</Text>
            <Button type="button" size="icon-xs" variant="ghost" aria-label="Close picker" onClick={() => setOpen(false)}><X /></Button>
          </HStack>
          {!empty && (
            <HStack gap="sm" padding="sm" className="rounded-md bg-muted/50">
              <RuneDetails name={name} choice={selected} />
              <Button type="button" size="sm" variant="destructive" onClick={() => choose(EMPTY_RUNE)}>Remove</Button>
            </HStack>
          )}
          <Command shouldFilter={false} label="Socketable items" className="h-auto shrink-0">
            <HStack gap="xs" align="end">
              <Tooltip delayDuration={300}>
                <TooltipTrigger asChild onFocus={event => event.preventDefault()}>
                  <VStack gap="none" fill className="min-w-0">
                    <CommandInput ref={input} placeholder="Search names or stats…" value={query} onValueChange={setQuery}
                      aria-invalid={groups === null} />
                  </VStack>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start">Supports a|b, !not, "phrase", and /regex/</TooltipContent>
              </Tooltip>
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger aria-label="Sort socketables by" onKeyDown={event => event.stopPropagation()}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent onKeyDown={event => event.stopPropagation()}>
                  {Object.entries(sorts).map(([field, title]) => (
                    <HelpTooltip key={field} hint={dpsHelp(title)}>
                      <SelectItem value={field}>{title}</SelectItem>
                    </HelpTooltip>
                  ))}
                </SelectContent>
              </Select>
            </HStack>
            {byStat && !value && (
              <Text variant="caption1" tone="secondary" role="status">{error ?? "Comparing socketables…"}</Text>
            )}
            <CommandList key={query + sort} className="max-h-[min(24rem,45vh)]">
              {!groups?.length && <Text variant="footnote" tone="secondary" align="center" role="status">
                {groups === null ? "Invalid regular expression" : "No matching socketables"}
              </Text>}
              {groups?.map(([category, choices]) => (
                <CommandGroup key={category} heading={category}>
                  {choices.map(choice => {
                    const copies = preview.runes.filter((other, i) => i !== index && other === choice.name).length;
                    const limited = choice.limit != null && copies >= choice.limit;
                    return (
                      <RuneTooltip key={choice.name} name={choice.name} rune={choice}>
                        <CommandItem value={choice.name} disabled={limited} data-checked={choice.name === name || undefined}
                          className="data-[disabled=true]:pointer-events-auto" onSelect={() => choose(choice.name)}>
                          <RuneDetails name={choice.name} choice={choice} />
                          {limited && <Text variant="caption1" tone="secondary">Limit reached</Text>}
                        </CommandItem>
                      </RuneTooltip>
                    );
                  })}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </HStack>
  );
}
