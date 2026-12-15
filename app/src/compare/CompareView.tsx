import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Copy, Plus, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Text } from "@/components/ui/text";
import { calculatorsLabel } from "@/calcs/label";
import { Textarea } from "@/components/ui/textarea";
import { buildLibraries, compare, comparisonTree, describeBuild, filterLibraries, type CalcResult, type CompareEdit, type Comparison, type TreeLayout } from "@/engine";
import { PassiveTreeView } from "@/tree/PassiveTreeView";
import { useEngine } from "@/use-engine";
import { ComparisonTable } from "./ComparisonTable";

import { Choice, Toggle, type Edit } from "./Controls";

const tabs = ["Summary", "Tree", "Skills", "Items", "Calcs", "Config"];
const tabLabels = tabs.map(view => view === "Calcs" ? calculatorsLabel : view);

function ImportComparison({ edit, busy }: { edit: Edit; busy: boolean }) {
  const saved = useEngine(buildLibraries, []);
  const [query, setQuery] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const libraries = filterLibraries(saved.value ?? [], query);
  const matches = libraries.flatMap(library => library.builds.map(build => ({ ...build, source: library.source })));
  return <ScrollArea className="min-h-0 flex-1">
    <VStack as="section" gap="lg" padding="lg">
      <VStack gap="xs">
        <Text as="h2" variant="title2">Compare builds</Text>
        <Text tone="secondary">Choose a saved build or paste a PoB code to see what changes alongside your current build.</Text>
      </VStack>
      <Grid minItemWidth="md" align="start" gap="lg">
        <VStack gap="sm">
          <Text as="h3" variant="headline">Saved builds</Text>
          <Input aria-label="Filter saved builds" placeholder="Search builds and folders" value={query} onChange={e => setQuery(e.target.value)} />
          {saved.error && <Text className="text-destructive">{saved.error}</Text>}
          {libraries.map(library => library.error && <Text key={library.source} className="text-destructive">{library.source} — {library.error}</Text>)}
          {saved.value && matches.length === 0 && <Text tone="secondary">{query ? "No matching builds." : "No saved builds found."}</Text>}
          {matches.map(b => <Button key={b.path} disabled={busy} variant="outline" className="h-auto w-full" title={b.path}
            onClick={() => edit({ action: "saved", path: b.path, name: b.name })}>
            <VStack gap="xs" paddingY="xs" fill align="start" className="min-w-0">
              <Text as="span" variant="subheadline" lines={1} className="max-w-full">{b.name}</Text>
              <Text as="span" variant="caption1" tone="secondary" lines={1}>{[describeBuild(b), b.source, b.folder].filter(Boolean).join(" · ")}</Text>
            </VStack><Plus />
          </Button>)}
        </VStack>
        <VStack gap="sm">
          <Text as="h3" variant="headline">Build code</Text>
          <Input placeholder="Name (optional)" aria-label="Comparison name" value={name} onChange={e => setName(e.target.value)} />
          <Textarea placeholder="Paste a build code, link or XML" aria-label="Comparison code" value={code}
            className="h-32 resize-none" spellCheck={false} onChange={e => setCode(e.target.value)} />
          <Button disabled={busy || !code.trim()} onClick={() => edit({ action: "import", code, name: name.trim() || "Imported build" })}>Compare build</Button>
        </VStack>
      </Grid>
    </VStack>
  </ScrollArea>;
}

function Controls({ data, view, edit, busy }: {
  data: Comparison; view: string; edit: Edit; busy: boolean;
}) {
  const visible = (id: string) => id.startsWith("cmp") || (view === "Tree" && ["primaryVersion", "compareVersion"].includes(id));
  return <Grid minItemWidth="xs" gap="sm">
    {data.controls.filter(c => visible(c.id)).map(c => {
      const change = (value: string) => edit({ action: "choose", id: c.id, value });
      return <VStack key={c.id} gap="xs" className="min-w-0">
        <Text variant="caption1" tone="secondary" lines={1}>{c.id.startsWith("primary") ? "Current · " : ""}{c.label}</Text>
        {c.options.length ? <Choice {...c} busy={busy} change={change} /> :
          <NumberStepper label={c.label} min={0} value={Number(c.value)} disabled={busy} onCommit={n => change(String(n))} />}
      </VStack>;
    })}
  </Grid>;
}

function TreeActions({ data, edit, busy }: { data: Comparison; edit: Edit; busy: boolean }) {
  const [open, setOpen] = useState(false);
  function copy(activate: boolean) {
    setOpen(false);
    edit({ action: "copyTree", activate });
  }
  return <HStack gap="sm" paddingX="md" paddingY="sm" wrap className="border-b">
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" disabled={busy}><Copy />Copy compared tree<ChevronDown /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Copy compared tree" className="w-80">
        <Text variant="subheadline" weight="medium" lines={2}>Copy from {data.names[data.active - 1]}</Text>
        <Text variant="footnote" tone="secondary">Creates a variant with your current gear, skills and configuration, and the compared tree without jewels.</Text>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => copy(false)}>Copy and keep current tree active</Button>
        <Button size="sm" disabled={busy} onClick={() => copy(true)}>Copy and switch to new tree</Button>
      </PopoverContent>
    </Popover>
    {data.undo_tree_copy && <Button size="sm" variant="ghost" disabled={busy}
      title={`Remove the unedited copy “${data.undo_tree_copy}”. If active, switch back to the previous tree.`}
      onClick={() => edit({ action: "undoTreeCopy" })}><Undo2 />Undo copy</Button>}
  </HStack>;
}

function TreeLabel({ name, version }: { name: string; version: string }) {
  return <HStack gap="sm" paddingX="md" paddingY="xs" className="bg-muted/40">
    <Text variant="footnote" lines={1} title={name}>{name}</Text>
    <Text variant="caption1" tone="secondary">v{version.replaceAll("_", ".")}</Text>
  </HStack>;
}

export function CompareView({ name: buildName, result, layout, onResult }: {
  name: string; result: CalcResult; layout: TreeLayout | null; onResult: (result: CalcResult) => void;
}) {
  const [tab, setTab] = useState(0);
  const [data, setData] = useState<Comparison>();
  const [loadedView, setLoadedView] = useState("");
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [overlay, setOverlay] = useState(true);
  const [power, setPower] = useState(false);
  const [settings, setSettings] = useState(false);
  const revision = useRef(0);
  const ownResult = useRef<CalcResult | null>(null);
  const view = tabs[tab];

  async function edit(action: CompareEdit) {
    const id = ++revision.current;
    setBusy(true);
    setError("");
    try {
      const [next, update] = await compare(view, action);
      if (update) {
        ownResult.current = update;
        onResult(update);
      }
      if (revision.current !== id) return;
      setData(next);
      setLoadedView(view);
      setPower(action.action === "power");
      if (action.action === "saved" || action.action === "import") setImporting(false);
    } catch (err) {
      if (revision.current === id) setError(String(err));
    } finally {
      if (revision.current === id) setBusy(false);
    }
  }

  useEffect(() => {
    if (ownResult.current === result) {
      ownResult.current = null;
      return;
    }
    void edit({ action: "read" });
  }, [result, view]);

  const selected = data?.names.length ? data : null;
  const compared = selected?.controls.find(c => c.id === "compareVariant");
  const name = ["Current", result.variants.find(v => v.active)?.name, buildName].filter(Boolean).join(" · ");
  const other = ["Compared", compared?.options[Number(compared.value) - 1], selected?.names[selected.active - 1]].filter(Boolean).join(" · ");
  const allocation = view === "Tree" ? selected?.allocation : null;
  const separate = allocation && layout && allocation.version !== layout.version;
  const second = useEngine(separate ? comparisonTree : null, [separate, allocation?.version], { clearOnReload: true });
  const otherLayout = separate ? second.value : layout;
  const combined = overlay && !separate;
  return <VStack fill gap="none" className="min-h-0 min-w-0">
    {error && <VStack padding="sm" gap="none"><Text role="alert" lines={3} title={error} className="text-destructive" variant="subheadline">{error}</Text></VStack>}
    {importing && <HStack gap="sm" padding="sm">
      <Button variant="ghost" size="sm" onClick={() => setImporting(false)}><ArrowLeft />Back to comparison</Button>
    </HStack>}
    {importing || !selected ? data && <ImportComparison busy={busy} edit={edit} /> : <>
      <VStack gap="sm" padding="md" className="max-h-[45%] overflow-y-auto border-b [color-scheme:dark]">
        <HStack gap="sm" wrap>
          <Text variant="subheadline" weight="medium">Compare with</Text>
          <VStack fill gap="none" className="min-w-32 max-w-80">
            <Choice label="Compare with" options={selected.names} busy={busy} value={String(selected.active)}
              change={index => edit({ action: "select", index: Number(index) })} />
          </VStack>
          {compared && compared.options.length > 1 && <VStack gap="none" fill className="min-w-32 max-w-64">
            <Choice {...compared} busy={busy} change={value => edit({ action: "choose", id: compared.id, value })} />
          </VStack>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setImporting(true)}><Plus />Import</Button>
          <Button size="icon-sm" variant="ghost" disabled={busy} title="Remove comparison" aria-label="Remove comparison" onClick={() => edit({ action: "remove" })}><Trash2 /></Button>
          <Button size="sm" variant="ghost" aria-expanded={settings} onClick={() => setSettings(!settings)}>{settings ? "Hide options" : "Options"}</Button>
        </HStack>
        <Text variant="footnote" tone="secondary">Differences are relative to {name}. Copy and equip changes that variant.</Text>
        {settings && <Controls data={selected} view={view} edit={edit} busy={busy} />}
        {settings && view === "Tree" && <Text variant="footnote" tone="secondary">Changing your tree version creates a new variant. Unavailable passives may be removed from that copy.</Text>}
      </VStack>
      <HStack gap="sm" paddingX="md" paddingY="sm" wrap>
        <SegmentedControl wrap options={tabLabels} value={tab} label="Comparison view" onChange={i => {
          if (!busy) { setTab(i); setPower(false); }
        }} />
        {busy && <Text variant="footnote" tone="secondary" role="status">Calculating…</Text>}
      </HStack>
      {loadedView !== view ? null : view === "Tree" ? <>
        <TreeActions data={selected} edit={edit} busy={busy} />
        <HStack gap="md" paddingX="md" paddingY="sm" wrap>
          {separate ? <Text variant="footnote" tone="secondary">Overlay requires matching tree versions.</Text> :
            <Toggle label="Overlay" value={overlay} change={setOverlay} />}
          {combined && <HStack role="group" aria-label="Overlay legend" gap="md" fill className="min-w-0">
            <Text variant="footnote" className="text-loss" lines={1} title={name}>Only in {name}</Text>
            <Text variant="footnote" className="text-gain" lines={1} title={other}>Only in {other}</Text>
            <Text variant="caption1" tone="secondary">v{result.allocation.version.replaceAll("_", ".")}</Text>
          </HStack>}
        </HStack>
        {second.error && separate && <Text className="text-destructive">{second.error}</Text>}
        {layout && allocation && otherLayout && otherLayout.version === allocation.version &&
          <HStack fill gap="xs" align="stretch" className="min-h-0">
            <VStack gap="none" fill className="min-w-0">
              {!combined && <TreeLabel name={name} version={result.allocation.version} />}
              <PassiveTreeView key={combined ? "overlay" : "current"} layout={layout} allocation={result.allocation} overlay={combined ? allocation : undefined} />
            </VStack>
            {!combined && <VStack gap="none" fill className="min-w-0">
              <TreeLabel name={other} version={allocation.version} />
              <PassiveTreeView other layout={otherLayout} allocation={allocation} />
            </VStack>}
          </HStack>}
      </> : <ComparisonTable key={view} view={view} data={selected} names={[name, other]} busy={busy} edit={edit} power={power} />}
    </>}
  </VStack>;
}
