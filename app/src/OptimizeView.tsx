import { OptimizationResults, SearchProgress } from "./OptimizationResults";
import { useEffect, useRef, useState } from "react";
import { CircleHelp, LockKeyhole, Plus, ScanSearch, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { HStack, VStack } from "@/components/ui/layout";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { SummaryStat } from "@/components/ui/summary-stat";
import { HelpTooltip } from "@/components/ui/tooltip";
import { applyOptimization, cancelSearch, editConfiguration, nodePreview, optimize, setCharacterLevel, SORT_FIELDS,
  type CalcResult, type SearchRequest, type SearchResult, type TreeLayout } from "./engine";
import { PassiveTreeView } from "./tree/PassiveTreeView";
import { PointBudgetSettings } from "./ConfigurationView";
import { extendBlocker, pointSummary } from "./point-summary";
import { useSkills } from "./skills/SkillData";
import { LabeledCheckbox } from "./skills/LabeledCheckbox";
import { lineageHelp } from "./skills/LineageBadge";
import { maxSupportSlots, supportPlan } from "./skills/support-plan";
import { useEngine } from "./use-engine";

const modes = ["Passives", "Supports", "Both"] as const;
const strategies = ["extend", "refine", "rebuild"] as const;
const strategyLabels = ["Extend", "Refine", "Rebuild"];
const hints: Record<string, string> = {
  Passives: "Find better ways to spend your passive points. Keep all your gems.",
  Supports: "Try support gems that work with your main skill. Keep your passive tree exactly as it is.",
  Both: "Try passive points and support gems together. A support gem may work better once you change a few passives.",
  Extend: "Keep every passive you’ve taken and find where to spend your spare points.",
  Refine: "Try moving a few points to improve your tree. You choose how many points can be refunded.",
  Rebuild: "Try a new layout using your full point budget. Lock any passives you want to keep. They still count toward the total.",
  Shared: "Change only passives that work with both weapon sets. Keep the passives you’ve chosen for each set separately.",
  "Both sets": "Choose one skill per weapon set. The search gives both skills equal importance and can suggest a mix of shared and separate passives.",
  Maximize: "Choose this when more is better, like damage or maximum life.",
  Minimize: "Choose this when less is better, like the mana cost of a skill.",
  "Single node": "Keep this passive and a path to reach it. Passives farther along the branch can still change.",
  Branch: "Keep this passive and every passive that would lose its connection to your tree if you removed it.",
};
const optionHint = (option: string) => option.startsWith("Weapon set ")
  ? `Change only passives for ${option.toLowerCase()}. Keep shared passives and the other weapon set’s passives.`
  : hints[option];

function SearchHelp({ label, hint }: { label: string; hint: string }) {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <HelpTooltip hint={hint} side="bottom">
      <PopoverTrigger asChild>
        <Button size="icon-xs" variant="ghost" className="text-muted-foreground" aria-label={`Help for ${label}`}><CircleHelp /></Button>
      </PopoverTrigger>
    </HelpTooltip>
    <PopoverContent className="w-72" align="start">
      <Text variant="subheadline">{hint}</Text>
    </PopoverContent>
  </Popover>;
}
type PassiveLocks = Record<number, "Node" | "Branch">;
export type SearchMode = typeof modes[number];
const budgets = [1, 3, 10, 30, 60, 300, 900, 3600];
const common = new Map([
  ...SORT_FIELDS.map(({ field, label }) => [field, label] as const),
  ["AreaOfEffectRadiusMetres", "Area radius (m)"], ["AreaOfEffectMod", "Area multiplier"],
  ["Life", "Life"], ["EnergyShield", "Energy shield"], ["Armour", "Armour"],
  ["FireResist", "Fire resistance"], ["ColdResist", "Cold resistance"],
  ["LightningResist", "Lightning resistance"], ["ChaosResist", "Chaos resistance"],
]);

function PassiveLockPicker({ result, layout, locks, onChange, disabled }: {
  result: CalcResult; layout: TreeLayout; locks: PassiveLocks; onChange: (locks: PassiveLocks) => void; disabled: boolean;
}) {
  const [kind, setKind] = useState<"Node" | "Branch">("Node");
  const [draft, setDraft] = useState<PassiveLocks | null>(null);
  const [notice, setNotice] = useState("");
  const allocation = result.allocation;
  const nodes = new Map(layout.nodes.map(n => [n.id, n]));
  const choices = allocation.nodes.filter(n => {
    const node = nodes.get(n.id);
    return node && !node.ascendancy && !["ClassStart", "AscendClassStart", "Socket", "Mastery"].includes(node.kind);
  });
  const current = draft ?? locks;
  const selected = choices.filter(n => current[n.id]);
  const roots = selected.filter(n => current[n.id] === "Branch").map(n => n.id);
  const branches = useEngine(roots.length ? async () => {
    const groups = await Promise.all(roots.map(async id => {
      const preview = await nodePreview(id);
      if (preview.action !== "remove") throw new Error("The tree changed. Select an allocated branch again.");
      return [id, preview.highlight] as const;
    }));
    return new Map(groups);
  } : null, [allocation, roots.join(",")], { clearOnReload: true });
  const pending = roots.some(id => !branches.value?.has(id));
  const allocated = new Set(allocation.nodes.map(n => n.id));
  const protectedIds = new Set(selected.map(n => n.id));
  for (const id of roots) {
    for (const dependent of branches.value?.get(id) ?? []) {
      if (allocated.has(dependent)) protectedIds.add(dependent);
    }
  }
  function remove(id: number) {
    const next = { ...current };
    delete next[id];
    setDraft(next);
    setNotice("");
  }
  function toggle(id: number) {
    if (!choices.some(n => n.id === id)) {
      setNotice(allocated.has(id) ? "This node is already fixed." : "Choose a node you’ve already allocated.");
      return;
    }
    if (current[id] === kind) return remove(id);
    if (kind === "Node" && !current[id] && protectedIds.has(id)) {
      setNotice("This node belongs to a locked branch. Select Branch and click its root again to unlock it.");
      return;
    }
    setNotice("");
    setDraft({ ...current, [id]: kind });
  }
  if (!choices.length) return <Text variant="footnote" tone="secondary">Allocate passives on the Tree before locking a node or branch.</Text>;
  return <Dialog open={draft !== null} onOpenChange={open => {
    setDraft(open ? { ...locks } : null);
    setNotice("");
  }}>
    <HStack gap="sm" justify="between" wrap>
      <VStack gap="xs" fill>
        <Text as="h4" variant="headline">Passive locks</Text>
        <Text variant="footnote" tone="secondary">{!Object.keys(locks).length
          ? "No locks selected. Choose individual nodes or a branch to keep during this search."
          : "Refine and Rebuild keep your selections connected. Locks last while Optimize is open."}</Text>
      </VStack>
      <DialogTrigger asChild><Button disabled={disabled} size="sm" variant="outline">
        <LockKeyhole />{Object.keys(locks).length ? `Edit locks${pending || draft ? "" : ` (${protectedIds.size} selected)`}` : "Choose passives"}
      </Button></DialogTrigger>
    </HStack>
    <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-[90vw]">
      <DialogHeader>
        <DialogTitle>Choose passives to keep</DialogTitle>
        <DialogDescription>Only the nodes you select get locked. Refine and Rebuild cannot refund them. You can still edit them on the Tree.</DialogDescription>
      </DialogHeader>
      <HStack justify="between" wrap gap="sm">
        <SegmentedControl options={["Single node", "Branch"]} optionHint={optionHint} label="Lock type" value={kind === "Branch" ? 1 : 0}
          onChange={i => { setKind(i ? "Branch" : "Node"); setNotice(""); }} />
        <Text variant="subheadline" role="status" className={protectedIds.size ? "text-gain" : "text-muted-foreground"}>
          {pending ? "Checking branch…" : protectedIds.size ? `${protectedIds.size} selected in green` : "No nodes selected"}
        </Text>
        <Button size="sm" variant="ghost" disabled={!selected.length} onClick={() => { setDraft({}); setNotice(""); }}>Clear all</Button>
      </HStack>
      <Text variant="subheadline">{kind === "Branch"
        ? "Click where the branch starts. Green shows which passives you’ll keep. Click the same passive again to unlock the branch."
        : "Click a passive you’ve taken to keep it. Click again to unlock it. Choose Branch to keep the passives that depend on it too."}</Text>
      <VStack gap="none" className="h-[52vh] overflow-hidden rounded-lg border">
        <PassiveTreeView layout={layout} focusIds={new Set(choices.map(n => n.id))} onPickNode={toggle}
          allocation={{ ...allocation, nodes: allocation.nodes.filter(n => !protectedIds.has(n.id)) }} overlay={allocation} />
      </VStack>
      {(notice || (pending && branches.error)) && <Text variant="footnote" role="alert">{notice || branches.error}</Text>}
      <HStack justify="between" wrap gap="sm">
        <Text variant="footnote" tone="secondary">Paths needed to reach green nodes also stay connected. Other branches can change.</Text>
        <HStack gap="sm">
          <DialogClose asChild><Button variant="outline" size="sm">Cancel</Button></DialogClose>
          <Button size="sm" disabled={pending || (!selected.length && !Object.keys(locks).length)} onClick={() => { onChange(current); setDraft(null); }}>
            {protectedIds.size ? `Lock ${protectedIds.size} ${protectedIds.size === 1 ? "passive" : "passives"}` : Object.keys(locks).length ? "Remove all locks" : "Lock selection"}
          </Button>
        </HStack>
      </HStack>
    </DialogContent>
  </Dialog>;
}

export function OptimizeView({ result, layout, initial, about, onResult }: {
  result: CalcResult; layout: TreeLayout | null; initial: SearchMode; about: string; onResult: (result: CalcResult) => void;
}) {
  const { value: skills } = useSkills();
  const { stats } = result;
  const group = skills?.main_group == null ? null : skills.groups[skills.main_group];
  const mainSkill = group?.skills[group.main_skill];
  const labels = new Map<string, string>();
  for (const [key, label] of common) if (key in stats.output) labels.set(key, label);
  for (const stat of stats.display) if (stat.key in stats.output && !labels.has(stat.key)) labels.set(stat.key, stat.label);
  for (const key of Object.keys(stats.output).sort()) if (!labels.has(key)) labels.set(key, key);
  const [mode, setMode] = useState<SearchMode>(initial === "Both" && !stats.character.main_skill ? "Passives" : initial);
  const [goals, setGoals] = useState<SearchRequest["goals"]>([
    { stat: stats.output.CombinedDPS ? "CombinedDPS" : "Life", weight: 1 },
  ]);
  const [points, setPoints] = useState(4);
  const [strategy, setStrategy] = useState<typeof strategies[number]>("extend");
  const [locks, setLocks] = useState<PassiveLocks>({});
  const [lockedGems, setLockedGems] = useState<number[]>([]);
  const [allocation, setAllocation] = useState(0);
  const [partner, setPartner] = useState<number>();
  const [exhaustive, setExhaustive] = useState(false);
  const pools = result.allocation.points;
  const summary = pools && pointSummary(pools);
  const activeSet = pools?.active_weapon_set;
  const otherSet = activeSet === 1 ? 2 : 1;
  const partners = (skills?.groups ?? []).flatMap((g, index) => {
    const set = g.weapon_sets[otherSet - 1];
    return g.enabled && g.skills.length && set?.enabled && set.usable
      ? [{ index, label: g.display_label, dedicated: !g.weapon_sets[(activeSet ?? 1) - 1]?.enabled }] : [];
  });
  const otherGroup = (partners.find(g => g.index === partner) ?? partners.find(g => g.dedicated)
    ?? partners.find(g => g.index !== skills?.main_group) ?? partners[0])?.index;
  const [slots, setSlots] = useState<number>();
  const [rebuildSupports, setRebuildSupports] = useState(false);
  const [includeLineage, setIncludeLineage] = useState(false);
  const [maxSupportTier, setMaxSupportTier] = useState<number | null>(null);
  const [budget, setBudget] = useState(3);
  const [report, setReport] = useState<SearchResult | null>(null);
  const [stopping, setStopping] = useState(false);
  const [running, setRunning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const active = useRef<string | null>(null);
  const busy = running || applying;
  const useTree = mode !== "Supports";
  const useGems = mode !== "Passives";
  const support = supportPlan(group?.gems ?? [], rebuildSupports, lockedGems, slots);
  const joint = useTree && allocation === 2;
  const available = joint ? pools?.joint_available : allocation === 1 ? pools?.set_available : pools?.available;
  const limit = strategy === "refine" ? pools?.passives.used : available;
  const selectedPoints = Math.min(points, limit ?? points);
  const coverageAdvice = mode === "Supports" && support.suggestions === 1
    ? "Recommended on for one support slot. You can compare every compatible gem for that slot."
    : mode === "Passives" && strategy === "extend" && selectedPoints > 0 && selectedPoints <= 2 && !joint
      ? "Recommended on for one or two spare points. The optimizer will try to check every available path."
      : mode === "Both"
        ? "Recommended off when changing passives and gems together. There are many combinations, so it helps to focus on the most promising ones."
        : "Recommended off for most searches, especially rebuilds. Turn it on for small changes, like filling one support slot or spending two passive points.";
  const next = ["TotalEHP", "CombinedDPS", "AreaOfEffectRadiusMetres", "Life", ...labels.keys()]
    .find(key => labels.has(key) && !goals.some(goal => goal.stat === key));
  const problem = goals.some(g => !labels.has(g.stat)) ? "Choose a stat available on this build."
    : useTree && pools?.level_limit == null ? "Waiting for PoB’s point budget."
    : useTree && strategy === "extend" && !available && pools ? extendBlocker(pools, allocation)
    : useTree && strategy === "refine" && !selectedPoints ? "There are no points to refund. Choose Extend or Rebuild."
    : useTree && strategy === "rebuild" && !pools?.level_limit ? "Check your character level and point budget to plan passive paths."
    : joint && (otherGroup == null || !group?.enabled || stats.character.main_skill_disabled || activeSet === 3)
    ? "Enable a usable skill for each of weapon sets 1 and 2 in Skills."
    : useGems && (!group?.takes_supports || !group.enabled || stats.character.main_skill_disabled)
    ? "Choose an enabled main skill that accepts supports in Skills."
    : useGems ? support.problem : "";

  useEffect(() => {
    setLockedGems([]);
    setRebuildSupports(false);
    setSlots(undefined);
  }, [skills?.main_group, group?.gems.map(g => g.gem_id).join("|")]);

  useEffect(() => {
    setReport(null);
    setError("");
    setRunning(false);
    return () => {
      const token = active.current;
      active.current = null;
      if (token) void cancelSearch(token).catch(err => console.error(err));
    };
  }, [result, mode, goals, points, slots, rebuildSupports, includeLineage, maxSupportTier, budget, allocation, otherGroup, exhaustive, locks, lockedGems, strategy]);

  function updateGoal(index: number, patch: Partial<SearchRequest["goals"][number]>) {
    setGoals(goals.map((goal, i) => i === index ? { ...goal, ...patch } : goal));
  }

  async function search() {
    const token = crypto.randomUUID();
    active.current = token;
    setError("");
    setSaved(false);
    setReport(null);
    setStopping(false);
    setRunning(true);
    try {
      const found = await optimize(token, {
        goals, points: useTree && strategy !== "rebuild" ? selectedPoints : 0, supports: useGems ? support.suggestions : 0,
        strategy: useTree ? strategy : "extend",
        locked_nodes: useTree ? Object.keys(locks).map(Number).filter(id => locks[id] === "Node") : [],
        locked_branches: useTree ? Object.keys(locks).map(Number).filter(id => locks[id] === "Branch") : [],
        locked_supports: useGems ? support.locked : [],
        weapon_set: useTree && allocation === 1 ? activeSet : undefined,
        other_group: joint ? otherGroup : undefined,
        replace_supports: useGems && support.replace, include_lineage: useGems && includeLineage,
        max_support_tier: useGems ? maxSupportTier : null,
        time_ms: budget * 1000, exhaustive,
      });
      if (active.current === token) setReport(found);
    } catch (err) {
      if (active.current === token) setError(String(err));
    } finally {
      if (active.current === token) {
        active.current = null;
        setRunning(false);
      }
    }
  }

  async function apply(selected: number) {
    if (!report) return;
    setApplying(true);
    try {
      onResult(await applyOptimization(report.search_id, selected));
      setSaved(true);
    } catch (err) {
      setError(String(err));
      setReport(null);
    } finally {
      setApplying(false);
    }
  }

  async function changeSettings(update: Promise<CalcResult>) {
    setApplying(true);
    setSaved(false);
    try {
      onResult(await update);
    } catch (err) {
      setError(String(err));
    } finally {
      setApplying(false);
    }
  }

  async function stop() {
    const token = active.current;
    if (!token || stopping) return;
    setStopping(true);
    try {
      await cancelSearch(token);
    } catch (err) {
      if (active.current === token) {
        setStopping(false);
        setError(String(err));
      }
    }
  }
  return <ScrollArea className="min-h-0 flex-1">
    <VStack as="section" gap="lg" padding="lg" className="max-w-4xl">
      <VStack gap="xs">
        <Text as="h2" variant="title2">Optimize</Text>
        <Text tone="secondary" variant="subheadline">{about}</Text>
      </VStack>
      <VStack gap="sm" as="section">
        <HStack gap="sm" justify="between">
          <HStack gap="xs">
            <Text as="h3" variant="headline">Goals</Text>
            <SearchHelp label="goals" hint="Pick up to three stats to improve for your selected skill and current Configuration settings. A plan might trade a little damage for a lot more life. You decide whether to apply it." />
          </HStack>
          {goals.length < 3 && next && <Button size="sm" variant="ghost" disabled={busy}
            onClick={() => setGoals([...goals, { stat: next, weight: 1 }])}><Plus />Add goal</Button>}
        </HStack>
        {mainSkill && <HStack gap="xl" wrap>
          <SummaryStat label="Optimizing" value={mainSkill.name} />
          {mainSkill.stat_sets.length > 1 && <SummaryStat label="Stat set" value={mainSkill.stat_sets[mainSkill.stat_set]} />}
          {mainSkill.parts.length > 1 && <SummaryStat label="Skill part" value={mainSkill.parts[mainSkill.part]} />}
        </HStack>}
        {goals.map((goal, i) => <HStack key={i} gap="sm" wrap>
          <SearchableSelect label="Goal stat" labels={labels} value={goal.stat} disabled={busy}
            size="sm" className="w-56 max-w-full" searchPlaceholder="Search stats…" emptyMessage="No matching stat on this build."
            options={[...labels.keys()].filter(key => key === goal.stat || !goals.some(g => g.stat === key))}
            onValueChange={stat => updateGoal(i, { stat })} />
          <SegmentedControl options={["Maximize", "Minimize"]} optionHint={optionHint} label={`Direction for ${labels.get(goal.stat) ?? goal.stat}`} value={goal.weight < 0 ? 1 : 0}
            onChange={() => { if (!busy) updateGoal(i, { weight: -goal.weight }); }} />
          {goals.length > 1 && <>
            <HStack gap="xs">
              <Text variant="footnote" tone="secondary">Weight</Text>
              <SearchHelp label="goal weight" hint="Give a goal a higher number to make it more important. With damage at 2 and life at 1, a 1% gain in damage counts as much as a 2% gain in life." />
            </HStack>
            <NumberStepper label={`Weight for ${labels.get(goal.stat) ?? goal.stat}`} value={Math.abs(goal.weight)} min={1} max={10} strictMax disabled={busy}
              onCommit={weight => updateGoal(i, { weight: goal.weight < 0 ? -weight : weight })} />
            <Button size="icon-sm" variant="ghost" aria-label={`Remove ${labels.get(goal.stat) ?? goal.stat}`} disabled={busy}
              onClick={() => setGoals(goals.filter((_, n) => n !== i))}><X /></Button>
          </>}
        </HStack>)}
        <Text variant="footnote" tone="secondary">{goals.length > 1
          ? "Use the same weight for equally important goals. Raise the weight of the one you care about most."
          : "Add a goal to balance damage with survivability or another stat."}</Text>
      </VStack>
      <VStack as="section" gap="md">
        <HStack gap="sm" justify="between" wrap>
          <Text as="h3" variant="headline">Search scope</Text>
          <SegmentedControl label="Search scope" options={[...modes]} optionHint={optionHint} value={modes.indexOf(mode)}
            onChange={i => { if (!busy) setMode(modes[i]); }} />
        </HStack>
        <VStack gap="lg" padding="md" className="rounded-lg border bg-background">
          {useTree && pools?.level_limit != null && <HStack gap="sm" justify="between" wrap>
            <VStack gap="xs">
              <HStack gap="xs">
                <Text as="h4" variant="headline">Character level</Text>
                <SearchHelp label="character level" hint="Changing your level here saves it immediately and turns off automatic leveling. For quest points, open Configure points and choose your rewards or a campaign preset." />
              </HStack>
              <Text variant="footnote" tone="secondary">Level changes autosave immediately.</Text>
            </VStack>
            <NumberStepper label="Character level" value={stats.character.level} min={1} max={100} maxLength={3}
              strictMax disabled={busy} onCommit={level => changeSettings(setCharacterLevel(level))} />
          </HStack>}
          {useTree && pools?.passive_ceiling != null && summary && <HStack gap="sm" justify="between" wrap>
            <VStack gap="sm" fill>
              <Text as="h4" variant="headline">Passive point budget</Text>
              <HStack gap="xl" wrap>
                <SummaryStat subdued label="Source" value={summary.source} />
                <SummaryStat subdued label="Passives spent" value={summary.spent} />
                <SummaryStat subdued label="Available for this allocation" value={summary.available(available)} />
              </HStack>
              {summary.explanation && <Text variant="footnote" tone="secondary">{summary.explanation}</Text>}
            </VStack>
            <Dialog>
              <DialogTrigger asChild><Button disabled={busy} size="sm" variant="outline">Configure points</Button></DialogTrigger>
              <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-[min(48rem,calc(100%-2rem))]">
                <DialogHeader>
                  <DialogTitle>Passive point budget</DialogTitle>
                  <DialogDescription>These are the same settings as Configuration. Changes save immediately.</DialogDescription>
                </DialogHeader>
                <PointBudgetSettings result={result} busy={busy} setLevel={level => changeSettings(setCharacterLevel(level))} edit={edit => changeSettings(editConfiguration(edit))} />
                {error && <Text variant="footnote" role="alert" className="text-loss">{error}</Text>}
              </DialogContent>
            </Dialog>
          </HStack>}
          {useTree && <VStack gap="xs">
            <HStack gap="sm" justify="between" wrap>
              <Text as="h4" variant="headline">Passive strategy</Text>
              <SegmentedControl label="Passive strategy" options={strategyLabels} optionHint={optionHint} value={strategies.indexOf(strategy)}
                onChange={i => { if (!busy) setStrategy(strategies[i]); }} />
            </HStack>
            <Text variant="footnote" tone="secondary">{hints[strategyLabels[strategies.indexOf(strategy)]]}</Text>
            <Text variant="footnote" tone="secondary">Class, ascendancy, equipment and active skills stay fixed.</Text>
          </VStack>}
          {useTree && strategy !== "extend" && layout?.version === result.allocation.version &&
            <PassiveLockPicker result={result} layout={layout} locks={locks} onChange={setLocks} disabled={busy} />}
          {useTree && pools && <VStack gap="xs">
            <HStack gap="sm" justify="between" wrap>
              <Text as="h4" variant="headline">Allocate to</Text>
              <SegmentedControl label="Passive allocation" options={["Shared", `Weapon set ${activeSet}`, "Both sets"]}
                optionHint={optionHint}
                value={allocation} onChange={i => { if (!busy) setAllocation(i); }} />
            </HStack>
            <HStack gap="xl" wrap>
              <SummaryStat subdued label={stats.character.main_skill ?? "Current build"} value={`Weapon set ${activeSet}`} />
              {pools.weapon_sets.map((set, i) => <SummaryStat subdued key={i} label={`Set ${i + 1} spent`}
                value={summary?.incomplete ? set.used : `${set.used} of ${pools.set_limit ?? set.max}`} />)}
            </HStack>
            {!joint && <Text variant="footnote" tone="secondary">{allocation === 1
              ? "Use “Stats for” to switch skills. Shared nodes and other sets stay allocated."
              : "Shared nodes apply to every set. Choose Both sets to compare two skills."}</Text>}
            {joint && <>
              <HStack gap="sm" justify="between" wrap>
                <Text variant="subheadline" weight="medium">Set {otherSet} skill</Text>
                <Select disabled={busy || !partners.length} value={String(otherGroup ?? "")} onValueChange={v => setPartner(Number(v))}>
                  <SelectTrigger size="sm" aria-label="Other weapon set skill"><SelectValue placeholder="No usable skill" /></SelectTrigger>
                  <SelectContent>{partners.map(g => <SelectItem key={g.index} value={String(g.index)}>{g.label}</SelectItem>)}</SelectContent>
                </Select>
              </HStack>
              <Text variant="footnote" tone="secondary">Both skills count equally. {useGems && "Only your main skill’s support gems can change."}</Text>
            </>}
          </VStack>}
          {useTree && strategy !== "rebuild" && <HStack gap="sm" justify="between" wrap>
            <VStack gap="xs">
              <Text as="h4" variant="headline">{strategy === "refine" ? "Maximum refunds" : "Points to spend"}</Text>
              <Text variant="footnote" tone="secondary">{strategy === "refine" ? "This also limits how many points you can spend on new passives, including those needed to reach them."
                : available ? `Spend up to ${selectedPoints} of ${available} available points, including travel nodes.`
                : summary?.incomplete ? "Confirm your quest rewards to check for spare points."
                : "Weapon-set points are part of your passive point total. They don’t give you extra points to spend."}</Text>
            </VStack>
            <NumberStepper label="Passive point limit" min={1} max={limit} maxLength={3} strictMax disabled={busy || !limit}
              value={selectedPoints} onCommit={setPoints} />
          </HStack>}
          {useGems && <VStack gap="sm">
            <HStack gap="sm" justify="between" wrap>
              <Text as="h4" variant="headline">Support gem strategy</Text>
              {support.equipped > 0 && <SegmentedControl label="Support gem strategy" options={["Add only", "Rebuild"]}
                value={support.replace ? 1 : 0} onChange={i => { if (!busy) setRebuildSupports(i === 1); }}
                optionHint={option => option === "Add only"
                  ? "Keep every support gem you have. Only look for gems to fill empty slots."
                  : "Try a new combination of support gems for this skill. Choose which ones must stay."} />}
            </HStack>
            <HStack gap="xl" wrap>
              <SummaryStat subdued label="Main skill" value={group?.display_label || "None selected"} />
              <SummaryStat subdued label="Supports equipped" value={support.equipped} />
            </HStack>
            <HStack gap="sm" justify="between" wrap>
              <VStack gap="xs">
                <HStack gap="xs">
                  <Text variant="subheadline" weight="medium">Total support slots</Text>
                  <SearchHelp label="total support slots" hint="If two sockets are filled and one is empty, enter 3. Both strategies use this as the maximum number of supports in your plan." />
                </HStack>
                <Text variant="footnote" tone="secondary">Enter the number of sockets on your skill, including filled ones.</Text>
              </VStack>
              <NumberStepper label="Total support slots" min={support.minimum} max={maxSupportSlots}
                strictMax disabled={busy} value={support.total} onCommit={setSlots} />
            </HStack>
            {support.replace && <VStack gap="xs">
              <Text variant="subheadline" weight="medium">Supports to keep</Text>
              <Text variant="footnote" tone="secondary">Check the gems you want to keep. Unchecked gems may be replaced or removed.</Text>
              {group?.gems.map((gem, index) => gem.support && <HStack key={index} as="label" gap="sm">
                <Checkbox checked={gem.fixed || support.locked.includes(index)} disabled={busy || gem.fixed}
                  onCheckedChange={v => setLockedGems(v ? [...lockedGems, index] : lockedGems.filter(i => i !== index))} />
                <Text variant="subheadline">{gem.name}{gem.fixed && " (always kept)"}</Text>
              </HStack>)}
            </VStack>}
            <Text variant="footnote" tone="secondary">
              {support.problem || (support.replace
                ? `${support.kept ? `Keep ${support.kept} selected and try` : "Try"} up to ${support.suggestions} support ${support.suggestions === 1 ? "gem" : "gems"}. The plan may leave slots empty.`
                : `${support.equipped ? "Keep all equipped supports and add" : "Add"} up to ${support.suggestions} new support ${support.suggestions === 1 ? "gem" : "gems"}.`)}
            </Text>
            {skills && <VStack gap="xs">
              <HStack gap="sm" justify="between" wrap>
                <HStack gap="xs">
                  <Text variant="subheadline" weight="medium">Maximum support gem tier</Text>
                  <SearchHelp label="maximum support gem tier" hint={"Uncut Support Gems drop based on area level. Auto uses your character level as an estimate. Choose the highest tier you have to limit new suggestions.\n\nGems you keep are unaffected. Lineage supports have a separate setting."} />
                </HStack>
                <Select value={maxSupportTier == null ? "auto" : String(maxSupportTier)} disabled={busy}
                  onValueChange={value => setMaxSupportTier(value === "auto" ? null : Number(value))}>
                  <SelectTrigger size="sm" aria-label="Maximum support gem tier"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Auto (Tier {skills.recommended_support_tier})</SelectItem>
                    {skills.support_tier_area_levels.map((area, index) =>
                      <SelectItem key={area} value={String(index + 1)}>Tier {index + 1} (area level {area}+)</SelectItem>)}
                  </SelectContent>
                </Select>
              </HStack>
              <Text variant="footnote" tone="secondary">{maxSupportTier == null
                ? `Estimated from character level ${stats.character.level}. Choose a lower tier if you haven’t found one yet.`
                : `Only suggests cuttable supports up to Tier ${maxSupportTier}. Switch to Auto to follow your level.`}</Text>
            </VStack>}
            <VStack gap="xs">
              <LabeledCheckbox label="Include Lineage supports" checked={includeLineage} disabled={busy}
                onChange={setIncludeLineage} hint={lineageHelp} />
              <Text variant="footnote" tone="secondary">Turn this on if you’re willing to find or trade for these special gems.</Text>
            </VStack>
          </VStack>}
          <HStack gap="sm" justify="between" wrap>
            <HStack gap="xs">
              <Text as="h4" variant="headline">Time budget</Text>
              <SearchHelp label="time budget" hint="Start with 3 seconds for a quick check. Try 30 seconds or more for a rebuild. Preparing the search and checking the results can take a little extra time." />
            </HStack>
            <Select value={String(budget)} onValueChange={v => setBudget(Number(v))} disabled={busy}>
              <SelectTrigger size="sm" aria-label="Time budget"><SelectValue /></SelectTrigger>
              <SelectContent>{budgets.map(s => <SelectItem key={s} value={String(s)}>
                {s < 60 ? `${s} sec` : `${s / 60} min`}
              </SelectItem>)}</SelectContent>
            </Select>
          </HStack>
          <VStack gap="xs">
            <HStack gap="xs">
              <HStack as="label" gap="sm">
                <Checkbox disabled={busy} checked={exhaustive} onCheckedChange={v => setExhaustive(v === true)} />
                <Text variant="subheadline">Try every eligible combination</Text>
              </HStack>
              <SearchHelp label="search coverage" hint={"Leave it off for a quick recommendation or a full rebuild. The optimizer spends more time on changes that look promising.\n\nTurn it on when you want to check every option for a small change, like picking one support gem. The time limit still applies."} />
            </HStack>
            <Text variant="footnote" tone="secondary">{coverageAdvice}</Text>
            {exhaustive && <Text variant="footnote" tone="secondary">The search may run out of time. The results will tell you whether it checked every combination.</Text>}
          </VStack>
        </VStack>
        {running ? <SearchProgress mode={mode} seconds={budget} stopping={stopping} stop={stop} /> : <HStack gap="sm" wrap>
          {(!report || !!report.plans.length) && <Button disabled={busy || !!problem} onClick={search}><ScanSearch />Find improvements</Button>}
          {saved && <Text role="status" className="text-gain">Applied and saved</Text>}
          {problem && problem !== support.problem && <Text tone="secondary" variant="subheadline">{problem}</Text>}
        </HStack>}
        {error && <Text role="alert" className="text-destructive">{error}</Text>}
      </VStack>
      {report && <OptimizationResults key={report.search_id} report={report} mode={mode} goals={goals} labels={labels}
        result={result} layout={layout} busy={busy || !!problem} apply={apply} retry={search} />}
    </VStack>
  </ScrollArea>;
}
