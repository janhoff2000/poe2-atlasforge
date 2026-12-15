import { useRef, useState } from "react";
import { Copy, FolderOpen, Link2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { LabeledCheckbox } from "@/skills/LabeledCheckbox";
import { useEngine } from "@/use-engine";
import {
  exportOptions, exportCode, shareCode, plannerPath, previewPlanner, exportPlanner, openPlannerFolder,
  type CalcResult, type ExportOptions, type PlannerExport,
} from "@/engine";


export type Draft = {
  name: string; author: string; description: string; link: string;
  custom?: string | null; showPath?: boolean;
  uniques: boolean; generated?: boolean; wholeGuide?: boolean;
};

export function ExportView({ result, draft, setDraft }: { result: CalcResult; draft: Draft | null; setDraft: (draft: Draft) => void }) {
  const current: Draft = draft ?? {
    name: result.build_name, author: "", description: "", link: "", uniques: true,
  };
  const { value, error } = useEngine(exportOptions, [result], { clearOnReload: true });
  return (
    <ScrollArea className="min-h-0 flex-1">
      <VStack align="center" padding="lg">
        <VStack gap="lg" className="w-full max-w-3xl">
          {error && <Text role="alert" className="text-destructive">{error}</Text>}
          {value && <>
            <Sharing options={value} />
            <Planner options={value} variants={result.variants} draft={current} update={patch => setDraft({ ...current, ...patch })} />
          </>}
        </VStack>
      </VStack>
    </ScrollArea>
  );
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const revision = useRef(0);
  function clear() {
    revision.current++;
    setError("");
    setMessage("");
  }
  async function run(action: () => Promise<string>) {
    clear();
    const request = revision.current;
    setBusy(true);
    try {
      const message = await action();
      if (request === revision.current) setMessage(message);
    } catch (e) {
      if (request === revision.current) setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const feedback = error ? <Text role="alert" className="text-destructive break-all">{error}</Text> :
    message && <Text role="status" tone="secondary" className="break-all">{message}</Text>;
  return { busy, run, clear, feedback };
}

function Sharing({ options }: { options: ExportOptions }) {
  const [support, setSupport] = useState(options.support);
  const [site, setSite] = useState(options.sites[0]);
  const [code, setCode] = useState("");
  const [link, setLink] = useState("");
  const { busy, run, clear, feedback } = useAction();

  return (
    <VStack as="section" gap="md">
      <VStack gap="xs">
        <Text variant="title2" as="h2">Build sharing</Text>
        <Text tone="secondary">Generate a code locally for Path of Building or Atlasforge.</Text>
      </VStack>
      <HStack gap="md" wrap>
        <Button disabled={busy} onClick={() => run(async () => {
          setCode(await exportCode(support));
          setLink("");
          return "";
        })}>{code ? "Regenerate code" : "Generate code"}</Button>
        <LabeledCheckbox label="Export support" checked={support} disabled={busy}
          hint="Include auras, curses and enemy modifiers for party play."
          onChange={checked => {
            setSupport(checked);
            setCode("");
            setLink("");
            clear();
          }} />
      </HStack>
      {code && <>
        <HStack gap="sm">
          <Input readOnly aria-label={link ? "Share link" : "Build code"} value={link || code}
            onFocus={event => event.currentTarget.select()} />
          <Button variant="outline" disabled={busy} onClick={() => run(async () => {
            await navigator.clipboard.writeText(link || code);
            return link ? "Link copied." : "Code copied.";
          })}><Copy />{link ? "Copy link" : "Copy code"}</Button>
        </HStack>
        <HStack gap="sm" wrap>
          <Select value={site} disabled={busy} onValueChange={value => {
            setSite(value);
            setLink("");
            clear();
          }}>
            <SelectTrigger aria-label="Sharing site"><SelectValue /></SelectTrigger>
            <SelectContent>
              {options.sites.map(label => <SelectItem key={label} value={label}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" disabled={busy || !!link} onClick={() => run(async () => {
            setLink(await shareCode(site, code));
            return "Share link ready.";
          })}><Link2 />Create link</Button>
          <Text variant="footnote" tone="secondary">Uploads the build, including notes, to {site}.</Text>
        </HStack>
      </>}
      {feedback}
    </VStack>
  );
}

function validGuideLink(link: string) {
  if (!link) return true;
  if (!/^https?:\/\//i.test(link) || /\s/.test(link)) return false;
  if (!URL.canParse(link)) return false;
  const url = new URL(link);
  return !!url.hostname && !url.username && !url.password;
}

function Planner({ options, variants, draft, update: patchDraft }: {
  variants: CalcResult["variants"];
  options: ExportOptions; draft: Draft; update: (patch: Partial<Draft>) => void;
}) {
  const { name, author, description, link, uniques } = draft;
  const selected = variants.find(v => v.active) ?? variants[0];
  const combined = variants.filter(v => v.combined);
  const separate = variants.filter(v => !v.combined);
  const singleBuild = variants.length === 1 && !selected.combined;
  const guide = singleBuild || (draft.wholeGuide ?? true);
  const generated = draft.generated ?? options.generated;
  const { custom = null, showPath = false } = draft;
  const [pending, setPending] = useState<{ plan: PlannerExport; conflicts: string[] } | null>(null);
  const { busy, run, clear, feedback } = useAction();
  function update(patch: Partial<Draft>) {
    if (busy) return;
    clear();
    patchDraft(patch);
  }
  const title = name.trim() || "Unnamed Build";
  const tree = guide ? (combined[0] ?? variants[0]).tree : selected.tree;
  const automatic = custom === null;
  const location = useEngine(automatic ? async () => ({
    title, tree, path: await plannerPath(title, tree),
  }) : null, [title, tree, automatic], { clearOnReload: true });
  const current = location.value;
  const path = custom ?? (current?.title === title && current.tree === tree ? current.path : "");
  const shortPath = path.split(/[\\/]/).slice(custom === null ? -3 : -1).join("\\");
  const invalidLink = !validGuideLink(link.trim());
  const plan: PlannerExport | null = path && !invalidLink ? {
    tree: selected.tree, skill: selected.skill, item: selected.item,
    name: title, author: author.trim() || "Author", description, link: link.trim(), uniques,
    generated, path, all: false, stages: [], guide, variant: guide ? null : selected.name,
  } : null;
  const key = JSON.stringify(plan);
  const preview = useEngine(plan ? async () => ({ key, files: await previewPlanner(plan) }) : null, [key], { clearOnReload: true });
  const files = preview.value?.key === key ? preview.value.files : null;

  function save(plan: PlannerExport, replace: string[] = []) {
    setPending(null);
    return run(async () => {
      const { conflicts, written } = await exportPlanner(plan, replace);
      if (conflicts.length) {
        setPending({ plan, conflicts });
        return "";
      }
      return written.length === 1 ? "Saved " + written[0].split(/[\\/]/).pop() : `Saved ${written.length} files.`;
    });
  }

  return (
    <VStack as="section" gap="md" paddingY="lg" className="border-t">
      <VStack gap="xs">
        <Text variant="title2" as="h2">Export to in-game build planner</Text>
        <Text tone="secondary">Save recommendations for PoE2. These export settings last until you open another build.</Text>
      </VStack>
      <Grid columns={2} gap="sm">
        <VStack gap="xs">
          <Text as="label" htmlFor="plan-name" variant="subheadline">Build name</Text>
          <Input id="plan-name" value={name} placeholder="Unnamed Build" onChange={e => update({ name: e.target.value })} />
        </VStack>
        <VStack gap="xs">
          <Text as="label" htmlFor="plan-author" variant="subheadline">Author</Text>
          <Input id="plan-author" value={author} placeholder="Author" onChange={e => update({ author: e.target.value })} />
        </VStack>
      </Grid>
      <VStack gap="xs">
        <Text as="label" htmlFor="plan-link" variant="subheadline">Guide URL (optional)</Text>
        <Input aria-invalid={invalidLink} id="plan-link" type="url" placeholder="https://" value={link} onChange={e => update({ link: e.target.value })} />
        {invalidLink ? <Text role="alert" variant="footnote" className="text-loss">Enter an HTTP or HTTPS guide URL without spaces or credentials.</Text>
          : <Text variant="caption1" tone="secondary">PoE2 only shows links to approved domains.</Text>}
      </VStack>
      {!singleBuild && <HStack gap="sm">
        <SegmentedControl label="What to export" options={["Whole guide", "Active variant only"]} value={guide ? 0 : 1} wrap
          onChange={index => update({ wholeGuide: index === 0 })} />
      </HStack>}
      <VStack gap="sm" padding="md" className="rounded-lg border bg-background/40">
        {singleBuild || !guide ? <>
          <Text variant="headline">Export “{selected.name}” as one .build file</Text>
          <Text variant="subheadline" tone="secondary">
            PoE2 will show the same recommendations at every character level.
            {!guide && selected.first != null && " This option ignores the variant’s level range."}
          </Text>
          {!guide && variants.length > 1 && <Text variant="footnote" tone="secondary">
            To export a different variant, select it at the top of the build.
          </Text>}
        </> : <>
          {files && <Text variant="headline">{files.length === 1 ? "One .build file" : `${files.length} .build files`}</Text>}
          {combined.length > 0 && <VStack gap="xs">
            <Text variant="subheadline" weight="medium">
              {combined.length === 1 ? "Level range" : "Leveling guide"}
            </Text>
            {combined.length > 1 && <Text variant="footnote" tone="secondary">
              These variants share one file. PoE2 switches recommendations as your character levels up.
            </Text>}
            {combined.map(v => <HStack key={v.name} gap="sm" align="baseline">
              <Text variant="subheadline" className="w-32 shrink-0 tabular-nums">Levels {v.first}–{v.last}</Text>
              <Text variant="subheadline">{v.name}</Text>
            </HStack>)}
          </VStack>}
          {separate.length > 0 && <VStack gap="xs">
            <Text variant="subheadline" weight="medium">
              {combined.length ? "Outside the leveling guide" : "One file per variant"}
            </Text>
            <Text variant="footnote" tone="secondary">
              Each variant below has its own file. Choose which file to use in PoE2. Its recommendations stay the same at every level.
            </Text>
            {separate.map(v => <HStack key={v.name} gap="sm" justify="between" wrap>
              <Text variant="subheadline">{v.name}</Text>
              <Text variant="footnote" tone="secondary">{v.separate_reason ?? "No level range set"}</Text>
            </HStack>)}
            {separate.some(v => v.first == null) && <Text variant="footnote" tone="secondary">
              To group variants into a leveling guide, edit each variant and set Guide levels, for example 1–20 and 21–40.
            </Text>}
          </VStack>}
        </>}
      </VStack>
      <LabeledCheckbox label="Recommend equipped unique items by name" checked={uniques} onChange={value => update({ uniques: value })}
        hint="Include the unique item name alongside any custom slot note." />
      <VStack gap="xs">
        <LabeledCheckbox label="Include item stats for slots without a note" checked={generated} onChange={value => update({ generated: value })}
          hint="For slots without a note, the planner shows the item’s name, base type and modifiers. Turn this off to omit those details." />
        <Text variant="footnote" tone="secondary">
          A custom note replaces the automatic item description in the PoE2 planner. Your equipped item’s tooltip stays the same.
        </Text>
      </VStack>
      <VStack gap="xs">
        <Text as="label" htmlFor="plan-description" variant="subheadline">Description</Text>
        <Textarea id="plan-description" value={description} onChange={e => update({ description: e.target.value })} />
      </VStack>
      <VStack gap="sm">
        <HStack gap="sm" justify="between" wrap>
          <Text variant="subheadline">{automatic ? "PoE2 export path" : "Custom export path"}</Text>
          <LabeledCheckbox label="Show full path" checked={showPath} onChange={showPath => update({ showPath })}
            hint="Edit the full path to save elsewhere. Reset path checks for the PoE2 folder again." />
        </HStack>
        <HStack gap="sm" wrap>
          <VStack fill className="min-w-0">
            {showPath ? <Input aria-label="Save path" placeholder="Enter the full path including the .build filename" value={path} onChange={e => update({ custom: e.target.value })} /> :
              <Text tone="secondary" lines={1} title={path}>{path ? "…\\" + shortPath : automatic && !location.error ? "Looking for the PoE2 folder…" : "No path selected"}</Text>}
          </VStack>
          {custom !== null && <Button variant="ghost" onClick={() => update({ custom: null })}>Reset path</Button>}
          <Button variant="outline" disabled={busy || !path} onClick={() => run(async () => {
            await openPlannerFolder(path);
            return "";
          })}><FolderOpen />Open folder</Button>
        </HStack>
        {automatic && location.error && <Text role="alert" className="text-destructive">
          {location.error} {showPath ? "Enter the full .build path above." : "Select “Show full path” to enter a .build path manually."}
        </Text>}
      </VStack>
      <HStack gap="sm" wrap>
        {plan && preview.error && <Text role="alert" className="text-loss">{preview.error}</Text>}
        {files && <VStack gap="xs" className="w-full">
          <Text variant="subheadline">Files to write</Text>
          {files.map(file => <Text key={file} variant="footnote" tone="secondary" className="break-all">{file}</Text>)}
        </VStack>}
        <Button disabled={busy || !files} onClick={() => plan && save(plan)}><Download />{singleBuild ? "Export build" : guide ? "Export guide" : "Export variant"}</Button>
      </HStack>
      {feedback}
      <Dialog open={!!pending} onOpenChange={open => { if (!open) setPending(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace existing files?</DialogTitle>
            <DialogDescription>Exporting will overwrite these planner files.</DialogDescription>
          </DialogHeader>
          <VStack gap="xs" className="max-h-64 overflow-auto">
            {pending?.conflicts.map(file => <Text key={file} className="break-all">{file}</Text>)}
          </VStack>
          <HStack gap="sm" justify="end">
            <Button variant="outline" onClick={() => setPending(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => pending && save(pending.plan, pending.conflicts)}>Replace</Button>
          </HStack>
        </DialogContent>
      </Dialog>
    </VStack>
  );
}
