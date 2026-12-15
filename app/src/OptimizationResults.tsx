import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, CircleStop, Minus, Network, Plus, RotateCcw, SearchX } from "lucide-react";
import { ClassPortrait } from "@/ClassPortrait";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Disclosure } from "@/components/ui/disclosure";
import { HStack, VStack } from "@/components/ui/layout";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Text } from "@/components/ui/text";
import { HelpTooltip } from "@/components/ui/tooltip";
import { formatStat, gemList, type CalcResult, type SearchRequest, type SearchResult, type TreeLayout } from "./engine";
import { planDifferences } from "./plan-differences";
import { GemIcon } from "./skills/GemIcon";
import { GemHover } from "./skills/GemTooltip";
import { LineageBadge } from "./skills/LineageBadge";
import { useSkills } from "./skills/SkillData";
import { NodeHover } from "./tree/NodeTooltip";
import { PassiveTreeView } from "./tree/PassiveTreeView";
import { useEngine } from "./use-engine";

type Plan = SearchResult["plans"][number];

const searchDescriptions = {
  Passives: "Exploring different passive tree layouts.",
  Supports: "Testing compatible support gem combinations.",
  Both: "Testing combinations of passive nodes and support gems.",
};

export function SearchProgress({ mode, seconds, stop, stopping }: {
  mode: keyof typeof searchDescriptions; seconds: number; stop: () => void; stopping: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.scrollIntoView({ block: "nearest" });
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed((performance.now() - start) / 1000), 200);
    return () => window.clearInterval(timer);
  }, []);
  return <VStack ref={panel} gap="sm" padding="md" className="rounded-xl border bg-background">
    <HStack gap="sm" wrap justify="between">
      <Text variant="headline" role="status">{stopping ? "Stopping search…" : "Searching for improvements…"}</Text>
      <Button variant="outline" size="sm" disabled={stopping} onClick={stop}><CircleStop />Stop search</Button>
    </HStack>
    <Progress label="Time budget elapsed" value={elapsed / seconds * 100} />
    <HStack gap="sm" justify="between" wrap>
      <Text variant="footnote" tone="secondary">{stopping ? "Collecting the best results so far." : searchDescriptions[mode]}</Text>
      <Text variant="footnote" className="tabular-nums">{elapsed.toFixed(1)} s elapsed / {seconds} s budget</Text>
    </HStack>
  </VStack>;
}

function SupportChanges({ plan }: { plan: Plan }) {
  const { value: skills } = useSkills();
  const { value: catalog, error } = useEngine(gemList, []);
  const groupIndex = skills?.main_group;
  const group = groupIndex == null ? undefined : skills?.groups[groupIndex];
  function equipped({ index, name }: Plan["removed"][number]) {
    const current = group?.gems[index];
    const art = current ?? catalog?.find(g => g.support && g.name === name);
    const ref = current?.has_tooltip && groupIndex != null ? { group: groupIndex, gem: index } : null;
    return { name, art, ref };
  }
  const columns = [
    { label: "Remove", items: plan.removed.map(equipped) },
    { label: "Enable", items: plan.enabled.map(equipped) },
    { label: "Add", items: plan.gems.map(({ name, id }) => ({ name, art: catalog?.find(g => g.id === id), ref: { id } })) },
  ];
  return <VStack gap="sm">
    <Text as="h4" variant="headline">Support gems{group && ` for ${group.display_label}`}</Text>
    <HStack align="start" gap="md" wrap>
      {columns.map(({ label, items }) => items.length > 0 && <VStack key={label} fill gap="xs" className="min-w-[min(100%,13rem)]">
        <ChangeLabel add={label !== "Remove"} label={label} />
        {items.map(({ name, art, ref }, index) => {
          const row = <HStack gap="sm" padding="sm" tabIndex={art && ref ? 0 : undefined}
            className="rounded-lg border bg-background hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring">
            <GemIcon gem={art ?? null} size="sm" />
            <Text variant="subheadline" weight="medium" style={{ color: art?.color ?? undefined }}>{name}</Text>
            {art && "lineage" in art && art.lineage && <LineageBadge />}
          </HStack>;
          return art && ref ? <GemHover key={index} gem={ref} art={art}>{row}</GemHover> : <VStack key={index}>{row}</VStack>;
        })}
      </VStack>)}
    </HStack>
    {error && <Text variant="footnote" role="alert" className="text-loss">{error}</Text>}
  </VStack>;
}

function ChangeLabel({ add, label }: { add: boolean; label: string }) {
  const Icon = add ? Plus : Minus;
  return <HStack gap="xs" className={add ? "text-gain" : "text-loss"}>
    <Icon className="size-4" aria-hidden /><Text variant="footnote" weight="medium">{label}</Text>
  </HStack>;
}

function PassiveChanges({ plan, layout, allocation, report, rank }: {
  plan: Plan; layout: TreeLayout | null; allocation: CalcResult["allocation"]; report: SearchResult; rank: number;
}) {
  const [open, setOpen] = useState(false);
  const changes = [...plan.refunded, ...plan.nodes];
  const columns = [{ add: false, nodes: plan.refunded }, { add: true, nodes: plan.nodes }];
  const tree = open && layout ? new Map(layout.nodes.map(n => [n.id, n])) : null;
  const scope = report.other_weapon_set ? "Both weapon sets" : report.weapon_set ? `Weapon set ${report.weapon_set}` : "Shared paths";
  return <VStack gap="sm">
    <HStack gap="sm" wrap justify="between">
      <VStack gap="xs">
        <Text as="h4" variant="headline">Passive tree</Text>
        <HStack gap="md" wrap>
          <Text variant="footnote" tone="secondary">{scope}</Text>
          <HelpTooltip hint="Shared passives cost one point each. For separate passives, only the higher set total counts. If one set uses 3 points and the other uses 2, they cost 3 points together.">
            <Text tabIndex={0} variant="footnote" className="cursor-help underline decoration-dotted underline-offset-4">{plan.point_cost} of {report.point_limit} points used</Text>
          </HelpTooltip>
        </HStack>
      </VStack>
      {layout && <Dialog>
        <DialogTrigger asChild><Button size="sm" variant="outline"><Network />Preview on tree</Button></DialogTrigger>
        <DialogContent className="sm:max-w-[90vw]">
          <DialogHeader>
            <DialogTitle>Passive paths for plan {rank}</DialogTitle>
            <DialogDescription>Green marks additions and red marks refunds. Drag to pan and scroll to zoom.</DialogDescription>
          </DialogHeader>
          <VStack gap="none" className="h-[70vh] overflow-hidden rounded-lg border">
            <PassiveTreeView layout={layout} allocation={allocation} focusIds={new Set(changes.map(n => n.id))}
              overlay={{ ...allocation, nodes: [...allocation.nodes.filter(n => !plan.refunded.some(r => r.id === n.id)),
                ...plan.nodes.map(node => ({ id: node.id, weapon_set: node.weapon_set, chosen: null }))] }} />
          </VStack>
        </DialogContent>
      </Dialog>}
    </HStack>
    <Disclosure title={`View changes (${plan.nodes.length} added, ${plan.refunded.length} refunded)`} open={open}
      onOpenChange={setOpen} className="rounded-lg border bg-background">
      <HStack align="start" gap="md" padding="sm" wrap className="border-t">
        {columns.map(({ add, nodes }) => !!nodes.length && <VStack key={String(add)} fill gap="xs" className="min-w-[min(100%,15rem)]">
          <ChangeLabel add={add} label={`${add ? "Add" : "Refund"} (${nodes.length})`} />
          <ScrollArea className="max-h-72 [&_[data-slot=scroll-area-viewport]]:max-h-72">
            <VStack as="ul" gap="none" className="divide-y">
              {nodes.map(node => {
                const icon = tree?.get(node.id)?.icon;
                const sprite = icon && layout?.sprites[icon];
                return <NodeHover key={node.id} id={node.id}>
                  <HStack as="li" align="start" gap="sm" padding="sm" tabIndex={0} className="rounded-md hover:bg-accent focus-visible:bg-accent">
                    {sprite && layout ? <ClassPortrait size={28} version={layout.version} sprite={sprite} /> : <Network className="size-6 shrink-0 text-muted-foreground" />}
                    <VStack fill gap="xs">
                      <Text variant="subheadline" weight="medium">{node.name}</Text>
                      {!!report.other_weapon_set && <Text variant="caption1" tone="secondary">{node.weapon_set ? `Set ${node.weapon_set}` : "Shared"}</Text>}
                      {node.stats.map((stat, index) => <Text key={index} variant="footnote" tone="secondary">{stat}</Text>)}
                    </VStack>
                  </HStack>
                </NodeHover>;
              })}
            </VStack>
          </ScrollArea>
        </VStack>)}
      </HStack>
    </Disclosure>
  </VStack>;
}

type ResultProps = {
  report: SearchResult;
  mode: keyof typeof searchDescriptions;
  goals: SearchRequest["goals"];
  labels: Map<string, string>;
  result: CalcResult;
  layout: TreeLayout | null;
  busy: boolean;
  apply: (index: number) => void;
  retry: () => void;
};

export function OptimizationResults({ report, mode, goals, labels, result, layout, busy, apply, retry }: ResultProps) {
  const panel = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState(0);
  const plan = report.plans[selected];
  const { plans, cancelled, exhaustive, tested } = report;
  useEffect(() => {
    panel.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const plural = tested === 1 ? "" : "s";
  const subject = mode === "Passives" ? `passive tree layout${plural} checked`
    : mode === "Supports" ? `support gem combination${plural} checked`
    : `setup${plural} checked across passives and support gems`;
  const count = `${tested.toLocaleString("en-US")} ${subject}`;
  const duration = `${(report.elapsed_ms / 1000).toFixed(2)} seconds`;
  const breakdown = <HStack gap="sm" wrap justify="between">
      <HelpTooltip hint="Each check evaluates one possible setup for your goals. This includes setups that failed requirements or didn’t improve your build.">
      <Text tabIndex={0} variant="footnote" tone="secondary" className="cursor-help underline decoration-dotted underline-offset-4">{count}</Text>
    </HelpTooltip>
    <Text variant="footnote" tone="secondary" className="tabular-nums">{duration}</Text>
  </HStack>;
  const metrics = report.baseline.map((before, i) => {
    const { stat, weight } = goals[i % goals.length];
    const definition = result.stats.display.find(s => s.key === stat);
    const set = i < goals.length ? report.active_weapon_set : report.other_weapon_set;
    const label = labels.get(stat) ?? stat;
    return {
      before, weight, label: report.other_weapon_set ? `${label} (Set ${set})` : label,
      display: (value: number) => definition ? formatStat({ ...definition, value }) : value.toLocaleString("en-US", { maximumFractionDigits: 3 }),
    };
  });

  if (!plan) {
    const Icon = cancelled ? CircleStop : SearchX;
    const message = cancelled ? "The search stopped before it found a better plan. Your build is unchanged."
      : !report.candidates ? "There was nothing to try with these settings. Check your available points, support slots and locks."
      : exhaustive ? "None of the combinations allowed by your settings improved your goals. Try changing a goal or allowing more changes."
      : "None of the setups checked improved your goals. Try a longer search or focus on fewer changes.";
    return <VStack as="section" ref={panel} gap="md" padding="md" className="rounded-xl border bg-background">
      <HStack gap="md" align="start" wrap>
        <HStack padding="sm" className="rounded-lg border bg-card text-muted-foreground"><Icon className="size-5" aria-hidden /></HStack>
        <VStack fill gap="xs" role="status" className="min-w-[min(100%,13rem)]">
          <Text as="h3" variant="headline">{cancelled ? "Search stopped" : !report.candidates ? "No options to compare" : "No improvement found"}</Text>
          <Text variant="subheadline" tone="secondary">{message}</Text>
        </VStack>
        <Button size="sm" variant="outline" onClick={retry} disabled={busy}><RotateCcw />Search again</Button>
      </HStack>
      {breakdown}
    </VStack>;
  }

  return <VStack ref={panel} as="section" gap="md" className="border-t" paddingY="md">
    <VStack gap="sm">
      <HStack gap="sm" justify="between" wrap>
        <Text as="h3" variant="headline" role="status">{plans.length === 1 ? "One improvement found" : "Compare plans"}</Text>
        <Text variant="footnote" tone="secondary">{cancelled ? "Stopped early" : exhaustive ? "All eligible combinations checked" : "Some combinations remain untested"}</Text>
      </HStack>
      {breakdown}
      {plans.length > 1 && <Text variant="subheadline" tone="secondary">
        These are the top {plans.length} alternatives found for your goals. Plan 1 ranks highest{goals.length > 1 ? " using your goal weights" : ""}. Select a plan to see what you’d change.
      </Text>}
    </VStack>
    {plans.length > 1 && <HStack gap="sm" align="stretch" wrap role="group" aria-label="Ranked plans">
      {plans.map((candidate, i) => {
        const differences = i ? planDifferences(plans[0], candidate) : [];
        return <Button key={i} variant="outline" aria-pressed={i === selected} disabled={busy}
          onClick={() => setSelected(i)} className="h-auto min-w-[min(100%,11rem)] flex-1 whitespace-normal aria-pressed:border-primary aria-pressed:bg-primary/10 dark:aria-pressed:bg-primary/10">
          <VStack gap="sm" paddingY="sm" className="h-full w-full min-w-0">
            <HStack gap="xs" justify="between">
              <Text variant="subheadline" weight="semibold">Plan {i + 1}</Text>
              {i === selected && <Check aria-hidden className="size-4 text-primary" />}
            </HStack>
            {metrics.map((metric, j) => <VStack key={j} gap="none">
              <Text align="start" variant="footnote" tone="secondary">{metric.label}</Text>
              <Text align="start" variant="headline" className="tabular-nums">{metric.display(candidate.values[j])}</Text>
            </VStack>)}
            <VStack gap="xs" align="start" className="border-t" paddingY="xs">
              <Text variant="footnote" weight="medium">{!i ? "Best match" : "Compared with plan 1"}</Text>
              {!i && !!(candidate.nodes.length || candidate.refunded.length) && <Text variant="footnote" tone="secondary">{candidate.nodes.length} added, {candidate.refunded.length} refunded</Text>}
              {!i && candidate.removed.map(g => <Text key={g.index} align="start" variant="footnote" tone="secondary">Remove {g.name}</Text>)}
              {!i && candidate.gems.map(g => <Text key={g.id} align="start" variant="footnote" tone="secondary">Add {g.name}</Text>)}
              {!i && candidate.enabled.map(g => <Text key={g.index} align="start" variant="footnote" tone="secondary">Enable {g.name}</Text>)}
              {!!i && (differences.length ? differences : ["Same listed changes"]).map(line => <Text key={line} align="start" variant="footnote" tone="secondary">{line}</Text>)}
            </VStack>
          </VStack>
        </Button>;
      })}
    </HStack>}
    <VStack gap="sm" padding="md" className="rounded-xl border bg-background">
      <Text as="h4" variant="subheadline" weight="medium">{plans.length > 1 ? `Plan ${selected + 1} compared with your current build` : "Compared with your current build"}</Text>
      {metrics.map(({ before, weight, display, label }, i) => {
        const after = plan.values[i];
        const improved = weight > 0 ? after > before : after < before;
        return <HStack key={i} gap="sm" justify="between" wrap>
          <Text variant="subheadline" tone="secondary">{label}</Text>
          <HStack gap="sm" className="tabular-nums">
            <Text variant="subheadline">{display(before)}</Text><ArrowRight className="size-4 text-muted-foreground" />
            <Text variant="headline" className={after === before ? "" : improved ? "text-gain" : "text-loss"}>{display(after)}</Text>
          </HStack>
        </HStack>;
      })}
    </VStack>
    {!!(plan.nodes.length || plan.refunded.length) && <PassiveChanges key={selected} plan={plan} allocation={result.allocation}
      report={report} rank={selected + 1} layout={layout?.version === result.allocation.version ? layout : null} />}
    {!!(plan.removed.length || plan.enabled.length || plan.gems.length) && <SupportChanges plan={plan} />}
    <HStack gap="md" wrap justify="between" paddingY="sm" className="border-t">
      <Text variant="footnote" tone="secondary">{plan.gems.length > 0 && "Check your sockets and gem requirements. "}Applying a plan saves this variant immediately.</Text>
      <Button disabled={busy} onClick={() => apply(selected)}><Check />Apply plan {selected + 1}</Button>
    </HStack>
  </VStack>;
}
