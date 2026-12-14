import { Gem as GemGlyph, Info, Plus, Redo2, Tag, Trash2, TriangleAlert, Undo2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Disclosure } from "@/components/ui/disclosure";
import { GemHover } from "./GemTooltip";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { HStack, Spacer, VStack, ZStack } from "@/components/ui/layout";
import { ListRow } from "@/components/ui/list-row";
import { NumberStepper } from "@/components/ui/number-stepper";
import { ResizeHandle } from "@/components/ui/resize-handle";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type CalcResult,
  type Corruption,
  type DefaultGemLevel,
  editSkills,
  type Gem,
  type GemInfo,
  gemList,
  type GemOptions,
  type GrantedBy,
  gemOptions as fetchGemOptions,
  rankGems,
  setGemOptions,
  SORT_FIELDS,
  type SupportFilter,
  type GroupSkill,
  type SkillEdit,
  skills as fetchSkills,
  type SocketGroup,
} from "@/engine";
import { NodeHover } from "@/tree/NodeTooltip";
import { isTyping } from "@/lib/keyboard";
import { useEngine } from "@/use-engine";
import { type GemArt, gemArtUrl } from "./gem-art";

/**
 * PoB's Skills tab. Each entry is one of PoB's socket groups: a skill gem and the supports socketed
 * into it (a meta gem's group also holds the skills it triggers). All enabled skills count for the
 * build; the stat column shows one of them.
 */
export function SkillsView({
  result,
  about,
  onResult,
}: {
  /** The build as last calculated; the skills are read again whenever it changes. */
  result: CalcResult | null;
  /** What the screen is for, in a sentence. */
  about: string;
  onResult: (result: CalcResult) => void;
}) {
  const { value: skills, error: skillsError, set: setSkills } = useEngine(fetchSkills, [result]);
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preferredWidth, setListWidth] = useStoredWidth("atlasforge.skills.listWidth", LIST_WIDTH.default);
  const workspace = useRef<HTMLElement>(null);
  const [maxListWidth, setMaxListWidth] = useState(LIST_WIDTH.max);
  const listWidth = Math.min(preferredWidth, maxListWidth);
  useEffect(() => {
    if (!workspace.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const available = Math.floor(entry.contentRect.width) - MIN_EDITOR_WIDTH;
      setMaxListWidth(Math.max(LIST_WIDTH.min, Math.min(LIST_WIDTH.max, available)));
    });
    observer.observe(workspace.current);
    return () => observer.disconnect();
  }, []);
  const { value: options, error: optionsError, set: setOptions } = useEngine(fetchGemOptions, [result]);
  const busyRef = useRef(false);
  const editRef = useRef<(edit: SkillEdit) => void>(() => {});

  function changeOptions(next: GemOptions) {
    setOptions(next);
    setGemOptions(next)
      .then(setOptions)
      .catch((err) => setNotice(String(err)));
  }

  const groups = skills?.groups ?? [];
  const indexed = groups.map((group, index) => ({ group, index }));
  const ownGroups = indexed.filter(({ group }) => !group.granted_by);
  const grantedGroups = indexed.filter(({ group }) => group.granted_by);
  const grantedHeading = useId();
  const groupRow = ({ group: g, index: i }: { group: SocketGroup; index: number }) => (
    <li key={i}>
      <ListRow
        leading={<GroupIcon group={g} />}
        title={<SkillNames group={g} />}
        subtitle={<GroupSummary group={g} />}
        aria-current={i === shown ? "true" : undefined}
        className={`${i === shown ? "bg-accent" : ""} ${g.enabled ? "" : "opacity-50"}`}
        onClick={() => setSelected(i)}
      />
    </li>
  );
  const shown = selected !== null && selected < groups.length ? selected : groups.length ? 0 : null;
  const group = shown === null ? null : groups[shown];

  async function run(edit: SkillEdit) {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const change = await editSkills(edit);
      setSkills(change.skills);
      setNotice(change.message);
      if (change.result) onResult(change.result);
      if (edit.kind === "new_group") setSelected(change.skills.groups.length - 1);
    } catch (err) {
      setNotice(String(err));
    } finally {
      busyRef.current = false;
    }
  }
  editRef.current = (edit) => void run(edit);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      const kind = key === "y" || (key === "z" && e.shiftKey) ? "redo" : key === "z" ? "undo" : null;
      if (!kind) return;
      e.preventDefault();
      editRef.current({ kind });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <HStack ref={workspace} fill align="stretch" className="min-h-0 overflow-x-auto">
      <VStack as="aside" aria-label="Skills" className="shrink-0 border-r" style={{ width: listWidth }}>
        <HStack gap="xs" paddingX="md" className="h-12 shrink-0 border-b">
          <Text variant="subheadline" weight="medium">
            Skills
          </Text>
          <Spacer />
          <IconButton label="Undo" shortcut="Ctrl+Z" disabled={!skills?.can_undo} onClick={() => run({ kind: "undo" })}>
            <Undo2 />
          </IconButton>
          <IconButton label="Redo" shortcut="Ctrl+Y" disabled={!skills?.can_redo} onClick={() => run({ kind: "redo" })}>
            <Redo2 />
          </IconButton>
          <IconButton label="New skill" disabled={!skills} onClick={() => run({ kind: "new_group" })}>
            <Plus />
          </IconButton>
        </HStack>
        <ScrollArea className="min-h-0 flex-1">
          <VStack gap="md" padding="sm">
            <VStack as="ul" gap="none">
              {ownGroups.map(groupRow)}
            </VStack>
            {grantedGroups.length > 0 && (
              <VStack as="section" aria-labelledby={grantedHeading} gap="xs">
                <HStack paddingX="sm">
                  <Text id={grantedHeading} variant="caption1" weight="medium" tone="tertiary" as="h2">
                    Granted skills
                  </Text>
                </HStack>
                <VStack as="ul" gap="none">
                  {grantedGroups.map(groupRow)}
                </VStack>
              </VStack>
            )}
          </VStack>
        </ScrollArea>
        {options && <GemOptionsPanel options={options} onChange={changeOptions} />}
      </VStack>
      <ResizeHandle
        label="Resize the skill list"
        value={listWidth}
        min={LIST_WIDTH.min}
        max={maxListWidth}
        defaultValue={Math.min(LIST_WIDTH.default, maxListWidth)}
        onChange={setListWidth}
      />

      <ScrollArea className="min-h-0 flex-1" style={{ minWidth: MIN_EDITOR_WIDTH }}>
        <VStack align="center">
          <VStack gap="lg" padding="md" className="w-full max-w-[1240px]">
            {(notice ?? skillsError ?? optionsError) && (
              <HStack gap="sm" paddingX="md" paddingY="sm" className="rounded-md border border-loss/40 bg-loss/10">
                <Text variant="subheadline" className="text-loss">
                  {notice ?? skillsError ?? optionsError}
                </Text>
                <Spacer />
                {notice && (
                  <Button variant="ghost" size="icon-xs" aria-label="Dismiss" onClick={() => setNotice(null)}>
                    <X />
                  </Button>
                )}
              </HStack>
            )}
            {!skills ? (
              <Text tone="secondary">Reading the build's skills…</Text>
            ) : group && shown !== null ? (
              <GroupEditor
                key={shown}
                group={group}
                index={shown}
                picker={{ options, characterLevel: result?.stats.character.level ?? null }}
                onEdit={run}
              />
            ) : (
              <VStack gap="md" align="start">
                <VStack gap="xs">
                  <Text variant="title3" as="h2">
                    No skills yet
                  </Text>
                  <Text tone="secondary">{about}</Text>
                </VStack>
                <Button onClick={() => run({ kind: "new_group" })}>
                  <Plus />
                  New skill
                </Button>
              </VStack>
            )}
          </VStack>
        </VStack>
      </ScrollArea>
    </HStack>
  );
}

const LIST_WIDTH = { min: 200, max: 480, default: 256 };
const MIN_EDITOR_WIDTH = 378;

/** A pane width the user dragged, kept for the next time the app opens. */
function useStoredWidth(key: string, fallback: number): [number, (width: number) => void] {
  const [width, setWidth] = useState(() => {
    const stored = Number(localStorage.getItem(key));
    return Number.isFinite(stored) && stored > 0 ? stored : fallback;
  });
  useEffect(() => localStorage.setItem(key, String(width)), [key, width]);
  return [width, setWidth];
}

/** The group's skill gems by name, in their attribute colours; the label when it has none. */
function SkillNames({ group }: { group: SocketGroup }) {
  const skillGems = group.gems.filter((gem) => !gem.support);
  if (skillGems.length === 0) return <>{group.display_label || "No skill gem yet"}</>;
  return (
    <>
      {skillGems.map((gem, i) => (
        <Text key={i} as="span" style={gem.color ? { color: gem.color } : undefined}>
          {i > 0 && ", "}
          {gem.name}
        </Text>
      ))}
    </>
  );
}

/** The quieter line under a skill in the list: what PoB marks in its list, in colour so it stands
 * out, then the label the build gives it and its supports. */
function GroupSummary({ group }: { group: SocketGroup }) {
  const supports = group.gems.filter((gem) => gem.support).length;
  const names = group.gems.filter((gem) => !gem.support).map((gem) => gem.name);
  const label = group.label && !names.includes(group.label) ? group.label : null;
  const marks = [
    group.full_dps && { text: "Full DPS", className: "text-primary" },
    group.skills.some((skill) => skill.disabled) && { text: "Can't be used", className: "text-loss" },
  ].filter((mark) => mark !== false);
  const rest = [!group.enabled && "Off", label, supports === 1 ? "1 support" : `${supports} supports`].filter(Boolean);
  return (
    <>
      {group.granted_by && (
        <>
          <GrantedSource source={group.granted_by} variant="caption1" /> ·{" "}
        </>
      )}
      {marks.map((mark) => (
        <Text key={mark.text} as="span" variant="caption1" weight="medium" className={mark.className}>
          {mark.text} ·{" "}
        </Text>
      ))}
      {rest.join(" · ")}
    </>
  );
}

function GroupEditor({
  group,
  index,
  picker,
  onEdit,
}: {
  group: SocketGroup;
  index: number;
  picker: PickerSettings;
  onEdit: (edit: SkillEdit) => void;
}) {
  const [label, setLabel] = useState(group.label);
  useEffect(() => setLabel(group.label), [group.label]);
  const indexed = group.gems.map((gem, i) => ({ gem, i }));
  const skillGems = indexed.filter(({ gem }) => !gem.support);
  const supports = indexed.filter(({ gem }) => gem.support);
  const takesMoreSkills = skillGems.some(({ gem }) => gem.meta);
  const rowProps = (i: number) => ({
    group: index,
    index: i,
    onEdit,
    granted: group.skills.map((skill, position) => ({ skill, position })).filter(({ skill }) => skill.gem === i),
  });
  const addGem = (gem: GemInfo) => onEdit({ kind: "add_gem", group: index, gem_id: gem.id });

  function commitLabel() {
    if (label !== group.label) onEdit({ kind: "group", group: index, label });
  }

  return (
    <VStack gap="md">
      <HStack gap="md" wrap>
        <HStack fill gap="sm" className="min-w-[220px]">
          <Tooltip>
            <TooltipTrigger asChild>
              <Tag className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </TooltipTrigger>
            <TooltipContent side="bottom">A label for your own use, shown in the list</TooltipContent>
          </Tooltip>
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onBlur={commitLabel}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setLabel(group.label);
            }}
            placeholder="Add a label"
            aria-label="Label"
            maxLength={50}
            className="h-8 max-w-xs border-transparent bg-transparent text-muted-foreground shadow-none hover:border-input focus-visible:text-foreground dark:bg-transparent"
          />
          <Spacer />
          {group.deletable && (
            <Button variant="ghost" size="sm" onClick={() => onEdit({ kind: "delete_group", group: index })}>
              <Trash2 />
              Delete
            </Button>
          )}
        </HStack>
        <HStack gap="md" wrap>
          <HStack gap="xs">
            <LabeledCheckbox
              label="Enabled"
              checked={group.enabled}
              onChange={(enabled) => onEdit({ kind: "group", group: index, enabled })}
            />
            <InfoTip label="Enabled">The skill is part of the build: its buffs and auras count for your stats.</InfoTip>
          </HStack>
          <HStack gap="xs">
            <LabeledCheckbox
              label="Include in Full DPS"
              checked={group.full_dps}
              onChange={(full_dps) => onEdit({ kind: "group", group: index, full_dps })}
            />
            <InfoTip label="Include in Full DPS">
              Adds this skill's damage to Full DPS, the total of every skill with this ticked. For builds that use
              several damaging skills.
            </InfoTip>
          </HStack>
        </HStack>
      </HStack>

      <HStack as="section" aria-label="Skill gem and supports" gap="md" align={supports.length ? "start" : "stretch"} wrap>
        <VStack fill gap="md" padding="md" className="min-w-[min(100%,400px)] rounded-lg border bg-background/40">
          {skillGems.length === 0 ? (
            <HStack gap="md" wrap>
              <GemIcon gem={null} size="lg" />
              <VStack fill gap="none" className="min-w-40">
                <Text weight="medium">No skill gem yet</Text>
                <Text variant="subheadline" tone="secondary">
                  Choose the skill, then the supports to socket into it.
                </Text>
              </VStack>
              <GemPicker label="Choose skill gem" variant="default" supports={false} group={index} {...picker} onPick={addGem} />
            </HStack>
          ) : (
            <VStack as="ul" gap="md">
              {skillGems.map(({ gem, i }) => (
                <SkillGemRow key={`${i}:${gem.gem_id ?? gem.name}`} gem={gem} {...rowProps(i)} />
              ))}
            </VStack>
          )}
          {group.granted_by && (
            <Text variant="footnote" tone="tertiary">
              <GrantedNote source={group.granted_by} />
            </Text>
          )}
          {takesMoreSkills && (
            <HStack>
              <GemPicker label="Add a skill to trigger" variant="ghost" supports={false} group={index} {...picker} onPick={addGem} />
            </HStack>
          )}
          {group.weapon_sets.length > 0 && (
            <HStack justify="end">
              <WeaponSets group={group} index={index} onEdit={onEdit} />
            </HStack>
          )}
        </VStack>

        <VStack fill gap="md" padding="md" className="min-w-[min(100%,400px)] rounded-lg border bg-background/40">
          <HStack justify="between" gap="sm" wrap>
            <Text as="h3" variant="subheadline" weight="semibold">Support gems</Text>
            {group.takes_supports && (
              <GemPicker label="Add support gem" variant="outline" supports group={index} {...picker} onPick={addGem} />
            )}
          </HStack>
          {supports.length > 0 && (
            <VStack as="ul" gap="xs">
              {supports.map(({ gem, i }) => (
                <SupportCard key={`${i}:${gem.gem_id ?? gem.name}`} gem={gem} {...rowProps(i)} />
              ))}
            </VStack>
          )}
          {!supports.length && (
            <VStack fill gap="sm" align="center" justify="center" paddingY="sm">
              <GemGlyph aria-hidden className="size-6 text-muted-foreground/60" />
              <Text variant="footnote" tone="secondary">
                {group.takes_supports ? "No support gems yet" : "Supports don't apply to this skill"}
              </Text>
            </VStack>
          )}
        </VStack>
      </HStack>
    </VStack>
  );
}

/** A skill a gem grants, and where it sits in the group's skills. */
type Granted = { skill: GroupSkill; position: number };

type GemRowProps = {
  gem: Gem;
  group: number;
  index: number;
  onEdit: (edit: SkillEdit) => void;
  /** The skills this gem grants. */
  granted: Granted[];
};

/** PoB's Set 1/Set 2 checkboxes, laid out as the game's gem window does ("Used with weapon set: I ☑
 * II ☑"). A set whose weapons can't use the skill can only be switched off, and says why on hover. */
function WeaponSets({ group, index, onEdit }: { group: SocketGroup; index: number; onEdit: (edit: SkillEdit) => void }) {
  const fixed = group.weapon_sets_fixed;
  const caption = <Text variant="subheadline">Used with weapon set</Text>;
  return (
    <HStack gap="md" wrap>
      {fixed ? (
        <Tooltip>
          <TooltipTrigger asChild>{caption}</TooltipTrigger>
          <TooltipContent side="bottom" className="max-w-64">
            {fixed}
          </TooltipContent>
        </Tooltip>
      ) : (
        caption
      )}
      <HStack gap="md">
        {group.weapon_sets.map((set, i) => (
          <LabeledCheckbox
            key={i}
            label={ROMAN[i] ?? String(i + 1)}
            accessibleLabel={`Weapon set ${i + 1}`}
            labelFirst
            checked={set.enabled}
            disabled={fixed !== null || (!set.usable && !set.enabled)}
            warning={set.enabled && !set.usable}
            hint={set.usable ? (fixed ?? undefined) : `This skill can't be used with the weapons in set ${i + 1}.`}
            onChange={(enabled) => onEdit({ kind: "weapon_set", group: index, set: i, enabled })}
          />
        ))}
      </HStack>
    </HStack>
  );
}

function SkillGemRow(props: GemRowProps) {
  const { gem, group, index, onEdit } = props;
  return (
    <HStack as="li" gap="md" align="start" className={gem.enabled ? "" : "opacity-50"}>
      <GemHover gem={gem.has_tooltip ? { group, gem: index } : null} art={gem}>
        <HStack className="shrink-0">
          <GemIcon gem={gem} size="lg" />
        </HStack>
      </GemHover>
      <VStack fill gap="md" className="min-w-0">
        <HStack gap="sm" align="start">
          <VStack fill gap="none" align="start" className="min-w-0">
            <GemHover gem={gem.has_tooltip ? { group, gem: index } : null} art={gem}>
              <Text variant="title3" as="h3" style={gem.color ? { color: gem.color } : undefined}>
                {gem.name}
              </Text>
            </GemHover>
            <GemNotes gem={gem} />
          </VStack>
          <GemActions gem={gem} group={group} index={index} onEdit={onEdit} />
        </HStack>
        <GemSettings gem={gem} group={group} index={index} onEdit={onEdit} />
        <GrantedSkills {...props} />
      </VStack>
    </HStack>
  );
}

/** The name line is centred on the icon; anything to set goes below it, lined up with the name. */
function SupportCard(props: GemRowProps) {
  const { gem, group, index, onEdit } = props;
  const more = hasGemSettings(gem) || props.granted.length > 0;
  return (
    <VStack
      as="li"
      gap="sm"
      paddingX="sm"
      paddingY="sm"
      className={`rounded-md border bg-background/50 ${gem.enabled ? "" : "opacity-50"}`}
    >
      <HStack gap="sm">
        <GemHover gem={gem.has_tooltip ? { group, gem: index } : null} art={gem}>
          <HStack className="shrink-0">
            <GemIcon gem={gem} size="sm" />
          </HStack>
        </GemHover>
        <VStack fill gap="none" align="start" className="min-w-0">
          <GemHover gem={gem.has_tooltip ? { group, gem: index } : null} art={gem}>
            <Text weight="medium" style={gem.color ? { color: gem.color } : undefined}>
              {gem.name}
            </Text>
          </GemHover>
          <GemNotes gem={gem} />
        </VStack>
        <GemActions gem={gem} group={group} index={index} onEdit={onEdit} />
      </HStack>
      {more && (
        <HStack gap="sm" align="start">
          <VStack className="w-7 shrink-0" aria-hidden />
          <VStack fill gap="sm" className="min-w-0">
            <GemSettings gem={gem} group={group} index={index} onEdit={onEdit} />
            <GrantedSkills {...props} />
          </VStack>
        </HStack>
      )}
    </VStack>
  );
}

type GemEditProps = Pick<GemRowProps, "gem" | "group" | "index" | "onEdit">;

function GemActions({ gem, group, index, onEdit }: GemEditProps) {
  return (
    <HStack gap="xs" className="shrink-0">
      <EnabledToggle gem={gem} onChange={(enabled) => gemEdit(group, index, onEdit)({ enabled })} />
      <RemoveGem gem={gem} onRemove={() => onEdit({ kind: "remove_gem", group, gem: index })} />
    </HStack>
  );
}

const CORRUPTIONS: { value: Corruption; label: string }[] = [
  { value: "not_corrupted", label: "Not corrupted" },
  { value: "plus_one_level", label: "+1 to gem level" },
  { value: "corrupted", label: "Corrupted" },
  { value: "minus_one_level", label: "−1 to gem level" },
];

/** PoB's per-gem fields. Most supports have a single level and no quality, and only gems that
 * grant a skill have Count and Corrupt, so each field shows only where there is something to set. */
function GemSettings({ gem, group, index, onEdit }: GemEditProps) {
  const edit = gemEdit(group, index, onEdit);
  const { showLevel, showQuality } = gemFields(gem);
  if (!hasGemSettings(gem)) return null;
  return (
    <HStack gap="lg" align="end" wrap>
      {showLevel && (
        <Field label="Level">
          <NumberStepper
            value={gem.level}
            min={1}
            max={gem.max_level ?? undefined}
            suffix={gem.max_level != null ? `/ ${gem.max_level}` : undefined}
            disabled={gem.fixed}
            label={`${gem.name} level`}
            onCommit={(level) => edit({ level })}
          />
        </Field>
      )}
      {showQuality && (
        <Field label="Quality">
          <NumberStepper
            value={gem.quality}
            min={0}
            disabled={gem.fixed}
            label={`${gem.name} quality`}
            onCommit={(quality) => edit({ quality })}
          />
        </Field>
      )}
      {gem.has_count && (
        <Field
          label="Count"
          info="Multiplies this skill's share of Full DPS. For totems, minions, traps, mines, and projectiles that hit more than once."
        >
          <NumberStepper value={gem.count} min={1} label={`${gem.name} count`} onCommit={(count) => edit({ count })} />
        </Field>
      )}
      {gem.corruptible && (
        <Field label="Corrupt">
          <Select value={gem.corruption} onValueChange={(corruption) => edit({ corruption: corruption as Corruption })}>
            <SelectTrigger size="sm" aria-label={`${gem.name} corruption`} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CORRUPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    </HStack>
  );
}

function gemFields(gem: Gem) {
  return {
    showLevel: !gem.support || (gem.max_level ?? 1) > 1 || gem.level > 1,
    showQuality: !gem.support || gem.quality > 0,
  };
}

function hasGemSettings(gem: Gem): boolean {
  const { showLevel, showQuality } = gemFields(gem);
  return showLevel || showQuality || gem.has_count || gem.corruptible;
}

/** A small caption above a control, with an ⓘ when it needs explaining. */
function Field({ label, info, children }: { label: string; info?: string; children: React.ReactNode }) {
  return (
    <VStack gap="xs" align="start">
      <HStack gap="none" className="h-4">
        <Text variant="caption1" tone="tertiary">
          {label}
        </Text>
        {info && <InfoTip label={label}>{info}</InfoTip>}
      </HStack>
      {children}
    </VStack>
  );
}

function EnabledToggle({ gem, onChange }: { gem: Gem; onChange: (enabled: boolean) => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Checkbox
          checked={gem.enabled}
          disabled={gem.fixed}
          aria-label={`${gem.name} enabled`}
          onCheckedChange={(state) => onChange(state === true)}
        />
      </TooltipTrigger>
      <TooltipContent side="bottom">{gem.enabled ? "Enabled" : "Disabled"}</TooltipContent>
    </Tooltip>
  );
}

/** The skills a gem grants, each with the parts the game shows apart when you hold Alt ("Buff",
 * "Explosion"), and why PoB turned it off. A skill gem's own skill goes unnamed; anything else is
 * named as granted. */
function GrantedSkills({ gem, group, onEdit, granted }: GemRowProps) {
  return (
    <>
      {granted.map(({ skill, position }, i) => {
        const own = !gem.support && i === 0;
        const choices = [
          { kind: "stat_set" as const, options: skill.stat_sets, value: skill.stat_set },
          { kind: "part" as const, options: skill.parts, value: skill.part },
        ].filter((choice) => choice.options.length > 1);
        if (own && choices.length === 0 && !skill.disabled) return null;
        return (
          <VStack key={position} gap="xs" align="start">
            {(!own || choices.length > 0) && (
              <HStack gap="sm" wrap>
                {!own && (
                  <Text variant="caption1" tone="secondary">
                    Grants {skill.name}
                  </Text>
                )}
                {choices.map((choice) => (
                  <SegmentedControl
                    key={choice.kind}
                    label={`Part of ${skill.name}`}
                    options={choice.options}
                    value={choice.value}
                    onChange={(value) => onEdit({ kind: choice.kind, group, skill: position, index: value })}
                  />
                ))}
              </HStack>
            )}
            {skill.disabled && (
              <HStack gap="xs" align="start" className="text-loss">
                <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                <Text variant="caption1">Skill disabled: {skill.disabled}</Text>
              </HStack>
            )}
          </VStack>
        );
      })}
    </>
  );
}

function gemEdit(group: number, gem: number, onEdit: (edit: SkillEdit) => void) {
  return (change: { level?: number; quality?: number; enabled?: boolean; count?: number; corruption?: Corruption }) =>
    onEdit({ kind: "gem", group, gem, ...change });
}

function GemNotes({ gem }: { gem: Gem }) {
  return (
    <>
      {gem.error && (
        <Text variant="footnote" className="text-loss">
          {gem.error}
        </Text>
      )}
      {(gem.required_level ?? 0) > 1 && (
        <Text variant="caption1" tone="tertiary">
          Needs level {gem.required_level}
        </Text>
      )}
    </>
  );
}

function RemoveGem({ gem, onRemove }: { gem: Gem; onRemove: () => void }) {
  return (
    <Button variant="ghost" size="icon-xs" aria-label={`Remove ${gem.name}`} disabled={gem.fixed} onClick={onRemove} className="shrink-0">
      <X />
    </Button>
  );
}

/** The group's first skill, as the list shows it in PoB's gem picker. */
/** Where a granted skill comes from, in the item's rarity colour for items. */
function GrantedSource({ source, variant }: { source: GrantedBy; variant: "caption1" | "footnote" }) {
  switch (source.kind) {
    case "item":
      return (
        <Text as="span" variant={variant} style={source.color ? { color: source.color } : undefined}>
          {source.name}
        </Text>
      );
    case "passive":
      return <>{source.name}</>;
    case "thorns":
      return <>Thorns damage</>;
    case "unarmed":
      return <>Unarmed</>;
  }
}

function GrantedNote({ source }: { source: GrantedBy }) {
  switch (source.kind) {
    case "item":
      return (
        <>
          Granted by <GrantedSource source={source} variant="footnote" />.
        </>
      );
    case "passive":
      return (
        <>
          Granted by the <PassiveName id={source.id} name={source.name} /> passive.
        </>
      );
    case "thorns":
      return <>Added while your build deals thorns damage.</>;
    case "unarmed":
      return <>Your default attack while nothing is equipped in this weapon slot.</>;
  }
}

/** A passive's name that shows the node's tooltip from the tree on hover. */
function PassiveName({ id, name }: { id: number; name: string }) {
  return (
    <NodeHover id={id}>
      <Text as="span" variant="footnote" tabIndex={0} className="cursor-help text-foreground underline decoration-dotted underline-offset-2">
        {name}
      </Text>
    </NodeHover>
  );
}

function GroupIcon({ group }: { group: SocketGroup }) {
  const skill = group.gems.find((gem) => !gem.support) ?? group.gems[0];
  return <GemIcon gem={skill ?? null} size="sm" />;
}

const ICON_SIZES = { sm: "size-7", lg: "size-[clamp(52px,4.5vw,88px)]" } as const;

/** The gem's art (square for skills, round for supports, as the game draws them), or a gem in
 * its attribute colour for gems without art. */
function GemIcon({ gem, size }: { gem: GemArt | null; size: keyof typeof ICON_SIZES }) {
  const [failed, setFailed] = useState(false);
  const url = gem && gemArtUrl(gem);
  const sized = `${ICON_SIZES[size]} shrink-0`;
  if (url && !failed) {
    const shape = gem.support ? "object-contain" : "rounded-md border border-border/60 object-cover";
    return <img src={url} alt="" draggable={false} className={`${sized} ${shape}`} onError={() => setFailed(true)} />;
  }
  return (
    <ZStack className={`${sized} rounded-md border border-dashed border-border bg-background/60`}>
      <GemGlyph className="size-1/2 text-muted-foreground" style={gem?.color ? { color: gem.color } : undefined} aria-hidden />
    </ZStack>
  );
}

/** What the gem pickers follow: PoB's Gem Options, and the character level for "Match Character Level". */
type PickerSettings = { options: GemOptions | null; characterLevel: number | null };

/**
 * PoB's gem picker: the gems the Gem Options let through, supports that fit the group's skills first,
 * then, with "Sort gems by DPS", the ones that raise the chosen stat most. The engine works the
 * numbers out after the picker opens, so the list reorders once they arrive.
 */
function GemPicker({
  label,
  supports,
  variant,
  group,
  options,
  characterLevel,
  onPick,
}: {
  label: string;
  supports: boolean;
  variant: "default" | "ghost" | "outline";
  group: number;
  onPick: (gem: GemInfo) => void;
} & PickerSettings) {
  const [open, setOpen] = useState(false);
  const [gems, setGems] = useState<GemInfo[] | null>(null);
  const { value: ranking, error: rankingError } = useEngine(open ? () => rankGems(group, supports) : null, [open, group, supports, options], {
    clearOnReload: true,
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || gems) return;
    gemList()
      .then(setGems)
      .catch((err) => setError(String(err)));
  }, [open, gems]);


  const ranks = new Map((ranking?.gems ?? []).map((gem) => [gem.id, gem]));
  const offered = (gems ?? [])
    .filter((gem) => gem.support === supports && offeredByOptions(gem, options, characterLevel))
    .sort((x, y) => {
      if (options?.sort_by_dps && ranking) {
        const vx = ranks.get(x.id)?.value ?? ranking.base;
        const vy = ranks.get(y.id)?.value ?? ranking.base;
        if (vx !== vy) return vy - vx;
      }
      return x.name.localeCompare(y.name);
    });
  const fits = (gem: GemInfo) => ranks.get(gem.id)?.can_support === true;
  const sections =
    supports && ranking
      ? [
          { heading: "Can support this skill", gems: offered.filter(fits) },
          { heading: "Can't support this skill", gems: offered.filter((gem) => !fits(gem)) },
        ]
      : [{ heading: supports ? "Supports" : "Skill gems", gems: offered }];
  const sortLabel = SORT_FIELDS.find((f) => f.field === ranking?.field)?.label;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant={variant} size="sm">
          <Plus />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align={supports ? "end" : "start"} flush collisionPadding={8}
        className="max-h-[var(--radix-popover-content-available-height)] w-[min(24rem,calc(100vw-2rem))]">
        <Command filter={matchGem}>
          <CommandInput placeholder={supports ? "Search supports by name or tag" : "Search skill gems by name or tag"} />
          {options?.sort_by_dps && (
            <HStack paddingX="sm" paddingY="xs" className="border-b">
              <Text variant="caption1" tone="tertiary">
                {ranking
                  ? `Sorted by the change in ${sortLabel ?? ranking.field}`
                  : (rankingError ?? "Working out each gem's effect…")}
              </Text>
            </HStack>
          )}
          <CommandList className="max-h-[min(55vh,48rem,calc(var(--radix-popover-content-available-height)-5rem))]">
            <CommandEmpty>{error ?? (gems ? "No gem matches." : "Loading gems…")}</CommandEmpty>
            {sections.map(
              (section) =>
                section.gems.length > 0 && (
                  <CommandGroup key={section.heading} heading={section.heading}>
                    {section.gems.map((gem) => (
                      <CommandItem
                        key={gem.id}
                        value={gem.id}
                        keywords={[gem.name, gem.tags]}
                        onSelect={() => {
                          setOpen(false);
                          onPick(gem);
                        }}
                      >
                        {/* cmdk sets its own onPointerMove on the item, which would replace the tooltip's. */}
                        <GemHover gem={{ id: gem.id, group }} art={gem}>
                          <HStack fill gap="sm" className="min-w-0">
                            <GemIcon gem={gem} size="sm" />
                            <VStack fill gap="none" className="min-w-0">
                              <Text lines={1} style={gem.color ? { color: gem.color } : undefined}>
                                {gem.name}
                              </Text>
                              {gem.tags && (
                                <Text variant="caption1" tone="tertiary" lines={1}>
                                  {gem.tags}
                                </Text>
                              )}
                            </VStack>
                            {ranking && <GemChange value={ranks.get(gem.id)?.value ?? null} base={ranking.base} />}
                          </HStack>
                        </GemHover>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ),
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** GemSelectControl:PopulateGemList and FilterSupport. */
function offeredByOptions(gem: GemInfo, options: GemOptions | null, characterLevel: number | null): boolean {
  if (!options) return !gem.legacy;
  if (gem.legacy && !options.show_legacy) return false;
  if (gem.support && options.show_supports === "lineage" && !gem.lineage) return false;
  if (gem.support && options.show_supports === "normal" && gem.lineage) return false;
  if (options.default_level === "character_level" && characterLevel !== null && gem.required_level > characterLevel) return false;
  return true;
}

/** The change a gem makes to the sort stat, as a share of what it is now. */
function GemChange({ value, base }: { value: number | null; base: number }) {
  if (value === null || value === base) return null;
  const gain = value > base;
  const text = base > 0 ? `${gain ? "+" : "−"}${Math.abs((value / base - 1) * 100).toFixed(1)}%` : `${gain ? "+" : "−"}${Math.abs(value - base).toFixed(0)}`;
  return (
    <Text variant="caption1" weight="medium" className={`shrink-0 tabular-nums ${gain ? "text-gain" : "text-loss"}`}>
      {text}
    </Text>
  );
}

const DEFAULT_LEVELS: { value: DefaultGemLevel; label: string; about: string }[] = [
  { value: "normal_maximum", label: "Normal maximum", about: "The highest level without corruption." },
  { value: "corrupted_maximum", label: "Corrupted maximum", about: "The highest level, corrupted for +1." },
  { value: "character_level", label: "Match character level", about: "The highest level your character can use; hides gems it can't." },
];

const SUPPORT_FILTERS: { value: SupportFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "lineage", label: "Lineage" },
  { value: "normal", label: "Non-lineage" },
];

/** PoB's Gem Options box under its socket group list, folded away until wanted. */
function GemOptionsPanel({ options, onChange }: { options: GemOptions; onChange: (options: GemOptions) => void }) {
  const [open, setOpen] = useStoredFlag("atlasforge.skills.gemOptionsOpen", false);
  const set = (change: Partial<GemOptions>) => onChange({ ...options, ...change });
  return (
    <Disclosure title="Gem options" open={open} onOpenChange={setOpen} className="shrink-0 border-t">
      <VStack gap="md" paddingX="md" paddingY="sm">
        <VStack gap="xs">
          <LabeledCheckbox
            label="Sort gems by DPS"
            checked={options.sort_by_dps}
            onChange={(sort_by_dps) => set({ sort_by_dps })}
          />
          <Select value={options.sort_field} disabled={!options.sort_by_dps} onValueChange={(sort_field) => set({ sort_field })}>
            <SelectTrigger size="sm" aria-label="Sort by" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_FIELDS.map((f) => (
                <SelectItem key={f.field} value={f.field}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </VStack>
        <OptionField label="Default gem level">
          <Select value={options.default_level} onValueChange={(value) => set({ default_level: value as DefaultGemLevel })}>
            <SelectTrigger size="sm" aria-label="Default gem level" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEFAULT_LEVELS.map((level) => (
                <SelectItem key={level.value} value={level.value} title={level.about}>
                  {level.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </OptionField>
        <OptionField label="Default gem quality">
          <NumberStepper
            value={options.default_quality}
            min={0}
            max={23}
            label="Default gem quality"
            onCommit={(quality) => set({ default_quality: Math.min(quality, 23) })}
          />
        </OptionField>
        <OptionField label="Show support gems">
          <Select value={options.show_supports} onValueChange={(value) => set({ show_supports: value as SupportFilter })}>
            <SelectTrigger size="sm" aria-label="Show support gems" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SUPPORT_FILTERS.map((filter) => (
                <SelectItem key={filter.value} value={filter.value}>
                  {filter.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </OptionField>
        <LabeledCheckbox
          label="Show legacy gems"
          checked={options.show_legacy}
          onChange={(show_legacy) => set({ show_legacy })}
        />
      </VStack>
    </Disclosure>
  );
}

function OptionField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <VStack gap="xs">
      <Text variant="caption1" tone="tertiary">
        {label}
      </Text>
      <HStack>{children}</HStack>
    </VStack>
  );
}

function useStoredFlag(key: string, fallback: boolean): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === "true";
  });
  useEffect(() => localStorage.setItem(key, String(value)), [key, value]);
  return [value, setValue];
}

/** Every word must appear in the gem's name or tags; the ids cmdk matches on are left out. */
function matchGem(_value: string, search: string, keywords?: string[]): number {
  const haystack = (keywords ?? []).join(" ").toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word))
    ? 1
    : 0;
}

const ROMAN = ["I", "II", "III"];

/** A checkbox and its label. `hint` explains it on hover; `warning` colours the label. */
function LabeledCheckbox({
  label,
  accessibleLabel,
  labelFirst,
  checked,
  disabled,
  warning,
  hint,
  onChange,
}: {
  label: string;
  /** For screen readers, when `label` is too short to say what the box is for. */
  accessibleLabel?: string;
  labelFirst?: boolean;
  checked: boolean;
  disabled?: boolean;
  warning?: boolean;
  hint?: string;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  const text = (
    <Text
      as="label"
      htmlFor={id}
      variant="subheadline"
      className={`${disabled ? "opacity-50" : "cursor-pointer"} ${warning ? "text-loss" : ""}`}
    >
      {label}
    </Text>
  );
  const box = (
    <Checkbox
      id={id}
      checked={checked}
      disabled={disabled}
      aria-label={accessibleLabel}
      onCheckedChange={(state) => onChange(state === true)}
    />
  );
  const shownLabel = hint ? (
    <Tooltip>
      <TooltipTrigger asChild>{text}</TooltipTrigger>
      <TooltipContent side="bottom">{hint}</TooltipContent>
    </Tooltip>
  ) : (
    text
  );
  return (
    <HStack gap="sm">
      {labelFirst ? shownLabel : box}
      {labelFirst ? box : shownLabel}
    </HStack>
  );
}

/** An ⓘ that explains the control next to it on hover or focus. */
function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={`About ${label}`} className="text-muted-foreground">
          <Info />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-64">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}
