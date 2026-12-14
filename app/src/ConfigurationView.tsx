import { useId, useState, type ReactElement } from "react";
import { CircleHelp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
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
import { configuration, configurationPreview, editConfiguration, type CalcResult, type ConfigEdit, type ConfigField, type Configuration, type PassivePoints } from "@/engine";
import { Changes } from "@/tree/NodeTooltip";
import { useEngine } from "@/use-engine";

type Editor = { edit: (change: ConfigEdit) => void; busy: boolean };
type SetAction = "create" | "rename" | "copy" | "delete";

function ConfigSets({ data, edit, busy }: Editor & { data: Configuration }) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<SetAction>("create");
  const [name, setName] = useState("");
  const active = data.sets.find(set => set.id === data.active)?.title ?? "";
  const actions: SetAction[] = ["create", "copy", "rename", "delete"];
  function choose(next: SetAction) {
    setAction(next);
    setName(next === "rename" ? active : next === "copy" ? active + " (Copy)" : "");
  }
  return <HStack gap="xs">
    <Select disabled={busy} value={String(data.active)} onValueChange={id => edit({ action: "activate", id: Number(id) })}>
      <SelectTrigger aria-label="Configuration set" size="sm" className="max-w-48"><SelectValue /></SelectTrigger>
      <SelectContent>{data.sets.map(set => <SelectItem key={set.id} value={String(set.id)}>{set.title}</SelectItem>)}</SelectContent>
    </Select>
    <Dialog open={open} onOpenChange={next => { choose("create"); setOpen(next); }}>
      <DialogTrigger asChild><Button disabled={busy} size="sm" variant="ghost">Manage sets</Button></DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Manage configuration sets</DialogTitle>
        <SegmentedControl label="Set action" options={["New", "Copy", "Rename", "Delete"]} value={actions.indexOf(action)}
          onChange={i => choose(actions[i])} />
        <VStack as="form" gap="md" onSubmit={event => {
          event.preventDefault();
          edit(action === "delete" ? { action } : { action, title: name.trim() });
          setOpen(false);
        }}>
          {action === "delete" ?
            <Text>{data.sets.length === 1 ? "Keep at least one configuration set." : `Delete “${active}” and its custom modifiers?`}</Text> :
            <Input aria-label="Set name" placeholder="Set name" value={name} onChange={e => setName(e.target.value)} />}
          <HStack gap="sm" justify="end">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={action === "delete" ? data.sets.length === 1 : !name.trim()}>
              {action === "delete" ? "Delete set" : "Save set"}
            </Button>
          </HStack>
        </VStack>
      </DialogContent>
    </Dialog>
  </HStack>;
}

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
  const quest = field.section === "Quest Rewards";
  const [reward, ...details] = field.help.split("\n");
  const description = quest ? details.join("\n") : field.help;
  const toggle = (child: ReactElement) => kind === "check" ? (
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
        {quest && <Text variant="footnote" tone="secondary">{reward}</Text>}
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
const budgetSection = "Passive point budget";

export function PointBudgetSettings({ points, busy, edit }: Editor & { points: PassivePoints }) {
  const manual = points.manual_budget;
  const totals = { passives: points.level_limit, per_weapon_set: points.set_limit };
  const over = points.passives.used > points.level_limit || points.weapon_sets.some(set => set.used > points.set_limit);
  return <VStack gap="sm" padding="md" className="border-t">
    <HStack gap="sm" justify="between" wrap>
      <Text weight="medium" variant="subheadline">Quest progress</Text>
      <SegmentedControl label="Point budget source" options={["PoB estimate", "Manual"]} value={manual ? 1 : 0}
        optionHint={option => option === "Manual" ? "Use your actual totals across all configuration sets for this build."
          : "Estimate quest rewards from your character level. Selecting this clears your manual totals."}
        onChange={i => { if (!busy) edit(i ? { action: "pointBudget", budget: totals } : { action: "automaticPoints" }); }} />
    </HStack>
    <Text variant="footnote" tone="secondary">{manual
      ? "Enter totals including points already spent. These limits autosave with this build and apply to every configuration set."
      : "PoB estimates quest rewards from your level. Choose Manual if you earned a different number of points."}</Text>
    <HStack justify="between" gap="sm" wrap>
      <VStack gap="xs">
        <Text variant="subheadline">Total passive points</Text>
        <Text variant="footnote" tone="secondary">{points.passives.used} used · {points.available} unspent</Text>
      </VStack>
      {manual ? <NumberStepper label="Total passive points" min={0} max={points.passive_ceiling} maxLength={3}
        strictMax disabled={busy} value={manual.passives} onCommit={passives => edit({ action: "pointBudget", budget: { ...manual, passives } })} />
        : <Text>{points.level_limit}</Text>}
    </HStack>
    <HStack justify="between" gap="sm" wrap>
      <VStack gap="xs">
        <Text variant="subheadline">Weapon set points per set</Text>
        <Text variant="footnote" tone="secondary">{points.weapon_sets.map((s, i) => `Set ${i + 1} · ${s.used} used`).join("   ")}</Text>
      </VStack>
      {manual ? <NumberStepper label="Weapon set points per set" min={0} max={points.weapon_sets[0]?.max} maxLength={3}
        strictMax disabled={busy} value={manual.per_weapon_set} onCommit={per_weapon_set => edit({ action: "pointBudget", budget: { ...manual, per_weapon_set } })} />
        : <Text>{points.set_limit}</Text>}
    </HStack>
    <Text variant="footnote" tone="secondary">Weapon set points are part of your passive total. Spending 4 in set 1 and 3 in set 2 costs 4 points overall.</Text>
    {manual && (manual.passives !== points.level_limit || manual.per_weapon_set !== points.set_limit) &&
      <Text variant="footnote" tone="secondary">Current limits allow {points.level_limit} total and {points.set_limit} per set.</Text>}
    {over && <Text variant="footnote" className="text-loss">Your tree exceeds this budget. Existing nodes stay allocated until you change them or apply a new plan.</Text>}
  </VStack>;
}

function SettingsRows({ rows, edit, busy }: Editor & { rows: ConfigField[] }) {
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
        {block.map(field => <Field key={field.id + field.label} field={field} edit={edit} busy={busy} />)}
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

  async function edit(change: ConfigEdit) {
    setBusy(true);
    setFailure("");
    try {
      onResult(await editConfiguration(change));
    } catch (reason) {
      setFailure(String(reason));
    } finally {
      setBusy(false);
    }
  }

  const fields = data?.fields ?? [];
  const points = result?.allocation.points;
  const sections = [...(points?.passive_ceiling != null ? [budgetSection] : []), ...new Set(fields.map(field => field.section)), custom];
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
    (name === budgetSection ? (!changedOnly || !!points?.manual_budget) && matches(budgetSection, "quest rewards progress weapon set points manual total")
      : name === custom ? data?.modifiers.some(m => (!changedOnly || m.text.trim()) && matches(custom, m.title, m.text))
      : visible.some(f => f.section === name)));

  return <VStack gap="none" fill className="min-h-0">
    <VStack as="header" gap="sm" padding="md" className="border-b">
      <HStack gap="sm" justify="between" wrap>
        <Text as="h1" variant="title3">Configuration</Text>
        {data && <ConfigSets data={data} busy={busy} edit={edit} />}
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
            {name === budgetSection && points && <PointBudgetSettings points={points} busy={busy} edit={edit} />}
            {rows.length > 0 && <SettingsRows rows={rows} edit={edit} busy={busy} />}
          </Disclosure>;
        })}
      </VStack>
    </ScrollArea>
  </VStack>;
}
