import { HelpTooltip } from "@/components/ui/tooltip";
import { dpsHelp, fullDpsHelp, gemQualityHelp } from "@/lib/stat-help";
import { Gem as GemGlyph, Info, Plus, Redo2, Tag, Trash2, Undo2, X } from "lucide-react";
import { SkillUnavailable } from "./SkillUnavailable";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { indexLineage, lineageWarning, type LineageIndex, type LineageLocation } from "./lineage";
import { LineageBadge, lineageColor } from "./LineageBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { LabeledCheckbox } from "./LabeledCheckbox";
import { GemHover } from "./GemTooltip";
import { NoteButton } from "@/notes/Notes";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { HStack, Spacer, VStack } from "@/components/ui/layout";
import { ListRow } from "@/components/ui/list-row";
import { NumberStepper } from "@/components/ui/number-stepper";
import { ResizeHandle } from "@/components/ui/resize-handle";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SkillVariants, skillVariants } from "./SkillVariants";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type CalcResult,
  type Corruption,
  editSkills,
  type Gem,
  gemList,
  type GemOptions,
  type GrantedBy,
  gemOptions as fetchGemOptions,
  setGemOptions,
  type GroupSkill,
  type SkillEdit,
  type SocketGroup,
} from "@/engine";
import { NodeHover } from "@/tree/NodeTooltip";
import { isTyping } from "@/lib/keyboard";
import { useEngine } from "@/use-engine";
import { GemIcon, GroupIcon } from "./GemIcon";
import { useSkills } from "./SkillData";
import { GemPicker, type PickerTarget } from "./GemPicker";
import { EmptySkills } from "./EmptySkills";

const newSkill: PickerTarget = { group: null, supports: false };
import { SpiritBalance } from "./SpiritBalance";

/**
 * PoB's Skills tab. Each entry is one of PoB's socket groups: a skill gem and the supports socketed
 * into it (a meta gem's group also holds the skills it triggers). All enabled skills count for the
 * build; the stat column shows one of them.
 */
export function SkillsView({
  initialGroup,
  result,
  about,
  onResult,
}: {
  initialGroup?: number | "new";
  /** The build as last calculated; the skills are read again whenever it changes. */
  result: CalcResult | null;
  /** What the screen is for, in a sentence. */
  about: string;
  onResult: (result: CalcResult) => void;
}) {
  const { value: skills, error: skillsError, set: setSkills } = useSkills();
  const [picker, setPicker] = useState<PickerTarget | null>(initialGroup === "new" ? newSkill : null);
  const [selected, setSelected] = useState<number | null>(typeof initialGroup === "number" ? initialGroup : null);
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
  const catalog = useEngine(gemList, []);
  const lineage = useMemo(() => indexLineage(catalog.value ?? [], skills?.groups ?? []), [catalog.value, skills]);
  const busyRef = useRef(false);
  const editRef = useRef<(edit: SkillEdit) => void>(() => {});

  function changeOptions(next: GemOptions) {
    setOptions(next);
    setGemOptions(next)
      .then(onResult)
      .catch((err) => {
        if (options) setOptions(options);
        setNotice(String(err));
      });
  }

  const groups = skills?.groups ?? [];
  const indexed = groups.map((group, index) => ({ group, index }));
  const ownGroups = indexed.filter(({ group }) => !group.granted_by);
  const grantedGroups = indexed.filter(({ group }) => group.granted_by);
  const grantedHeading = useId();
  const groupRow = ({ group: g, index: i }: { group: SocketGroup; index: number }) => (
    <li key={i}>
      <ListRow
        leading={<GroupIcon group={g} size="sm" />}
        title={<SkillNames group={g} />}
        subtitle={<GroupSummary group={g} />}
        wrapSubtitle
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
      if (edit.kind === "new_group_with_gem") setSelected(change.skills.groups.length - 1);
    } catch (err) {
      setNotice(String(err));
    } finally {
      busyRef.current = false;
    }
  }
  editRef.current = (edit) => void run(edit);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((picker && options) || !(e.ctrlKey || e.metaKey) || e.altKey || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      const kind = key === "y" || (key === "z" && e.shiftKey) ? "redo" : key === "z" ? "undo" : null;
      if (!kind) return;
      e.preventDefault();
      editRef.current({ kind });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [picker, options]);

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
          <IconButton label="New skill" disabled={!skills} onClick={() => setPicker(newSkill)}>
            <Plus />
          </IconButton>
        </HStack>
        {skills && (
          <HStack gap="none" paddingX="md" paddingY="sm" className="shrink-0 border-b">
            <SpiritBalance spirit={skills.spirit} />
          </HStack>
        )}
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
      </VStack>
      {picker && skills && options && (
        <GemPicker
          {...picker}
          catalog={catalog}
          lineage={lineage}
          weaponIcons={skills.weapon_icons}
          firstSkill={skills.main_group === null}
          spirit={skills.spirit}
          options={options}
          onOptionsChange={changeOptions}
          characterLevel={result?.stats.character.level ?? null}
          onClose={() => setPicker(null)}
          onPick={(gem_id) => {
            setPicker(null);
            void run(picker.group === null
              ? { kind: "new_group_with_gem", gem_id }
              : { kind: "add_gem", group: picker.group, gem_id });
          }}
        />
      )}
      <ResizeHandle
        label="Resize the skill list"
        value={listWidth}
        min={LIST_WIDTH.min}
        max={maxListWidth}
        defaultValue={Math.min(LIST_WIDTH.default, maxListWidth)}
        onChange={setListWidth}
      />

      <ScrollArea className="min-h-0 flex-1" style={{ minWidth: MIN_EDITOR_WIDTH, containerType: "size" }}>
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
                lineage={lineage}
                group={group}
                index={shown}
                onBrowse={setPicker}
                onEdit={run}
              />
            ) : (
              <EmptySkills description={about} onAdd={() => setPicker(newSkill)} />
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
  const supports = group.gems.filter((gem) => gem.support);
  const skills = group.gems.filter((gem) => !gem.support);
  const levels = skills.map(gem => [
    skills.length > 1 && gem.name,
    `Lv ${gem.level}`,
    gem.tier && `Tier ${gem.tier}`,
  ].filter(Boolean).join(" · ")).join(" / ");
  const supportTiers = supports.map(gem => gem.tier ? `T${gem.tier}` : "—");
  const supportNames = supports.map(gem => gem.tier ? `${gem.name} · Tier ${gem.tier}` : gem.name);
  const names = skills.map(gem => gem.name);
  const label = group.label && !names.includes(group.label) ? group.label : null;
  const marks = [
    group.full_dps && { text: "Full DPS", className: "text-primary" },
    group.skills.some((skill) => skill.disabled) && { text: "Can't be used", className: "text-loss" },
  ].filter((mark) => mark !== false);
  const rest = [!group.enabled && "Off", label, !supports.length && !group.granted_by && group.takes_supports && "0 supports"].filter(Boolean);
  return (
    <Text as="span" variant="caption1" tone="secondary">
      {levels}
      {levels && supports.length > 0 && <br />}
      {supports.length > 0 && (
        <HelpTooltip hint={supportNames.join("\n")} side="right">
          <Text as="span" variant="caption1" tone="secondary">
            {supports.length === 1 ? "1 support" : `${supports.length} supports`} · {supportTiers.join(" ")}
          </Text>
        </HelpTooltip>
      )}
      {(levels || supports.length > 0) && (group.granted_by || marks.length > 0 || rest.length > 0) && <br />}
      {group.granted_by && (
        <>
          <GrantedSource source={group.granted_by} variant="caption1" />{(marks.length > 0 || rest.length > 0) && " · "}
        </>
      )}
      {marks.map((mark, index) => (
        <HelpTooltip key={mark.text} hint={dpsHelp(mark.text)}>
          <Text as="span" variant="caption1" weight="medium" className={mark.className}>
            {mark.text}{(index < marks.length - 1 || rest.length > 0) && " · "}
          </Text>
        </HelpTooltip>
      ))}
      {rest.join(" · ")}
    </Text>
  );
}

function GroupEditor({
  lineage,
  group,
  index,
  onBrowse,
  onEdit,
}: {
  group: SocketGroup;
  index: number;
  onBrowse: (target: PickerTarget) => void;
  lineage: LineageIndex;
  onEdit: (edit: SkillEdit) => void;
}) {
  const [label, setLabel] = useState(group.label);
  useEffect(() => setLabel(group.label), [group.label]);
  const indexed = group.gems.map((gem, i) => ({ gem, i }));
  const skillGems = indexed.filter(({ gem }) => !gem.support);
  const supports = indexed.filter(({ gem }) => gem.support);
  const takesMoreSkills = skillGems.some(({ gem }) => gem.meta);
  const rowProps = (i: number): GemRowProps => ({
    locations: lineage.get(group.gems[i].gem_id ?? ""),
    gem: group.gems[i],
    state: !group.enabled ? "group-off" : group.gems[i].enabled ? "enabled" : "disabled",
    group: index,
    index: i,
    onEdit,
    granted: group.skills.map((skill, position) => ({ skill, position })).filter(({ skill }) => skill.gem === i),
  });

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
            <InfoTip label="Enabled">Turn the entire skill group on or off. Turning it back on restores your previous gem selections.</InfoTip>
          </HStack>
          <HStack gap="xs">
            <LabeledCheckbox
              label="Include in Full DPS"
              hint={fullDpsHelp}
              checked={group.full_dps}
              onChange={(full_dps) => onEdit({ kind: "group", group: index, full_dps })}
            />
            <InfoTip label="Include in Full DPS">{fullDpsHelp}</InfoTip>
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
              <Button variant="default" size="sm" onClick={() => onBrowse({ group: index, supports: false })}>
                <Plus />
                Choose skill gem
              </Button>
            </HStack>
          ) : (
            <VStack as="ul" gap="md">
              {skillGems.map(({ gem, i }) => (
                <SkillGemRow key={`${i}:${gem.gem_id ?? gem.name}`} {...rowProps(i)} />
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
              <Button variant="ghost" size="sm" onClick={() => onBrowse({ group: index, supports: false })}>
                <Plus />
                Add a skill to trigger
              </Button>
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
              <Button variant="outline" size="sm" onClick={() => onBrowse({ group: index, supports: true })}>
                <Plus />
                Add support gem
              </Button>
            )}
          </HStack>
          {supports.length > 0 && (
            <VStack as="ul" gap="xs">
              {supports.map(({ gem, i }) => (
                <SupportCard key={`${i}:${gem.gem_id ?? gem.name}`} {...rowProps(i)} />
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
  locations: LineageLocation[] | undefined;
  gem: Gem;
  state: "enabled" | "disabled" | "group-off";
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
            checked={set.usable && set.enabled}
            disabled={fixed !== null || !set.usable}
            hint={fixed ?? set.disabled_reason ?? undefined}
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
    <HStack as="li" gap="md" align="start" className={props.state === "enabled" ? "" : "opacity-50"}>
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
          <GemActions {...props} />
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
  const warning = lineageWarning(props.locations, group, index);
  const more = hasGemSettings(gem) || props.granted.length > 0;
  return (
    <VStack
      as="li"
      gap="sm"
      paddingX="sm"
      paddingY="sm"
      className={`rounded-md border bg-background/50 ${props.state === "enabled" ? "" : "opacity-50"}`}
    >
      <HStack gap="sm">
        <GemHover gem={gem.has_tooltip ? { group, gem: index } : null} art={gem}>
          <HStack className="shrink-0">
            <GemIcon gem={gem} size="sm" />
          </HStack>
        </GemHover>
        <VStack fill gap="none" align="start" className="min-w-0">
          <GemHover gem={gem.has_tooltip ? { group, gem: index } : null} art={gem}>
            <Text weight="medium" style={{ color: props.locations ? lineageColor : gem.color ?? undefined }}>
              {gem.name}
            </Text>
          </GemHover>
          {props.locations && <LineageBadge standalone />}
          {warning && <Text variant="caption1" className="text-loss">{warning}. Only one copy per build.</Text>}
          <GemNotes gem={gem} />
        </VStack>
        <GemActions {...props} />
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

function GemActions({ gem, group, index, onEdit, state }: GemRowProps) {
  return (
    <HStack gap="xs" className="shrink-0">
      <NoteButton target={{ kind: "gem", group, gem: index }} />
      <EnabledToggle gem={gem} state={state} onChange={(enabled) => gemEdit(group, index, onEdit)({ enabled })} />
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
        <Field label="Gem level">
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
        <Field label="Quality" info={gemQualityHelp}>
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

function EnabledToggle({ gem, state, onChange }: Pick<GemRowProps, "gem" | "state"> & { onChange: (enabled: boolean) => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Checkbox
          checked={state === "enabled"}
          disabled={gem.fixed || state === "group-off"}
          aria-label={`${gem.name} enabled`}
          onCheckedChange={(state) => onChange(state === true)}
        />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {state === "group-off" ? "The skill group is turned off." : state === "enabled" ? "Enabled" : "Disabled"}
      </TooltipContent>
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
        const showChoices = !own || skillVariants(skill).length > 0;
        if (!showChoices && !skill.disabled) return null;
        return (
          <VStack key={position} gap="xs" align="start">
            {showChoices && (
              <HStack gap="sm" wrap>
                {!own && (
                  <Text variant="caption1" tone="secondary">
                    Grants {skill.name}
                  </Text>
                )}
                <SkillVariants skill={skill} group={group} position={position} onEdit={onEdit} />
              </HStack>
            )}
            {skill.disabled && <SkillUnavailable reason={skill.disabled} />}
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
      {(gem.tier !== null || (gem.required_level ?? 0) > 1) && (
        <Text variant="caption1" tone="secondary">
          {[gem.tier && `Tier ${gem.tier}`, (gem.required_level ?? 0) > 1 && `Requires character level ${gem.required_level}`].filter(Boolean).join(" · ")}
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

const ROMAN = ["I", "II", "III"];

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
