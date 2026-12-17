import { ExternalLink, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { DataTable } from "@/components/ui/data-table";
import { Checkbox } from "@/components/ui/checkbox";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Text } from "@/components/ui/text";
import { openTradeSearch, priceCheck, tradeSearch, type TradePreset } from "@/engine";
import { LeagueInput } from "./LeagueInput";
import { useEngine } from "@/use-engine";
import { Choice } from "./Controls";

type Filters = Awaited<ReturnType<typeof tradeSearch>>["filters"];

const buyPresets: TradePreset[] = ["Exact", "Similar", "Budget"];
const pricePresets: TradePreset[] = ["Exact", "Comparable", "Similar"];

const presetHints = new Map<string, string>([
  ["Comparable", "Keeps the base and matches all selected rolls within 15%. Uncheck less important modifiers if there are too few listings."],
  ["Exact", "Keeps the base and sets both limits to each supported roll. Extra modifiers are allowed."],
  ["Similar", "Allows other bases and lowers minimums by 25%. Match two selected modifiers, or one if only one is selected. Uniques start with a name search."],
  ["Budget", "Allows other bases and lowers minimums by 40%. Match any one selected modifier. Uniques start with a name search. Change the 10 Exalted Orbs cap to suit your budget."],
]);

type TradeSource = { slot: string; other: boolean; text?: never } | { text: string; slot?: never; other?: never };

export function TradeForm({ slot, other, text }: TradeSource) {
  const presets = text ? pricePresets : buyPresets;
  const [preset, setPreset] = useState<TradePreset>(text ? "Comparable" : "Similar");
  const [league, setLeague] = useState(() => sessionStorage.getItem("tradeLeague") || "Standard");
  const [status, setStatus] = useState("1");
  const [filters, setFilters] = useState<Filters>();
  const [message, setMessage] = useState("");
  const search = useEngine(async () => ({
    ...await (text !== undefined
      ? priceCheck(text, league.trim(), Number(status), preset, filters ?? [])
      : tradeSearch(other, slot, league.trim(), Number(status), preset, filters ?? [])),
    league, status, preset, filtersUsed: filters,
  }), [text, other, slot, league, status, preset, filters]);
  const fields = filters ?? (search.value?.preset === preset ? search.value.filters : []);
  const hasModifiers = fields.some(field => field.id.startsWith("mod") && field.checked);
  const options = search.value?.statuses ?? [];
  const current = search.value;
  const url = !search.error && current && current.preset === preset && current.league === league && current.status === status && current.filtersUsed === filters ? current.url : null;
  function change(index: number, patch: Partial<Filters[number]>) {
    setFilters(fields.map((f, i) => i === index ? { ...f, ...patch } : f));
    setMessage("");
  }
  return <VStack gap="md" className="min-h-0">
    {text && current && <Text variant="headline">{current.item_name}</Text>}
    <VStack gap="xs">
      <TooltipProvider disableHoverableContent>
        <SegmentedControl stretch label="Trade preset" options={presets} optionHint={option => presetHints.get(option)} value={presets.indexOf(preset)}
          onChange={index => {
            setPreset(presets[index]);
            setFilters(undefined);
            setMessage("");
          }} />
      </TooltipProvider>
      <Text variant="footnote" tone="secondary">
        {!hasModifiers ? "No modifiers required. Select stats below to narrow the search." :
          preset === "Comparable" ? "All selected rolls within 15% by default. Uncheck less important stats to find more listings." :
          preset === "Exact" ? "Match all selected rolls within the specified ranges." :
          preset === "Similar" ? "Match at least two selected modifiers, or one if only one is selected." :
          "Match at least one selected modifier within your price limit."}
      </Text>
    </VStack>
    <Grid columns={2} gap="sm">
      <VStack gap="xs">
        <Text variant="footnote" tone="secondary">League</Text>
        <LeagueInput label="League" value={league} onChange={v => {
          setLeague(v);
          setMessage("");
          sessionStorage.setItem("tradeLeague", v.trim());
        }} />
      </VStack>
      <VStack gap="xs">
        <Text variant="footnote" tone="secondary">Listed</Text>
        <Choice label="Listed" busy={false} value={status} options={options} change={v => { setStatus(v); setMessage(""); }} />
      </VStack>
    </Grid>
    <VStack gap="none" className="min-h-0 max-h-[max(6rem,calc(85vh-19rem))]">
      <DataTable headings={[text ? "Pasted item" : other ? "Compared item" : "Equipped item", "Search min", "Search max"]} labelWidth="66%">
        {fields.map((field, i) => <tr key={field.id}>
          <td><HStack gap="sm">
            {field.id !== "ilvl" && field.id !== "price" && <Checkbox aria-label={field.label} checked={field.checked} disabled={!field.enabled}
              onCheckedChange={v => change(i, { checked: v === true })} />}
            <Text variant="subheadline" tone={field.enabled ? "primary" : "tertiary"}>{field.label}</Text>
          </HStack></td>
          {(["min", "max"] as const).map(key => <td key={key}>
            {field[key] !== null && <Input type="number" step="any" disabled={!field.enabled} placeholder={key}
              aria-label={field.label + " " + key} value={field[key]} onChange={e => change(i, { checked: true, [key]: e.target.value })} />}
          </td>)}
        </tr>)}
      </DataTable>
    </VStack>
    {search.error && <Text className="text-destructive">{search.error}</Text>}
    <HStack gap="sm" className="shrink-0">
      <Button disabled={!url || !league.trim()} onClick={async () => {
        if (!url) return;
        try {
          await openTradeSearch(url);
          setMessage("");
        } catch (error) {
          setMessage(String(error));
        }
      }}><ExternalLink /> Open trade search</Button>
      <Button variant="outline" disabled={!url || !league.trim()} onClick={async () => {
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
          setMessage("Copied");
        } catch (error) {
          setMessage(String(error));
        }
      }}>Copy trade URL</Button>
      <Text variant="footnote" tone="secondary">{message}</Text>
    </HStack>
  </VStack>;
}

export function TradeDialog({ slot, name, other = false }: { slot: string; name: string; other?: boolean }) {
  return <Dialog>
    <DialogTrigger asChild><Button size={other ? "xs" : "sm"} variant={other ? "ghost" : "outline"}>
      {!other && <Search />} Buy similar
    </Button></DialogTrigger>
    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Buy similar</DialogTitle>
        <DialogDescription>{name}</DialogDescription>
      </DialogHeader>
      <TradeForm other={other} slot={slot} />
    </DialogContent>
  </Dialog>;
}
