import { ClipboardPaste, Copy, ExternalLink, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { HStack, VStack } from "@/components/ui/layout";
import { CenteredPage } from "@/CenteredPage";
import { LeagueInput } from "@/compare/LeagueInput";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Text } from "@/components/ui/text";
import { openTradeSearch, regexAffixes } from "@/engine";
import { useEngine } from "@/use-engine";
import { vendorRegex } from "./vendor-regex";
import { catalogs, itemMods, type Mod } from "./regex-catalog";
import { blank, buildRegex, rarities, tabs, tabletTypes, tradeLink, type Search, type Tab } from "./regex-search";
import { fieldControls, ItemFilters, MapFilters, ModifierList, Price, VendorFilters, type Controls } from "./RegexFilters";

function Output({ query, children, error, sticky }: { query: string; children?: ReactNode; error?: string; sticky?: boolean }) {
  const [status, setStatus] = useState("");
  return <VStack gap="sm" padding="md" className="rounded-lg border bg-background"
    style={sticky ? { position: "sticky", top: 0, zIndex: 1 } : undefined}>
    <Text variant="subheadline" className="max-h-24 overflow-y-auto break-all select-all">
      <code>{query || error || "Select filters to build a search"}</code>
    </Text>
    <HStack gap="sm" justify="between" wrap>
      {children}
      <HStack gap="sm" wrap>
        <Text variant="caption1" className={query.length > 250 ? "text-loss" : "text-muted-foreground"}>{query.length}/250</Text>
        {status && <Text variant="footnote" role="status">{status}</Text>}
        <Button size="sm" disabled={!query || query.length > 250} onClick={async () => {
          try {
            await navigator.clipboard.writeText(query);
            setStatus("Copied");
          } catch (err) {
            setStatus("Copy manually. " + String(err));
          }
        }}><Copy /> Copy regex</Button>
      </HStack>
    </HStack>
    {query.length > 250 && <Text role="alert" variant="footnote" className="text-loss">Remove filters to fit the 250-character search limit.</Text>}
  </VStack>;
}

export function RegexOutput({ terms }: { terms: string[] }) {
  const [mode, setMode] = useState(0);
  const query = vendorRegex(terms, mode === 1);
  return <Output key={query} query={query}>
    <SegmentedControl label="Match stats" options={["Match any", "Match all"]} value={mode} onChange={setMode} />
  </Output>;
}

const descriptions: Record<Tab, string> = {
  Vendor: "Choose stats to highlight in vendor shops and your stash.",
  Waystones: "Set tier and yield targets, then exclude dangerous modifiers.",
  Tablets: "Find encounters, minimum uses and map bonuses.",
  Relics: "Combine Trial of the Sekhemas prefixes and suffixes.",
  Items: "Choose a base to browse modifiers and set minimum rolls.",
};

type Saved = { name: string; tab: Tab; search: Search };
const storage = "wraeforge.regex.v1";

function parseProfile(value: unknown): Saved {
  const valid = (row: unknown): row is Saved => {
    if (!row || typeof row !== "object" || !("name" in row) || typeof row.name !== "string"
      || !("tab" in row) || !tabs.some(tab => tab === row.tab) || !("search" in row)) return false;
    const s = row.search as Search;
    return !!s && typeof s.custom === "string" && [0,1,2].includes(s.mode)
      && !!s.fields && typeof s.fields === "object" && Object.values(s.fields).every(v => typeof v === "string")
      && Array.isArray(s.groups) && s.groups.length > 0 && s.groups.every(g => g && typeof g.all === "boolean"
        && Array.isArray(g.terms) && g.terms.every((v: unknown) => typeof v === "string"))
      && !!s.picks && typeof s.picks === "object" && Object.values(s.picks).every(p => p && typeof p.exclude === "boolean"
        && Array.isArray(p.values) && p.values.every(v => typeof v === "string"));
  };
  if (!valid(value)) throw new Error("Invalid Wraeforge search profile.");
  return value;
}

function Profiles({ tab, search, restore }: { tab: Tab; search: Search; restore: (saved: Saved) => void }) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState<Saved[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storage) ?? "[]").map(parseProfile);
    } catch (err) {
      setMessage(String(err));
      return [];
    }
  });
  const current = { name: name.trim(), tab, search };
  function save(list: Saved[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(list));
      setSaved(list);
      setMessage("");
    } catch (err) {
      setMessage(String(err));
    }
  }
  const existing = saved.find(item => item.name === current.name);
  function saveCurrent() {
    if (!current.name) return;
    save(existing ? saved.map(item => item === existing ? current : item) : [...saved, current]);
  }
  return <VStack gap="md" paddingX="md" paddingY={saved.length ? "sm" : "md"} className="rounded-lg border bg-card">
    <HStack justify="between" gap="sm" wrap>
      <HStack gap="sm">
        <Text as="h2" variant="headline">Saved searches</Text>
        <Text variant="footnote" tone="secondary">{saved.length}</Text>
      </HStack>
      <HStack gap="xs">
        <Button size="sm" variant="ghost" onClick={async () => {
          try {
            await navigator.clipboard.writeText(JSON.stringify(current));
            setMessage("Profile copied. Use Paste profile in Wraeforge to load it.");
          } catch (err) { setMessage(String(err)); }
        }}><Copy />Copy profile</Button>
        <Button size="sm" variant="ghost" onClick={async () => {
          try {
            const loaded = parseProfile(JSON.parse(await navigator.clipboard.readText()));
            restore(loaded);
            setName(loaded.name);
            setMessage("Loaded profile");
          } catch (err) { setMessage(String(err)); }
        }}><ClipboardPaste />Paste profile</Button>
      </HStack>
    </HStack>
    <HStack gap="sm">
      <Input aria-label="Profile name" placeholder="Name this search" value={name}
        onChange={event => setName(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) saveCurrent(); }} />
      <Button disabled={!current.name} onClick={saveCurrent}>
        <Star />{existing ? "Update favorite" : "Save favorite"}
      </Button>
    </HStack>
    {message && <Text variant="footnote" role="status">{message}</Text>}
    {saved.length > 0 && <VStack as="ul" gap="none" className="divide-y border-t max-h-64 overflow-y-auto">
      {saved.map(item => <HStack as="li" key={item.name} gap="xs" paddingY="xs">
        <VStack fill className="min-w-0">
          <Button variant="ghost" className="w-full" aria-label={item.tab + " · " + item.name}
            onClick={() => { restore(item); setName(item.name); setMessage(""); }}>
            <HStack gap="sm" justify="between" className="w-full min-w-0">
              <Text variant="subheadline" lines={1} title={item.name}>{item.name}</Text>
              <Badge variant="outline" className="text-muted-foreground">{item.tab}</Badge>
            </HStack>
          </Button>
        </VStack>
        <Button size="icon-sm" variant="ghost" className="text-muted-foreground hover:text-loss"
          title="Remove favorite" aria-label={"Remove " + item.name} onClick={() => save(saved.filter(row => row !== item))}>
          <Trash2 />
        </Button>
      </HStack>)}
    </VStack>}
  </VStack>;
}

function Trade({ tab, controls, mods, invalid }: { tab: Tab; controls: Controls; mods: Mod[]; invalid: boolean }) {
  const { fields, set } = fieldControls(controls);
  const [error, setError] = useState("");
  const multiple = [tabletTypes, rarities].some(names => names.filter(n => fields[n]).length > 1);
  return <VStack gap="sm">
    <HStack gap="sm" wrap>
      <LeagueInput className="max-w-64" label="Trade league" value={fields.League ?? ""} onChange={v => set("League", v)} />
      <Button variant="outline" disabled={invalid || multiple} onClick={async () => {
        try {
          await openTradeSearch(tradeLink(tab, controls.search, mods));
          setError("");
        } catch (err) { setError(String(err)); }
      }}><ExternalLink /> Search trade</Button>
    </HStack>
    <Text tone="secondary" variant="footnote">{multiple ? "Choose at most one rarity and one tablet type for trade." :
      "Trade defaults to Standard. Custom text, rounding, revives, monster rarity and effectiveness apply only in game."}</Text>
    {error && <Text role="alert" className="text-loss">{error}</Text>}
  </VStack>;
}

function preview(tab: Tab, search: Search, mods: Mod[]) {
  try {
    return { query: buildRegex(tab, search, mods) };
  } catch (err) {
    return { query: "", error: String(err) };
  }
}

function Builder({ tab, search, change }: { tab: Tab; search: Search; change: (s: Search) => void }) {
  const [auto, setAuto] = useState(false);
  const [notice, setNotice] = useState("");
  const [pricing, setPricing] = useState(false);
  const { Base, Exact } = search.fields;
  const items = useEngine(tab === "Items" && Base ? () => regexAffixes(Base, !Exact) : null, [tab, Base, Exact], { clearOnReload: true });
  const mods = useMemo(() => tab === "Items" ? items.value ? itemMods(items.value) : [] :
    tab === "Vendor" ? [] : catalogs[tab], [items.value, tab]);
  const { query, error } = preview(tab, search, mods);
  const controls: Controls = { search, update: patch => {
    const next = { ...search, ...patch };
    change(next);
    setNotice("");
    if (!auto) return;
    const updated = preview(tab, next, mods).query;
    if (updated && updated !== query && updated.length <= 250) {
      void navigator.clipboard.writeText(updated).then(() => setNotice("Copied"), err => setNotice(String(err)));
    }
  }};
  const map = tab === "Waystones" || tab === "Tablets";
  return <>
    <Output sticky key={query} query={query} error={error}>
      <HStack gap="sm">
        <Checkbox id="auto-copy-regex" checked={auto} onCheckedChange={v => setAuto(!!v)} />
        <Text as="label" htmlFor="auto-copy-regex" variant="footnote">Auto-copy changes</Text>
        {notice && <Text role="status" variant="footnote">{notice}</Text>}
      </HStack>
    </Output>
    <HStack gap="sm">
      <Input aria-label="Custom regex" placeholder="Append custom regex (optional)" value={search.custom}
        onChange={event => controls.update({ custom: event.target.value })} />
      {map && <Button variant="outline" aria-pressed={pricing} onClick={() => setPricing(!pricing)}>Price</Button>}
    </HStack>
    {map && <>
      {pricing && <Price controls={controls} />}
      <Trade controls={controls} tab={tab} mods={mods} invalid={!!error} />
      <MapFilters controls={controls} tab={tab} />
    </>}
    {tab === "Vendor" && <VendorFilters {...controls} />}
    {tab === "Items" && <>
      <ItemFilters controls={controls} similar={items.value?.similar ?? []} />
      {items.error && <Text role="alert" className="text-loss">{items.error}</Text>}
      {Base && !items.error && !items.value && <Text role="status">Loading modifiers…</Text>}
    </>}
    {mods.length > 0 && <ModifierList controls={controls} tab={tab} mods={mods} />}
  </>;
}

export function RegexView({ active }: { active: boolean }) {
  const [tab, setTab] = useState<Tab>("Vendor");
  const [profiles, setProfiles] = useState(false);
  const [drafts, setDrafts] = useState<Partial<Record<Tab, Search>>>({});
  const [version, setVersion] = useState(0);
  if (!active) return null;
  const search = drafts[tab] ?? blank();
  function restore(saved: Saved) {
    setTab(saved.tab);
    setDrafts({ ...drafts, [saved.tab]: saved.search });
    setVersion(v => v + 1);
  }
  return <CenteredPage>
    <HStack gap="sm" justify="between" wrap>
      <Text variant="title2" as="h1">Regex</Text>
      <HStack gap="xs">
        <Button size="sm" variant="outline" onClick={() => setProfiles(!profiles)} aria-expanded={profiles}><Star /> Favorites</Button>
        <Button size="sm" variant="ghost" onClick={() => restore({ name: "", tab, search: blank() })}>Reset</Button>
      </HStack>
    </HStack>
    <SegmentedControl label="Regex category" options={[...tabs]} value={tabs.indexOf(tab)} onChange={i => setTab(tabs[i])} stretch wrap />
    {profiles && <Profiles tab={tab} search={search} restore={restore} />}
    <VStack gap="xs" as="header">
      <Text as="h2" variant="headline">{tab === "Vendor" ? "Vendor regex" : tab}</Text>
      <Text variant="subheadline" tone="secondary">{descriptions[tab]}</Text>
    </VStack>
    <Builder key={tab + version} tab={tab} search={search} change={next => setDrafts({ ...drafts, [tab]: next })} />
  </CenteredPage>;
}
