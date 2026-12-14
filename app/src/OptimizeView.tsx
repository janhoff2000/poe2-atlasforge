import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, ChevronUp, ChevronsUpDown, CircleHelp, LoaderCircle, LockKeyhole, Plus, ScanSearch, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { HStack, VStack } from "@/components/ui/layout";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { HelpTooltip } from "@/components/ui/tooltip";
import { applyOptimization, cancelSearch, editConfiguration, formatStat, nodePreview, optimize, setCharacterLevel, SORT_FIELDS,
  type CalcResult, type SearchRequest, type SearchResult, type TreeLayout } from "./engine";
import { PassiveTreeView } from "./tree/PassiveTreeView";
import { PointBudgetSettings } from "./ConfigurationView";
import { useSkills } from "./skills/SkillData";
import { useEngine } from "./use-engine";

const modes = ["Passives", "Supports", "Both"] as const;
const strategies = ["extend", "refine", "rebuild"] as const;
const strategyLabels = ["Extend", "Refine", "Rebuild"];
const hints: Record<string, string> = {
  Passives: "Search connected passive paths while keeping all gems in place.",
  Supports: "Test compatible supports for the main skill. The passive tree stays as it is.",
  Both: "Try passive paths and supports together. A gem can be stronger with a different tree.",
  Extend: "Keep every allocated node. Spend up to the number of additional points you choose.",
  Refine: "Refund weaker branches and try spending those points on better paths. Only plans that improve your overall score are shown.",
  Rebuild: "Reconsider all unlocked paths in the selected allocation together. The level and protected paths determine how many points can move.",
  Shared: "Plan nodes that apply in every weapon set. Existing set-specific paths stay in place.",
  "Both sets": "Compare shared paths with separate paths for sets 1 and 2. Each skill contributes equally to the score.",
  Maximize: "Prefer larger values, for example higher damage or more life.",
  Minimize: "Prefer smaller values, for example a lower mana cost.",
  "Single node": "Keep this passive connected. Other nodes farther along the branch can still change.",
  Branch: "Keep this node and all allocated nodes that would disconnect if it were refunded.",
};
const optionHint = (option: string) => hints[option];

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

function StatPicker({ labels, selected, excluded, disabled, onPick }: {
  labels: Map<string, string>; selected: string; excluded: string[]; disabled: boolean; onPick: (stat: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button variant="outline" size="sm" disabled={disabled} className="w-56 max-w-full" aria-label={`Goal stat, ${selected}`}>
        <Text lines={1} variant="subheadline">{labels.get(selected) ?? selected}</Text><ChevronsUpDown />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-80">
      <Command>
        <CommandInput placeholder="Search PoB stats…" />
        <CommandList>
          <CommandEmpty>No matching stat on this build.</CommandEmpty>
          {[...labels].map(([key, label]) => excluded.includes(key) && key !== selected ? null :
            <CommandItem key={key} value={key} keywords={[label]} onSelect={() => { onPick(key); setOpen(false); }}>
              {key === selected && <Check />}
              {label}
            </CommandItem>)}
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>;
}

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
        <Text weight="medium">Passive locks</Text>
        <Text variant="footnote" tone="secondary">{!Object.keys(locks).length
          ? "No locks selected. Choose individual nodes or a branch to keep during this search."
          : "Refine and Rebuild keep your selections connected. Locks last while Optimize is open."}</Text>
      </VStack>
      <DialogTrigger asChild><Button disabled={disabled} size="sm" variant="outline">
        <LockKeyhole />{Object.keys(locks).length ? `Edit locks${pending || draft ? "" : ` · ${protectedIds.size} selected`}` : "Choose passives"}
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
        ? "Click the first allocated node after a fork. Green includes every allocated node that would disconnect if you removed it. Click the same root again to unlock the branch."
        : "Click an allocated node to keep it. Click again to deselect it. Choose Branch to protect a whole subtree."}</Text>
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
  const supports = group?.gems.filter(g => g.support) ?? [];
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
  const activeSet = pools?.active_weapon_set;
  const otherSet = activeSet === 1 ? 2 : 1;
  const partners = (skills?.groups ?? []).flatMap((g, index) => {
    const set = g.weapon_sets[otherSet - 1];
    return g.enabled && g.skills.length && set?.enabled && set.usable
      ? [{ index, label: g.display_label, dedicated: !g.weapon_sets[(activeSet ?? 1) - 1]?.enabled }] : [];
  });
  const otherGroup = (partners.find(g => g.index === partner) ?? partners.find(g => g.dedicated)
    ?? partners.find(g => g.index !== skills?.main_group) ?? partners[0])?.index;
  const [slots, setSlots] = useState(2);
  const [replace, setReplace] = useState(false);
  const [budget, setBudget] = useState(3);
  const [report, setReport] = useState<SearchResult | null>(null);
  const [selected, setSelected] = useState(0);
  const [showChanges, setShowChanges] = useState(false);
  const results = useRef<HTMLElement>(null);
  const [running, setRunning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const active = useRef<string | null>(null);
  const busy = running || applying;
  const useTree = mode !== "Supports";
  const useGems = mode !== "Passives";
  const protectedSlots = group?.gems.filter((g, i) => g.support && (!replace || g.fixed || lockedGems.includes(i))).length ?? 0;
  const joint = useTree && allocation === 2;
  const available = joint ? pools?.joint_available : allocation === 1 ? pools?.set_available : pools?.available;
  const limit = strategy === "refine" ? pools?.passives.used : available;
  const selectedPoints = Math.min(points, limit ?? points);
  const plan = report?.plans[selected];
  const changes = plan ? [...plan.nodes, ...plan.refunded] : [];
  useEffect(() => {
    setShowChanges(false);
    if (report) results.current?.scrollIntoView({ block: "nearest" });
  }, [report, selected]);
  const next = ["TotalEHP", "CombinedDPS", "AreaOfEffectRadiusMetres", "Life", ...labels.keys()]
    .find(key => labels.has(key) && !goals.some(goal => goal.stat === key));
  const problem = goals.some(g => !labels.has(g.stat)) ? "Choose a stat available on this build."
    : useTree && pools?.level_limit == null ? "Waiting for PoB’s point budget."
    : useTree && strategy === "extend" && !available ? "No points left here. Check your budget, try Refine or search supports only."
    : useTree && strategy === "refine" && !selectedPoints ? "There are no points to refund. Choose Extend or Rebuild."
    : useTree && strategy === "rebuild" && !pools?.level_limit ? "Check your character level and point budget to plan passive paths."
    : joint && (otherGroup == null || !group?.enabled || stats.character.main_skill_disabled || activeSet === 3)
    ? "Enable a usable skill for each of weapon sets 1 and 2 in Skills."
    : useGems && (!group?.takes_supports || !group.enabled || stats.character.main_skill_disabled)
    ? "Choose an enabled main skill that accepts supports in Skills."
    : useGems && slots + protectedSlots > 5 ? "Reduce the number of additions or unlock some supports." : "";

  useEffect(() => {
    setLockedGems([]);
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
  }, [result, mode, goals, points, slots, replace, budget, allocation, otherGroup, exhaustive, locks, lockedGems, strategy]);

  function updateGoal(index: number, patch: Partial<SearchRequest["goals"][number]>) {
    setGoals(goals.map((goal, i) => i === index ? { ...goal, ...patch } : goal));
  }

  async function search() {
    const token = crypto.randomUUID();
    active.current = token;
    setError("");
    setSaved(false);
    setReport(null);
    setSelected(0);
    setRunning(true);
    try {
      const found = await optimize(token, {
        goals, points: useTree && strategy !== "rebuild" ? selectedPoints : 0, supports: useGems ? slots : 0,
        strategy: useTree ? strategy : "extend",
        locked_nodes: useTree ? Object.keys(locks).map(Number).filter(id => locks[id] === "Node") : [],
        locked_branches: useTree ? Object.keys(locks).map(Number).filter(id => locks[id] === "Branch") : [],
        locked_supports: useGems && replace ? lockedGems : [],
        weapon_set: useTree && allocation === 1 ? activeSet : undefined,
        other_group: joint ? otherGroup : undefined,
        replace_supports: useGems && replace, time_ms: budget * 1000, exhaustive,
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

  async function apply() {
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

  function display(key: string, value: number) {
    const stat = stats.display.find(s => s.key === key);
    return stat ? formatStat({ ...stat, value }) : value.toLocaleString("en-US", { maximumFractionDigits: 3 });
  }

  return <VStack fill gap="none" className="min-h-0 overflow-y-auto">
    <VStack as="section" gap="lg" padding="lg" className="max-w-4xl">
      <VStack gap="xs">
        <Text as="h2" variant="title2">Optimize</Text>
        <Text tone="secondary" variant="subheadline">{about}</Text>
      </VStack>
      <VStack gap="sm" as="section">
        <HStack gap="sm" justify="between">
          <HStack gap="xs">
            <Text as="h3" variant="headline">Goals</Text>
            <SearchHelp label="goals" hint="Pick up to three stats. PoB uses the skill selected in Stats for and your Configuration settings. A plan can trade one stat for a larger improvement in another." />
          </HStack>
          {goals.length < 3 && next && <Button size="sm" variant="ghost" disabled={busy}
            onClick={() => setGoals([...goals, { stat: next, weight: 1 }])}><Plus />Add goal</Button>}
        </HStack>
        {goals.map((goal, i) => <HStack key={i} gap="sm" wrap>
          <StatPicker labels={labels} selected={goal.stat} excluded={goals.map(g => g.stat)} disabled={busy}
            onPick={stat => updateGoal(i, { stat })} />
          <SegmentedControl options={["Maximize", "Minimize"]} optionHint={optionHint} label={`Direction for ${goal.stat}`} value={goal.weight < 0 ? 1 : 0}
            onChange={() => { if (!busy) updateGoal(i, { weight: -goal.weight }); }} />
          {goals.length > 1 && <>
            <Text variant="footnote" tone="secondary">Weight</Text>
            <NumberStepper label={`Weight for ${goal.stat}`} value={Math.abs(goal.weight)} min={1} max={10} strictMax disabled={busy}
              onCommit={weight => updateGoal(i, { weight: goal.weight < 0 ? -weight : weight })} />
            <Button size="icon-sm" variant="ghost" aria-label={`Remove ${goal.stat}`} disabled={busy}
              onClick={() => setGoals(goals.filter((_, n) => n !== i))}><X /></Button>
          </>}
        </HStack>)}
        <Text variant="footnote" tone="secondary">{goals.length > 1
          ? "Weights balance relative changes. A weight of 2 gives a goal twice the influence of 1."
          : "Add a goal to balance damage with survivability or another stat."}</Text>
      </VStack>
      <VStack as="section" gap="md">
        <HStack gap="sm" justify="between" wrap>
          <Text as="h3" variant="headline">Search scope</Text>
          <SegmentedControl label="Search scope" options={[...modes]} optionHint={optionHint} value={modes.indexOf(mode)}
            onChange={i => { if (!busy) setMode(modes[i]); }} />
        </HStack>
        <VStack gap="md" padding="md" className="rounded-lg border bg-background">
          {useTree && pools?.level_limit != null && <HStack gap="sm" justify="between" wrap>
            <VStack gap="xs">
              <HStack gap="xs">
                <Text weight="medium">Character level</Text>
                <SearchHelp label="point budget" hint="PoB estimates quest rewards from your level. Use Configure points to enter your actual totals. Changing level switches to manual leveling and saves immediately." />
              </HStack>
              <Text variant="footnote" tone="secondary">Level changes autosave immediately.</Text>
            </VStack>
            <NumberStepper label="Character level" value={stats.character.level} min={1} max={100} maxLength={3}
              strictMax disabled={busy} onCommit={level => changeSettings(setCharacterLevel(level))} />
          </HStack>}
          {useTree && pools?.passive_ceiling != null && <HStack gap="sm" justify="between" wrap>
            <VStack gap="xs">
              <Text weight="medium">Passive point budget</Text>
              <Text variant="footnote" tone="secondary">{pools.manual_budget ? "Manual" : "PoB estimate"} · {pools.passives.used} of {pools.level_limit} used · {available} available here</Text>
            </VStack>
            <Dialog>
              <DialogTrigger asChild><Button disabled={busy} size="sm" variant="outline">Configure points</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Passive point budget</DialogTitle>
                  <DialogDescription>These are the same settings as Configuration. Changes save immediately.</DialogDescription>
                </DialogHeader>
                <PointBudgetSettings points={pools} busy={busy} edit={edit => changeSettings(editConfiguration(edit))} />
                {error && <Text variant="footnote" role="alert" className="text-loss">{error.split("stack traceback:")[0]}</Text>}
              </DialogContent>
            </Dialog>
          </HStack>}
          {useTree && <VStack gap="xs">
            <HStack gap="sm" justify="between" wrap>
              <Text weight="medium">Passive strategy</Text>
              <SegmentedControl label="Passive strategy" options={strategyLabels} optionHint={optionHint} value={strategies.indexOf(strategy)}
                onChange={i => { if (!busy) setStrategy(strategies[i]); }} />
            </HStack>
            <Text variant="footnote" tone="secondary">{strategy === "rebuild"
              ? "Replan unlocked paths using your full point budget. Protected paths count toward that total."
              : hints[strategyLabels[strategies.indexOf(strategy)]]}</Text>
            <Text variant="footnote" tone="secondary">Class, ascendancy, equipment and active skills stay fixed.</Text>
          </VStack>}
          {useTree && strategy !== "extend" && layout?.version === result.allocation.version &&
            <PassiveLockPicker result={result} layout={layout} locks={locks} onChange={setLocks} disabled={busy} />}
          {useTree && pools && <VStack gap="xs">
            <HStack gap="sm" justify="between" wrap>
              <Text weight="medium">Allocate to</Text>
              <SegmentedControl label="Passive allocation" options={["Shared", `Weapon set ${activeSet}`, "Both sets"]}
                optionHint={option => hints[option] ?? "Only change passives used by this weapon set. Shared nodes and other sets stay allocated."}
                value={allocation} onChange={i => { if (!busy) setAllocation(i); }} />
            </HStack>
            <Text variant="footnote" tone="secondary">
              {stats.character.main_skill ?? "Current build"} uses set {activeSet}. {pools.weapon_sets.map((set, i) =>
                `Set ${i + 1} · ${set.used}/${pools.set_limit ?? set.max}`).join("   ")}
            </Text>
            {!joint && <Text variant="footnote" tone="secondary">{allocation === 1
              ? "Use “Stats for” to switch skills. Shared nodes and other sets stay allocated."
              : "Shared nodes apply to every set. Choose Both sets to compare two skills."}</Text>}
            {joint && <>
              <HStack gap="sm" justify="between" wrap>
                <Text weight="medium">Set {otherSet} skill</Text>
                <Select disabled={busy || !partners.length} value={String(otherGroup ?? "")} onValueChange={v => setPartner(Number(v))}>
                  <SelectTrigger size="sm" aria-label="Other weapon set skill"><SelectValue placeholder="No usable skill" /></SelectTrigger>
                  <SelectContent>{partners.map(g => <SelectItem key={g.index} value={String(g.index)}>{g.label}</SelectItem>)}</SelectContent>
                </Select>
              </HStack>
              <Text variant="footnote" tone="secondary">Both skills count equally. PoB compares shared and specialized paths. {useGems && "Support changes apply to the main group only."}</Text>
            </>}
          </VStack>}
          {useTree && strategy !== "rebuild" && <HStack gap="sm" justify="between" wrap>
            <VStack gap="xs">
              <Text weight="medium">{strategy === "refine" ? "Maximum refunds" : "Points to spend"}</Text>
              <Text variant="footnote" tone="secondary">{strategy === "refine" ? "Limits both refunds and replacement points, including travel."
                : available ? `Spend up to ${selectedPoints} of ${available} available points, including travel nodes.`
                : "No unspent points for this allocation. Check your level or point budget."}</Text>
            </VStack>
            <NumberStepper label="Passive point limit" min={1} max={limit} maxLength={3} strictMax disabled={busy || !limit}
              value={selectedPoints} onCommit={setPoints} />
          </HStack>}
          {useGems && <VStack gap="sm">
            <HStack gap="sm" justify="between" wrap>
              <VStack gap="xs">
                <Text weight="medium">{replace ? "Unlocked support slots" : "Additional supports"}</Text>
                <Text variant="footnote" tone="secondary">{group?.display_label || "No main skill"} · {supports.length} equipped</Text>
              </VStack>
              <NumberStepper label="Maximum supports to try" min={1} max={5} strictMax disabled={busy}
                value={slots} onCommit={setSlots} />
            </HStack>
            {supports.length > 0 && <>
              <HStack as="label" gap="sm">
                <Checkbox checked={replace} disabled={busy} onCheckedChange={v => setReplace(v === true)} />
                <Text variant="subheadline">Replace removable supports</Text>
              </HStack>
              <Text variant="footnote" tone="secondary">{replace
                ? "Unlocked supports can be removed even if fewer gems replace them. Lock any you want to keep."
                : "All equipped supports stay in place. Only empty slots are considered."}</Text>
            </>}
            {replace && group?.gems.map((gem, index) => gem.support && <HStack key={index} as="label" gap="sm">
              <Checkbox checked={gem.fixed || lockedGems.includes(index)} disabled={busy || gem.fixed}
                onCheckedChange={v => setLockedGems(v ? [...lockedGems, index] : lockedGems.filter(i => i !== index))} />
              <Text variant="subheadline">Lock {gem.name}</Text>
            </HStack>)}
          </VStack>}
          <HStack gap="sm" justify="between" wrap>
            <HStack gap="xs">
              <Text weight="medium">Time budget</Text>
              <SearchHelp label="time budget" hint="Start with 3 seconds. Try 30 seconds or longer for a full rebuild or multiple goals. Setup and the last PoB calculation can add time. Stop early to keep the best plans found." />
            </HStack>
            <Select value={String(budget)} onValueChange={v => setBudget(Number(v))} disabled={busy}>
              <SelectTrigger size="sm" aria-label="Time budget"><SelectValue /></SelectTrigger>
              <SelectContent>{budgets.map(s => <SelectItem key={s} value={String(s)}>
                {s < 60 ? `${s} sec` : `${s / 60} min`}
              </SelectItem>)}</SelectContent>
            </Select>
          </HStack>
          <HStack gap="xs">
            <HStack as="label" gap="sm">
              <Checkbox disabled={busy} checked={exhaustive} onCheckedChange={v => setExhaustive(v === true)} />
              <Text variant="subheadline">Try every eligible combination</Text>
            </HStack>
            <SearchHelp label="search coverage" hint="Best for small searches. The first 35% of the budget, up to 10 seconds, prioritizes promising choices. Remaining time goes to untested combinations. Large trees can take much longer than the time limit." />
          </HStack>
          <Text variant="footnote" tone="secondary">{exhaustive
            ? "Checks promising combinations first, then the remaining options until time runs out."
            : "Prioritizes promising combinations across different branches. Stop early to see the best results so far."}</Text>
        </VStack>
        <HStack gap="sm" wrap>
          {running ? <>
            <LoaderCircle className="size-4 animate-spin" />
            <Text role="status">Testing combinations in PoB…</Text>
            <Button size="sm" variant="outline" onClick={() => {
              if (active.current) void cancelSearch(active.current).catch(err => setError(String(err)));
            }}>Stop search</Button>
          </> : <Button disabled={busy || !!problem} onClick={search}><ScanSearch />Find improvements</Button>}
          {saved && <Text role="status" className="text-gain">Applied and saved</Text>}
          {problem && <Text tone="secondary" variant="subheadline">{problem}</Text>}
        </HStack>
        {error && <Text role="alert" className="text-destructive">{error.split("stack traceback:")[0]}</Text>}
      </VStack>
      {report && <VStack ref={results} as="section" gap="md" className="border-t" paddingY="md">
        <HStack gap="sm" wrap justify="between">
          <Text as="h3" variant="headline">{report.cancelled ? "Search stopped" : report.exhaustive ? "All eligible combinations tested" : "Best found in a limited search"}</Text>
          <Text role="status" variant="footnote" tone="secondary">{report.tested.toLocaleString()} tested · {(report.elapsed_ms / 1000).toFixed(2)} s</Text>
        </HStack>
        <Text variant="footnote" tone="secondary">{report.exhaustive
          ? "PoB checked every combination in this search’s eligible pool. Your goals, locks and limits define that pool."
          : "Other combinations could score higher. Try a longer search or narrow the scope to compare fewer options."}</Text>
        {!plan ? <Text tone="secondary">{report.candidates ? "No improvement found. Try a different goal or a larger budget." : "No eligible options within these limits."}</Text> : <>
          {report.plans.length > 1 && <SegmentedControl label="Ranked plans" options={report.plans.map((_, i) => `Plan ${i + 1}`)}
            value={selected} onChange={i => { if (!busy) setSelected(i); }} />}
          <VStack gap="sm">
            {report.baseline.map((before, i) => {
              const { stat, weight } = goals[i % goals.length];
              const after = plan.values[i];
              const improved = weight > 0 ? after > before : after < before;
              return <HStack key={i} gap="sm" justify="between" wrap>
                <Text>{report.other_weapon_set && `Set ${i < goals.length ? report.active_weapon_set : report.other_weapon_set} · `}{labels.get(stat)}</Text>
                <HStack gap="sm">
                  <Text tone="secondary">{display(stat, before)}</Text><ArrowRight className="size-3 text-muted-foreground" />
                  <Text className={after === before ? "" : improved ? "text-gain" : "text-loss"}>{display(stat, after)}</Text>
                </HStack>
              </HStack>;
            })}
          </VStack>
          {!!changes.length && <VStack gap="xs">
            <HStack gap="sm" justify="between" wrap>
              <Text weight="medium">{report.other_weapon_set ? "Both sets" : report.weapon_set ? `Weapon set ${report.weapon_set}` : "Shared paths"} · {plan.point_cost} of {report.point_limit} points</Text>
              {layout?.version === result.allocation.version && <Dialog>
                <DialogTrigger asChild><Button size="sm" variant="outline">Preview on tree</Button></DialogTrigger>
                <DialogContent className="sm:max-w-[90vw]">
                  <DialogHeader>
                    <DialogTitle>Plan {selected + 1} · Passive paths</DialogTitle>
                    <DialogDescription>Green marks additions and red marks refunds. Drag to pan and scroll to zoom.</DialogDescription>
                  </DialogHeader>
                  <VStack gap="none" className="h-[70vh] overflow-hidden rounded-lg border">
                    <PassiveTreeView layout={layout} allocation={result.allocation} focusIds={new Set(changes.map(n => n.id))}
                      overlay={{ ...result.allocation, nodes: [...result.allocation.nodes.filter(n => !plan.refunded.some(r => r.id === n.id)),
                        ...plan.nodes.map(node => ({ id: node.id, weapon_set: node.weapon_set, chosen: null }))] }} />
                  </VStack>
                </DialogContent>
              </Dialog>}
            </HStack>
            <HStack gap="sm" wrap>
              <Button size="sm" variant="ghost" aria-expanded={showChanges} onClick={() => setShowChanges(!showChanges)}>
                {showChanges ? <ChevronUp /> : <ChevronDown />} {plan.nodes.length} added · {plan.refunded.length} refunded
              </Button>
              <HelpTooltip hint="Shared travel is paid once. Weapon sets share a budget, so two set-specific nodes can cost one point.">
                <Text tabIndex={0} tone="secondary" variant="footnote">How points are counted</Text>
              </HelpTooltip>
            </HStack>
            {showChanges && <VStack gap="xs" className="max-h-64 overflow-y-auto">
            {plan.refunded.map(node => <Text key={node.id} variant="subheadline" className="text-loss" title={String(node.id)}>
              Refund {node.name} · {node.stats.join(" / ")}
            </Text>)}
            {plan.nodes.map(node => <Text key={node.id} variant="subheadline" title={String(node.id)}>
              {report.other_weapon_set && (node.weapon_set ? `Set ${node.weapon_set} · ` : "Shared · ")}{node.name} · {node.stats.join(" / ")}
            </Text>)}
            </VStack>}
          </VStack>}
          {!!report.removed.length && <Text variant="subheadline">Remove {report.removed.join(", ")}</Text>}
          {!!plan.gems.length && <Text variant="subheadline">Add {plan.gems.map(g => g.name).join(", ")}</Text>}
          <Text variant="footnote" tone="secondary">Preview uses the current level and fight settings. Check socket availability and requirements. Applying recalculates and autosaves the build.</Text>
          <HStack gap="sm">
            <Button disabled={busy} onClick={apply}><Check />Apply plan {selected + 1}</Button>
          </HStack>
        </>}
      </VStack>}
    </VStack>
  </VStack>;
}
