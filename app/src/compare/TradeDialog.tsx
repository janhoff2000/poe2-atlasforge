import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { Checkbox } from "@/components/ui/checkbox";
import { Text } from "@/components/ui/text";
import { tradeSearch } from "@/engine";
import { useEngine } from "@/use-engine";
import { Choice } from "./Controls";

type Filters = Awaited<ReturnType<typeof tradeSearch>>["filters"];

function TradeForm({ slot }: { slot: string }) {
  const [league, setLeague] = useState("Standard");
  const [status, setStatus] = useState("1");
  const [filters, setFilters] = useState<Filters>();
  const [message, setMessage] = useState("");
  const search = useEngine(async () => ({
    ...await tradeSearch(slot, league.trim(), Number(status), filters ?? []),
    league, status, filtersUsed: filters,
  }), [slot, league, status, filters]);
  const fields = filters ?? search.value?.filters ?? [];
  const options = search.value?.statuses ?? [];
  const current = search.value;
  const url = current && current.league === league && current.status === status && current.filtersUsed === filters ? current.url : null;
  function change(index: number, patch: Partial<Filters[number]>) {
    setFilters(fields.map((f, i) => i === index ? { ...f, ...patch } : f));
    setMessage("");
  }
  return <VStack gap="md">
    <Grid columns={2} gap="sm">
      <VStack gap="xs">
        <Text variant="footnote" tone="secondary">League</Text>
        <Input aria-label="League" value={league} onChange={e => { setLeague(e.target.value); setMessage(""); }} />
      </VStack>
      <VStack gap="xs">
        <Text variant="footnote" tone="secondary">Listed</Text>
        <Choice label="Listed" busy={false} value={status} options={options} change={v => { setStatus(v); setMessage(""); }} />
      </VStack>
    </Grid>
    {fields.map((field, i) => <HStack key={field.id} gap="sm">
      {field.id !== "ilvl" && <Checkbox aria-label={field.label} checked={field.checked} disabled={!field.enabled}
        onCheckedChange={v => change(i, { checked: v === true })} />}
      <VStack fill gap="none"><Text variant="subheadline" tone={field.enabled ? "primary" : "tertiary"}>{field.label}</Text></VStack>
      {(["min", "max"] as const).map(key => field[key] !== null &&
        <Input key={key} type="number" step="any" disabled={!field.enabled} className="w-20" placeholder={key}
          aria-label={field.label + " " + key} value={field[key]} onChange={e => change(i, { [key]: e.target.value })} />)}
    </HStack>)}
    {search.error && <Text className="text-destructive">{search.error}</Text>}
    <HStack gap="sm">
      <Button disabled={!url || !league.trim()} onClick={async () => {
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
          setMessage("Copied");
        } catch (error) {
          setMessage(String(error));
        }
      }}>Copy trade URL</Button>
      {url && league.trim() && <Button asChild variant="outline"><a href={url} target="_blank" rel="noreferrer">Open trade search</a></Button>}
      <Text variant="footnote" tone="secondary">{message}</Text>
    </HStack>
  </VStack>;
}

export function TradeDialog({ slot, name }: { slot: string; name: string }) {
  return <Dialog>
    <DialogTrigger asChild><Button size="xs" variant="ghost">Buy similar</Button></DialogTrigger>
    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Buy similar</DialogTitle>
        <DialogDescription>{name} · Select filters for the PoE2 trade site.</DialogDescription>
      </DialogHeader>
      <TradeForm slot={slot} />
    </DialogContent>
  </Dialog>;
}
