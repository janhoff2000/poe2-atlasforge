import { useEffect, useRef, useState } from "react";
import { AudioLines, CircleDashed, Download, Eraser, Link2, Orbit, Pause, RefreshCw, Skull, Target, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { calculatorsLabel } from "@/calcs/label";
import { Textarea } from "@/components/ui/textarea";
import { party, inspectSupport, resolveCode, type CalcResult, type Party, type PartyEdit } from "@/engine";
import { useEngine } from "@/use-engine";

const groups = [
  { id: "Party Member Stats", label: "Party member stats", icon: Users },
  { id: "Aura", label: "Auras", icon: Orbit },
  { id: "Warcry Skills", label: "Warcry skills", icon: AudioLines },
  { id: "Link Skills", label: "Link skills", icon: Link2 },
  { id: "Curse", label: "Curses", icon: Skull },
  { id: "EnemyConditions", label: "Enemy conditions", icon: Target },
  { id: "EnemyMods", label: "Enemy modifiers", icon: CircleDashed },
];

function useSupportCode(code: string, destination: string) {
  const [preview, setPreview] = useState<{ code: string; ids: string[] | null; error?: string }>();
  useEffect(() => {
    if (!code) return;
    let current = true;
    inspectSupport(code).then(
      ids => { if (current) setPreview({ code, ids }); },
      (err: unknown) => { if (current) setPreview({ code, ids: [], error: String(err) }); },
    );
    return () => { current = false; };
  }, [code]);
  if (!code) return { valid: false, message: "" };
  if (preview?.code !== code) return { valid: false, message: "Checking build…" };
  if (preview.error) return { valid: false, message: preview.error };
  const ids = preview.ids;
  if (!ids) return { valid: true, message: "Supported link. Import to download and check party effects." };
  if (!ids.length) return { valid: false, message: "No party data. Enable Export support in PoB and export again." };
  if (destination !== "All" && !ids.includes(destination)) {
    return { valid: false, message: "This build has no support data for the selected destination." };
  }
  const available = groups.filter(g => ids.includes(g.id) && (destination === "All" || destination === g.id));
  return { valid: true, message: "Available in this build · " + available.map(g => g.label).join(", ") };
}

export function PartyView({ active, about, onResult }: {
  active: boolean; about: string; onResult: (result: CalcResult) => void;
}) {
  const { value: data, set, error } = useEngine(active ? async () => (await party({ action: "read" }))[0] : null, [active]);
  const [input, setInput] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const code = input.trim();
  const support = useSupportCode(code, data?.destination ?? "All");
  if (!active) return null;
  if (!data) return <VStack padding="lg" gap="none"><Text>{error ?? "Loading party…"}</Text></VStack>;

  const { destination, append, advanced, disabled } = data;
  const changes = data.groups.filter(g => drafts[g.id] != null && drafts[g.id] !== g.text)
    .map(g => ({ id: g.id, text: drafts[g.id] }));
  const dirty = changes.length > 0;
  const populated = data.groups.some(g => g.text);
  const canClear = data.groups.some(g => g.text && (destination === "All" || destination === g.id));

  async function edit(action: PartyEdit) {
    setBusy(true);
    setFailure("");
    try {
      if (action.action === "import") {
        action = { ...action, code: await resolveCode(action.code) };
        if (!mounted.current) return;
      }
      const [next, result] = await party(action);
      if (!mounted.current) return;
      set(next);
      if (result) onResult(result);
      if (action.action !== "options" && action.action !== "disable") setDrafts({});
    } catch (err) {
      setFailure(String(err));
    } finally {
      setBusy(false);
    }
  }

  const options = (patch: Partial<Pick<Party, "destination" | "append" | "advanced">>) =>
    edit({ action: "options", destination, append, advanced, ...patch });
  const canImport = !busy && !dirty && support.valid;
  const importCode = () => edit({ action: "import", code });
  return <ScrollArea className="min-h-0 flex-1 scheme-dark">
    <VStack align="center" gap="none" padding="lg">
      <VStack as="section" gap="lg" className="w-full max-w-[1200px]">
        <VStack gap="xs">
          <Text as="h2" variant="title2">Party</Text>
          <Text tone="secondary">{about}</Text>
        </VStack>
        <VStack gap="sm">
          <Text as="label" htmlFor="party-code" variant="headline">Support build</Text>
          <Textarea id="party-code" value={input} disabled={busy} placeholder="Paste a PoB build code, link or XML" spellCheck={false}
            className="h-16 resize-none" onChange={e => { setInput(e.target.value); setFailure(""); }}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey && canImport) {
                e.preventDefault();
                importCode();
              }
            }} />
          <HStack gap="sm" wrap justify="between">
            <HStack gap="md" wrap>
              <Select value={destination} disabled={busy} onValueChange={value => options({ destination: value })}>
                <SelectTrigger aria-label="Import and clear destination" className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All effects</SelectItem>
                  {groups.map(g => <SelectItem key={g.id} value={g.id}>{g.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <HStack as="label" gap="sm">
                <Checkbox disabled={busy} checked={append} onCheckedChange={v => options({ append: v === true })} />
                <Text as="span" variant="footnote">Append</Text>
              </HStack>
            </HStack>
            <HStack gap="sm">
              <Button variant="ghost" disabled={busy || dirty || !canClear} onClick={() => edit({ action: "clear" })}><Eraser />Clear</Button>
              <Button disabled={!canImport} onClick={importCode}><Download />Import</Button>
            </HStack>
          </HStack>
          <Text aria-live="polite" variant="footnote" tone="secondary" className={support.message && !support.valid ? "text-loss" : ""}>
            {support.message || "Enable Export support in PoB’s Import/Export tab before copying the build."}
          </Text>
          {append && <Text variant="footnote" tone="secondary">Append keeps existing effects. Curses and link skills can be replaced.</Text>}
          {destination === "Link Skills" && <Text variant="footnote" tone="secondary">PoB doesn’t export link skills. Use advanced info to enter them manually.</Text>}
        </VStack>
        <VStack gap="sm">
          <HStack justify="between" wrap gap="sm">
            <Text as="h3" variant="headline">Party effects</Text>
            <HStack gap="sm" wrap>
              <HStack as="label" gap="sm">
                <Checkbox checked={advanced} disabled={busy || dirty} onCheckedChange={v => options({ advanced: v === true })} />
                <Text as="span" variant="footnote">Advanced info</Text>
              </HStack>
              <Button size="sm" variant="ghost" disabled={busy || disabled || !populated || dirty} onClick={() => edit({ action: "disable" })}><Pause />Disable effects</Button>
              <Button size="sm" variant={disabled || dirty ? "default" : "outline"} disabled={busy || (!dirty && !populated && !disabled)}
                onClick={() => edit({ action: "rebuild", changes })}><RefreshCw />Rebuild all</Button>
            </HStack>
          </HStack>
          {failure && <Text role="alert" variant="footnote" className="text-loss">{failure}</Text>}
          {disabled && <Text variant="footnote">Effects are paused. Rebuild all to apply them again.</Text>}
          {advanced && <HStack gap="sm" justify="between">
            <Text variant="footnote" tone="secondary">Edit the raw PoB effects, then rebuild all to apply your changes.</Text>
            {dirty && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDrafts({})}>Discard edits</Button>}
          </HStack>}
          <Grid {...(advanced ? { minItemWidth: "lg" as const } : { columns: 1 as const })}
            gap={advanced ? "sm" : "none"} className={advanced ? "" : "divide-y rounded-lg border"}>
            {groups.map(({ id, label, icon: Icon }) => {
              const group = data.groups.find(g => g.id === id);
              if (!group) return null;
              return <VStack key={id} gap="sm" paddingX={advanced ? "none" : "md"} paddingY="sm" className={destination === id && !advanced ? "bg-primary/10" : ""}>
                <HStack gap="md" justify="between" wrap>
                  <HStack gap="sm">
                    <Icon className={group.text && !disabled ? "size-4 text-primary" : "size-4 text-muted-foreground"} />
                    <Text variant="subheadline" weight="medium">{label}</Text>
                  </HStack>
                  {!advanced && <Text variant="footnote" tone={group.text && !disabled ? "primary" : "secondary"}
                    align="end" className="whitespace-pre-line break-all">{group.summary || (group.text ? "No named effects" : "None")}</Text>}
                </HStack>
                {advanced && <Textarea aria-label={label} spellCheck={false} disabled={busy} className="h-24"
                  value={drafts[id] ?? group.text} onChange={e => setDrafts({ ...drafts, [id]: e.target.value })} />}
              </VStack>;
            })}
          </Grid>
          <Text variant="footnote" tone="secondary">The strongest aura applies. Your curses take priority over party curses. See {calculatorsLabel} for the breakdown.</Text>
        </VStack>
      </VStack>
    </VStack>
  </ScrollArea>;
}
