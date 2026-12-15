import { useId, useState, type ReactElement } from "react";
import { CircleHelp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Disclosure } from "@/components/ui/disclosure";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/number-stepper";
import { HStack, VStack } from "@/components/ui/layout";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CampaignSettings } from "./CampaignSettings";
import { setCharacterLevel, configuration, configurationPreview, editConfiguration, type CalcResult, type ConfigEdit, type ConfigField, type Configuration } from "@/engine";
import { Changes } from "@/tree/NodeTooltip";
import { useEngine } from "@/use-engine";

type Editor = { edit: (change: ConfigEdit) => void; busy: boolean };

function Preview({ field, next, heading, children }: {
  field: ConfigField; next: string | null; heading: string; children?: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const active = (!children || open) && next !== null && next !== field.value;
  const { value, error } = useEngine(active ? () => configurationPreview(field.id, next) : null,
    [active, field, next], { clearOnReload: true });
  const comparison = active && (
    <VStack gap="xs" padding="sm" className="max-h-[60vh] max-w-sm overflow-auto rounded-lg border bg-popover shadow-lg">
      {error ? <Text variant="footnote" className="text-loss">{error}</Text> :
        value?.length ? <Changes heading={heading} changes={value} /> :
        <Text variant="footnote" tone="secondary">{value ? "No change to displayed stats" : "Calculating…"}</Text>}
    </VStack>
  );
  if (!children) return comparison;
  if (next === field.value) return children;
  return <Tooltip open={open} onOpenChange={setOpen} delayDuration={250}>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent bare side="left" collisionPadding={12}>{comparison}</TooltipContent>
  </Tooltip>;
}

function Field({ field, edit, busy }: Editor & { field: ConfigField }) {
  const [help, setHelp] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const { label, value, options, kind } = field;
  const change = (next: string) => { if (next !== value) edit({ action: "set", id: field.id, value: next }); };
  const quest = field.section === "Quest Rewards" && field.id !== "resistancePenalty";
  const [reward, ...details] = field.help.split("\n");
  const benefit = quest && kind === "check" ? field.quest_points ? `+${field.quest_points} passive points` : details.join(" ") : "";
  const description = quest ? benefit ? "" : details.join("\n") : field.help;
  const toggle = (child: ReactElement) => kind === "check" && !field.quest_points ? (
    <Preview field={field} next={String(value !== "true")} heading={value === "true" ? "If disabled" : "If enabled"}>
      {child}
    </Preview>
  ) : child;
  return <VStack gap="sm" paddingX="md" paddingY="sm" className="border-t border-border/60 hover:bg-accent/20">
    <HStack gap="sm" justify="between" wrap>
      <VStack gap="none" fill className="min-w-[min(100%,180px)]">
        <HStack gap="xs">
          {toggle(<Text as="label" htmlFor={id} variant="subheadline" className="cursor-pointer">{label}</Text>)}
          {description && <Button variant="ghost" size="icon-xs" className="shrink-0 text-muted-foreground"
            aria-label={`Help for ${label}`} aria-expanded={help} onClick={() => setHelp(!help)}><CircleHelp /></Button>}
        </HStack>
        {quest && <Text variant="footnote" tone="secondary">{reward}{benefit && " · " + benefit}</Text>}
      </VStack>
      {kind === "check" ? (
        toggle(<Checkbox id={id} disabled={busy} checked={value === "true"} onCheckedChange={checked => change(String(checked))} />)
      ) : kind === "list" ? (
        <Select disabled={busy} value={value} onValueChange={change}>
          <SelectTrigger id={id} size="sm" wrap={quest} className={quest ? "w-80 max-w-full" : "w-52 max-w-full"}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end" className="max-w-[min(26rem,85vw)]">
            {options.map((option, i) => (
              <Preview key={i} field={field} next={String(i + 1)} heading={option}>
                <SelectItem value={String(i + 1)}>{option}</SelectItem>
              </Preview>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <NumberStepper
          id={id}
          label={label}
          value={value === "" ? null : Number(value)}
          placeholder={field.placeholder === "" ? undefined : Number(field.placeholder)}
          min={kind === "count" || kind === "float" ? 0 : undefined}
          decimal={kind === "float"}
          maxLength={7}
          disabled={busy}
          onPreview={setDraft}
          onClear={() => change("")}
          onCommit={next => change(String(next))}
        />
      )}
    </HStack>
    {draft !== null && <Preview key={draft} field={field} next={draft} heading="If applied · Enter to apply, Esc to cancel" />}
    {help && <Text variant="footnote" tone="secondary" className="whitespace-pre-line">{description}</Text>}
  </VStack>;
}

function Modifiers({ data, busy, edit }: Editor & { data: Configuration }) {
  return <VStack gap="md" padding="md" className="border-t">
    {data.modifiers.map((group, i) => {
      const index = i + 1;
      const update = (patch: Partial<typeof group>) => edit({ action: "updateGroup", index, group: { ...group, ...patch } });
      return <VStack key={index} gap="sm">
        <HStack gap="md">
          <Checkbox aria-label={`Enable ${group.title}`} disabled={busy} checked={group.enabled}
            onCheckedChange={checked => update({ enabled: checked === true })} />
          <Input key={group.title} defaultValue={group.title} aria-label="Modifier group name" readOnly={busy}
            onBlur={e => { if (e.target.value !== group.title) update({ title: e.target.value }); }} />
          <IconButton label="Remove group" disabled={busy || data.modifiers.length === 1}
            onClick={() => edit({ action: "removeGroup", index })}><Trash2 /></IconButton>
        </HStack>
        <Textarea key={group.text} defaultValue={group.text} aria-label={`Modifiers for ${group.title}`}
          placeholder="Enter one modifier per line" readOnly={busy}
          onBlur={e => { if (e.target.value !== group.text) update({ text: e.target.value }); }} />
      </VStack>;
    })}
    <Button size="sm" variant="outline" disabled={busy} onClick={() => edit({ action: "addGroup" })}><Plus />Add modifier group</Button>
  </VStack>;
}

const custom = "Custom Modifiers";
const all = "All sections";
const questSection = "Quest Rewards";

function groupCampaignField(field: ConfigField) {
  return field.id === "resistancePenalty" ? { ...field, section: questSection, group: "" } : field;
}

export function PointBudgetSettings({ result, busy, edit, setLevel }: Editor & { result: CalcResult; setLevel: (level: number) => void }) {
  const { value, error } = useEngine(configuration, [result]);
  const points = result.allocation.points;
  if (error) return <Text role="alert" className="text-loss">{error}</Text>;
  if (!value || !points) return <Text tone="secondary">Loading rewards…</Text>;
  return <VStack gap="none">
    <CampaignSettings points={points} data={value} level={result.stats.character.level ?? 1}
      busy={busy} edit={edit} setLevel={setLevel} />
    <SettingsRows rows={value.fields.map(groupCampaignField).filter(f => f.section === questSection)} busy={busy} edit={edit} manual={!!points.manual_budget} />
  </VStack>;
}

function SettingsRows({ rows, edit, busy, manual }: Editor & { rows: ConfigField[]; manual?: boolean }) {
  const blocks: ConfigField[][] = [];
  for (const field of rows) {
    const last = blocks.at(-1);
    if (field.group && last?.[0].group === field.group) last.push(field);
    else blocks.push([field]);
  }
  return <HStack gap="none" align="stretch" wrap className="@container">
    {blocks.map(block => {
      const first = block[0];
      return <VStack key={first.id + first.label} gap="none" className="w-full @min-[1120px]:w-1/2 @min-[1120px]:even:border-l">
        {first.group && <HStack gap="none" paddingX="md" paddingY="sm" className="border-t bg-accent/30">
          <Text as="h3" variant="subheadline" weight="medium">{first.group}</Text>
        </HStack>}
        {block.map(field => <Field key={field.id + field.label} field={field} edit={edit} busy={busy || (!!manual && !!field.quest_points)} />)}
      </VStack>;
    })}
  </HStack>;
}

export function ConfigurationView({ result, onResult }: {
  result: CalcResult | null; onResult: (result: CalcResult) => void;
}) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [changedOnly, setChangedOnly] = useState(false);
  const [section, setSection] = useState(all);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const { value: data, error } = useEngine(result ? configuration : null, [result]);

  async function edit(change: ConfigEdit | number) {
    setBusy(true);
    setFailure("");
    try {
      onResult(await (typeof change === "number" ? setCharacterLevel(change) : editConfiguration(change)));
    } catch (reason) {
      setFailure(String(reason));
    } finally {
      setBusy(false);
    }
  }

  const fields = data?.fields.map(groupCampaignField) ?? [];
  const points = result?.allocation.points;
  const sections = [...new Set([questSection, ...fields.map(field => field.section)]), custom];
  const current = sections.includes(section) ? section : all;
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = (...parts: string[]) => {
    const text = parts.join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  };
  const matching = fields.filter(f => (current === all || f.section === current) && (!changedOnly || f.changed) &&
    matches(f.section, f.group, f.label, f.section === "Quest Rewards" ? f.help : "", ...f.options));
  const relevant = matching.filter(f => f.for_build);
  const visible = showAll ? matching : relevant;
  const groups = sections.filter(name => (current === all || name === current) &&
    (name === questSection && !changedOnly && matches("campaign presets quest rewards passive point budget character level") ? true
      : name === custom ? data?.modifiers.some(m => (!changedOnly || m.text.trim()) && matches(custom, m.title, m.text))
      : visible.some(f => f.section === name)));

  return <VStack gap="none" fill className="min-h-0">
    <VStack as="header" gap="sm" padding="md" className="border-b">
      <HStack gap="sm" justify="between" wrap>
        <Text as="h1" variant="title3">Configuration</Text>
      </HStack>
      <Text variant="footnote" tone="secondary">Hover a checkbox or dropdown option to preview stat changes. For numbers, press Enter to apply or Esc to cancel.</Text>
      <HStack gap="sm" wrap>
        <Input type="search" aria-label="Search configuration" placeholder="Find a setting or reward" className="h-7 min-w-40 flex-1"
          value={query} onChange={event => { setCollapsed([]); setQuery(event.target.value); }} />
        <Select value={current} onValueChange={name => { setCollapsed([]); setSection(name); }}>
          <SelectTrigger size="sm" aria-label="Section"><SelectValue /></SelectTrigger>
          <SelectContent>{[all, ...sections].map(name => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent>
        </Select>
        {matching.length > relevant.length && (
          <SegmentedControl label="Visible settings"
            options={[`This build (${relevant.length})`, `All settings (${matching.length})`]}
            value={showAll ? 1 : 0} onChange={index => { setCollapsed([]); setShowAll(index === 1); }} />
        )}
        <HStack gap="sm">
          <Checkbox id="changed-only" checked={changedOnly} onCheckedChange={checked => { setCollapsed([]); setChangedOnly(checked === true); }} />
          <Text as="label" htmlFor="changed-only" className="cursor-pointer" variant="footnote">Changed only</Text>
        </HStack>
      </HStack>
      {(failure || error) && <Text role="alert" variant="footnote" className="text-loss">{failure || error}</Text>}
    </VStack>
    <ScrollArea key={JSON.stringify([current, showAll, changedOnly, query])} className="min-h-0 flex-1">
      <VStack gap="md" padding="md" key={data?.active}>
        {!data && !error && <Text tone="secondary">Loading configuration…</Text>}
        {data && !groups.length && <HStack gap="sm">
          <Text tone="secondary">{matching.length ? "No matches for this build." : changedOnly ? "No changes match these filters." : "No matching settings."}</Text>
          {matching.length ? (
            <Button size="sm" variant="outline" onClick={() => setShowAll(true)}>Show all matches</Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => {
              setSection(all); setShowAll(false); setChangedOnly(false); setQuery(""); setCollapsed([]);
            }}>Clear filters</Button>
          )}
        </HStack>}
        {groups.map(name => {
          const rows = visible.filter(field => field.section === name);
          return <Disclosure key={name} title={name} className="rounded-lg border bg-card"
            open={!collapsed.includes(name)} onOpenChange={open => setCollapsed(open ? collapsed.filter(s => s !== name) : [...collapsed, name])}>
            {name === custom && data && <Modifiers data={data} busy={busy} edit={edit} />}
            {name === questSection && data && points && <CampaignSettings data={data} points={points} busy={busy} edit={edit}
              setLevel={edit} level={result?.stats.character.level ?? 1} />}
            {rows.length > 0 && <SettingsRows rows={rows} edit={edit} busy={busy} manual={!!points?.manual_budget} />}
          </Disclosure>;
        })}
      </VStack>
    </ScrollArea>
  </VStack>;
}
