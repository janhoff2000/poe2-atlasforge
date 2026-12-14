import { useState } from "react";
import { Copy, FolderOpen, Link2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { LabeledCheckbox } from "@/skills/LabeledCheckbox";
import { useEngine } from "@/use-engine";
import {
  exportOptions, exportCode, shareCode, plannerPath, exportPlanner, openPlannerFolder,
  type CalcResult, type ExportOptions, type PlannerExport,
} from "@/engine";

export function ExportView({ name, result }: { name: string; result: CalcResult }) {
  const { value, error } = useEngine(exportOptions, [result], { clearOnReload: true });
  return (
    <ScrollArea className="min-h-0 flex-1">
      <VStack align="center" padding="lg">
        <VStack gap="lg" className="w-full max-w-3xl">
          {error && <Text role="alert" className="text-destructive">{error}</Text>}
          {value && <>
            <Sharing options={value} />
            <Planner options={value} initialName={name} />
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
  function clear() {
    setError("");
    setMessage("");
  }
  async function run(action: () => Promise<string>) {
    clear();
    setBusy(true);
    try {
      setMessage(await action());
    } catch (e) {
      setError(String(e));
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

function Planner({ options, initialName }: { options: ExportOptions; initialName: string }) {
  const [name, setName] = useState(initialName);
  const [author, setAuthor] = useState("");
  const [description, setDescription] = useState("");
  const [generated, setGenerated] = useState(options.generated);
  const [sets, setSets] = useState({ tree: options.tree, skill: options.skill, item: options.item });
  const [showPath, setShowPath] = useState(false);
  const [custom, setCustom] = useState<string | null>(null);
  const [pending, setPending] = useState<{ plan: PlannerExport; conflicts: string[] } | null>(null);
  const { busy, run, feedback } = useAction();
  const title = name.trim() || "Unnamed Build";
  const location = useEngine(async () => ({
    title, tree: sets.tree, path: await plannerPath(title, sets.tree),
  }), [title, sets.tree]);
  const current = location.value;
  const path = custom ?? (current?.title === title && current.tree === sets.tree ? current.path : "");
  const shortPath = path.split(/[\\/]/).slice(custom === null ? -3 : -1).join("\\");
  const selectors = [
    ["tree", "Passive tree", options.trees],
    ["skill", "Skill set", options.skills],
    ["item", "Item set", options.items],
  ] as const;

  function save(plan: PlannerExport, replace: string[] = []) {
    setPending(null);
    return run(async () => {
      const { conflicts, written } = await exportPlanner(plan, replace);
      if (conflicts.length) {
        setPending({ plan, conflicts });
        return "";
      }
      return written.length === 1 ? "Saved " + written[0].split(/[\\/]/).pop() : `Saved ${written.length} loadouts.`;
    });
  }

  function submit(all: boolean) {
    return save({ ...sets, name: title, author: author.trim() || "Author", description, generated, path, all });
  }

  return (
    <VStack as="section" gap="md" paddingY="lg" className="border-t">
      <VStack gap="xs">
        <Text variant="title2" as="h2">Export to in-game build planner</Text>
        <Text tone="secondary">Each .build file contains one passive tree, one skill set and one item set.</Text>
      </VStack>
      <Grid columns={2} gap="sm">
        <VStack gap="xs">
          <Text as="label" htmlFor="plan-name" variant="subheadline">Build name</Text>
          <Input id="plan-name" value={name} placeholder="Unnamed Build" onChange={e => setName(e.target.value)} />
        </VStack>
        <VStack gap="xs">
          <Text as="label" htmlFor="plan-author" variant="subheadline">Author</Text>
          <Input id="plan-author" value={author} placeholder="Author" onChange={e => setAuthor(e.target.value)} />
        </VStack>
      </Grid>
      <Grid columns={3} gap="sm">
        {selectors.map(([key, label, list]) => (
          <VStack gap="xs" key={key} className="min-w-0">
            <Text variant="subheadline">{label}</Text>
            <Select value={String(sets[key])} onValueChange={id => setSets({ ...sets, [key]: Number(id) })}>
              <SelectTrigger aria-label={label} className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {list.map(set => <SelectItem key={set.key} value={String(set.key)}>{set.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </VStack>
        ))}
      </Grid>
      <LabeledCheckbox label="Generate text for empty item notes" checked={generated} onChange={setGenerated}
        hint="Use the item name, base and modifiers when an item has no note." />
      <VStack gap="xs">
        <Text as="label" htmlFor="plan-description" variant="subheadline">Description</Text>
        <Textarea id="plan-description" value={description} onChange={e => setDescription(e.target.value)} />
      </VStack>
      <VStack gap="sm">
        <HStack gap="sm" justify="between" wrap>
          <Text variant="subheadline">Save location</Text>
          <LabeledCheckbox label="Show full path" checked={showPath} onChange={setShowPath} />
        </HStack>
        <HStack gap="sm" wrap>
          <VStack fill className="min-w-0">
            {showPath ? <Input aria-label="Save path" value={path} onChange={e => setCustom(e.target.value)} /> :
              <Text tone="secondary" lines={1}>{"…\\" + shortPath}</Text>}
          </VStack>
          {custom !== null && <Button variant="ghost" onClick={() => setCustom(null)}>Reset path</Button>}
          <Button variant="outline" disabled={busy || !path} onClick={() => run(async () => {
            await openPlannerFolder(path);
            return "";
          })}><FolderOpen />Open folder</Button>
        </HStack>
        {location.error && <Text role="alert" className="text-destructive">{location.error}</Text>}
      </VStack>
      <HStack gap="sm" wrap>
        <Button disabled={busy || !path} onClick={() => submit(false)}><Download />Export selected sets</Button>
        <Button variant="outline" disabled={busy || !path} onClick={() => submit(true)}
          title="Save one file per loadout with its name in the filename.">Export all loadouts</Button>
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
