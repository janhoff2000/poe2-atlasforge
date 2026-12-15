import { useState } from "react";
import { Check, ChevronDown, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { HStack, VStack } from "@/components/ui/layout";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { LabeledCheckbox } from "@/skills/LabeledCheckbox";
import { editVariant, type CalcResult } from "@/engine";

type Variant = CalcResult["variants"][number];
type Edit = Parameters<typeof editVariant>[0];

export function rangeLabel(v: Variant) {
  return v.first == null ? "" : `Guide ${v.first}–${v.last}`;
}

export function Variants({ variants, disabled, onResult }: {
  variants: Variant[]; disabled: boolean; onResult: (result: CalcResult) => void;
}) {
  const active = variants.find(v => v.active);
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<Variant | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function apply(edit: Edit) {
    setBusy(true);
    setError("");
    try {
      onResult(await editVariant(edit));
      setOpen(false);
      setEditor(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  function show(value: Variant | "new") {
    setError("");
    setOpen(false);
    setEditor(value);
  }
  return <>
    <Popover open={open} onOpenChange={value => { setOpen(value); setError(""); }}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" aria-label={"Build variants, " + (active?.name ?? "Variants")}
          title={active?.name ?? "Build variants"} disabled={disabled || busy}>
          <Layers />
          <Text as="span" variant="subheadline" lines={1} className="max-w-40">
            {active ? variants.length === 1 && active.name === "Default" ? "Variants" : active.name : "Variants"}
          </Text>
          {active?.first && <Text variant="caption1" tone="secondary">{rangeLabel(active)}</Text>}
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <HStack justify="between" paddingX="xs">
          <Text variant="headline">Build variants</Text>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => show("new")}><Plus />Add variant</Button>
        </HStack>
        <VStack gap="xs" className="max-h-80 overflow-auto">
          {variants.map(v => (
            <HStack key={v.name} gap="xs" className={v.active ? "rounded-md bg-accent" : ""}>
              <VStack fill className="min-w-0">
                <Button variant="ghost" disabled={busy} aria-pressed={v.active} onClick={() => v.active ? setOpen(false) : apply({ kind: "select", name: v.name })}>
                  <HStack fill gap="sm" className="min-w-0">
                    <Check className={v.active ? "text-primary" : "invisible"} />
                    <Text as="span" variant="subheadline" lines={1} title={v.name}>{v.name}</Text>
                  </HStack>
                  <Text tone="secondary" variant="caption1">{rangeLabel(v)}</Text>
                </Button>
              </VStack>
              <Button variant="ghost" size="icon-sm" aria-label={"Edit " + v.name} disabled={busy} onClick={() => show(v)}><Pencil /></Button>
            </HStack>
          ))}
        </VStack>
        {error && <Text role="alert" className="text-loss">{error}</Text>}
      </PopoverContent>
    </Popover>
    {editor && <Dialog open onOpenChange={value => { if (!value && !busy) setEditor(null); }}>
      <DialogContent>
        <VariantForm variants={variants} variant={editor === "new" ? null : editor} busy={busy} error={error}
          apply={apply} cancel={() => setEditor(null)} />
      </DialogContent>
    </Dialog>}
  </>;
}

function VariantForm({ variants, variant, apply, cancel, busy, error }: {
  variants: Variant[]; variant: Variant | null; apply: (edit: Edit) => void; cancel: () => void; busy: boolean; error: string;
}) {
  const [name, setName] = useState(variant?.name ?? "");
  const [source, setSource] = useState(variants.find(v => v.active)?.name ?? variants[0].name);
  const [copy, setCopy] = useState({ tree: true, items: true, skills: true, config: true });
  const [remove, setRemove] = useState(false);
  const [from, setFrom] = useState(String(variant?.first ?? ""));
  const [to, setTo] = useState(String(variant?.last ?? ""));
  const first = from ? Number(from) : null;
  const last = to ? Number(to) : null;
  const others = variants.filter(v => v !== variant);
  const overlap = others.find(v => v.first && v.last && first && last && first <= v.last && last >= v.first);
  const problem = others.some(v => v.name.toLowerCase() === name.trim().toLowerCase()) ? "That name is already in use."
    : (from || to) && (!first || !last || first > last || last > 100) ? "Enter both levels in order from 1 to 100."
    : overlap ? "Overlaps " + overlap.name + " (" + rangeLabel(overlap) + ")." : "";
  return <>
    <DialogHeader>
      <DialogTitle>{remove ? "Remove " + variant?.name + "?" : variant ? "Edit variant" : "Add variant"}</DialogTitle>
      <DialogDescription>{remove ? "The guide will keep the underlying PoB sets. This variant will leave the guide and its export."
        : "Each variant links a passive tree, gear, skills and configuration in this build."}</DialogDescription>
    </DialogHeader>
    <VStack as="form" gap="md" onSubmit={e => {
      e.preventDefault();
      if (busy) return;
      if (remove && variant) return apply({ kind: "remove", name: variant.name });
      if (problem || !name.trim()) return;
      const fields = { name: name.trim(), first, last };
      apply(variant ? { kind: "update", previous: variant.name, ...fields } : { kind: "create", source, ...copy, ...fields });
    }}>
      {!remove && <>
        <VStack gap="xs">
          <Text as="label" htmlFor="variant-name" variant="subheadline">Variant name</Text>
          <Input autoFocus id="variant-name" value={name} onChange={e => setName(e.target.value)} placeholder="Early maps, Budget, Bossing…" />
        </VStack>
        {!variant && <VStack gap="sm">
          <Text variant="subheadline">Copy from</Text>
          <Select value={source} onValueChange={setSource}>
            <SelectTrigger aria-label="Copy from" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{variants.map(v => <SelectItem key={v.name} value={v.name}>{v.name}</SelectItem>)}</SelectContent>
          </Select>
          <HStack gap="md" wrap>
            {([["tree", "Passive tree"], ["items", "Gear"], ["skills", "Skills"], ["config", "Configuration"]] as const).map(([key, label]) =>
              <LabeledCheckbox key={key} label={label} checked={copy[key]} onChange={value => setCopy({ ...copy, [key]: value })} />)}
          </HStack>
          <Text variant="footnote" tone="secondary">Unchecked sections start fresh. Class and ascendancy carry over. Gear edits stay in this variant. The build memo is shared.</Text>
        </VStack>}
        <VStack gap="sm">
          <Text variant="subheadline">Guide levels (optional)</Text>
          <HStack gap="sm">
            <Input aria-label="First level" placeholder="From" inputMode="numeric" value={from}
              onChange={e => { if (/^\d{0,3}$/.test(e.target.value)) setFrom(e.target.value); }} />
            <Text tone="secondary">–</Text>
            <Input aria-label="Last level" placeholder="To" inputMode="numeric" value={to}
              onChange={e => { if (/^\d{0,3}$/.test(e.target.value)) setTo(e.target.value); }} />
          </HStack>
          <Text variant="footnote" tone="secondary">Set the levels when PoE2 should show this variant in your guide. Leave both fields blank to export it in its own file for all levels. This won’t change your character level.</Text>
        </VStack>
      </>}
      {(error || (!remove && problem)) && <Text role="alert" variant="footnote" className="text-loss">{error || problem}</Text>}
      <HStack justify="between">
        <HStack>
          {variant && !remove && others.length > 0 && <Button type="button" disabled={busy} size="sm" variant="ghost" onClick={() => setRemove(true)}><Trash2 />Remove</Button>}
        </HStack>
        <HStack gap="sm">
          <Button type="button" variant="outline" disabled={busy} onClick={cancel}>Cancel</Button>
          <Button type="submit" variant={remove ? "destructive" : "default"} disabled={busy || (!remove && (!!problem || !name.trim()))}>
            {remove ? "Remove variant" : variant ? "Save changes" : "Add variant"}
          </Button>
        </HStack>
      </HStack>
    </VStack>
  </>;
}
