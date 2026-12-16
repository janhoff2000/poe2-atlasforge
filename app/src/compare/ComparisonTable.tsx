import { useState, type ReactNode } from "react";
import { Value, statLabel, titleFor } from "@/calcs/CalculationTable";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { HStack, VStack } from "@/components/ui/layout";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Text } from "@/components/ui/text";
import type { CalcCell, CalcControl, Calculations, Comparison, ConfigField, CompareRow } from "@/engine";
import { labelColor } from "@/lib/label-color";
import { Choice, Toggle, type Edit } from "./Controls";
import { TradeDialog } from "./TradeDialog";

type Editor = { edit: Edit; busy: boolean };
type Props = Editor & { data: Comparison; names: string[]; view: string; power: boolean };
const categories = { treeNodes: "Tree", items: "Items", skillGems: "Skills", supportGems: "Supports", config: "Config" };

function PowerReport({ data, edit, busy, power }: Pick<Props, "data" | "edit" | "busy" | "power">) {
  const [metric, setMetric] = useState("1");
  function invalidate() {
    if (power) edit({ action: "read" });
  }
  const [include, setInclude] = useState(Object.keys(categories));
  return <HStack wrap gap="sm" paddingX="md" paddingY="sm">
    <Text variant="subheadline" weight="medium">Power report</Text>
    <VStack gap="none" className="w-48">
      <Choice label="Metric" value={metric} options={data.metrics} busy={busy} change={value => { invalidate(); setMetric(value); }} />
    </VStack>
    {Object.entries(categories).map(([id, label]) => <Toggle key={id} label={label} value={include.includes(id)}
      change={v => { invalidate(); setInclude(v ? [...include, id] : include.filter(k => k !== id)); }} />)}
    <Button size="sm" disabled={busy || metric === "1" || !include.length}
      onClick={() => edit({ action: "power", metric: Number(metric), categories: include })}>Run report</Button>
  </HStack>;
}

function paired<T>(left: T[], right: T[], key: (item: T) => string) {
  const pairs = new Map<string, { first: T; sides: [T | null, T | null] }>();
  [left, right].forEach((items, side) => {
    const seen = new Map<string, number>();
    for (const item of items) {
      const base = key(item);
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      const id = base + "/" + n;
      if (!pairs.has(id)) pairs.set(id, { first: item, sides: [null, null] });
      const pair = pairs.get(id);
      if (pair) pair.sides[side] = item;
    }
  });
  return [...pairs.values()];
}

function Field({ field, other, busy, edit }: Editor & { field: ConfigField | CalcControl; other: boolean }) {
  const { id, label, value, options } = field;
  const config = "kind" in field;
  const change = (next: string) => {
    if (value !== next) edit({ action: config ? "config" : "calc", id, value: next, other });
  };
  if (options.length) return <Choice {...field} busy={busy} change={change} />;
  if (config ? field.kind === "check" : id === "showMinion") {
    return <Checkbox aria-label={label} checked={value === "true"} disabled={busy} onCheckedChange={v => change(String(v))} />;
  }
  if (!config && field.library.length) return <SelectMinion field={field} disabled={busy} change={change} />;
  return <NumberStepper label={label} disabled={busy} value={value === "" ? null : Number(value)}
    placeholder={config && field.placeholder ? Number(field.placeholder) : undefined}
    decimal={config && field.kind === "float"} min={!config || ["count", "float"].includes(field.kind) ? 0 : undefined}
    maxLength={config ? 7 : 9} onClear={() => change("")} onCommit={n => change(String(n))} />;
}

function SelectMinion({ field, disabled, change }: { field: CalcControl; disabled: boolean; change: (id: string) => void }) {
  return <Choice label={field.label} busy={disabled} value="1"
    options={["Manage library", ...field.library.map(m => (m.selected ? "Remove " : "Add ") + m.name)]}
    change={v => { if (v !== "1") change(field.library[Number(v) - 2].id); }} />;
}

function calcRows(calc: Calculations) {
  return calc.sections.flatMap(section => section.parts.flatMap(part => {
    const title = titleFor(section);
    const group = part.title && part.title !== title ? title + " · " + part.title : title;
    const rows = part.rows.map(row => ({ group, label: statLabel(row.label), cells: row.cells, summary: "" }));
    if (part.summary) rows.unshift({ group, label: "Overview", cells: [], summary: part.summary });
    return rows;
  }));
}

function Values({ cells, other, label }: { cells: CalcCell[]; other: boolean; label: string }) {
  return <HStack wrap gap="sm">{cells.map((cell, index) =>
    <Text as="span" variant="subheadline" key={index} style={{ color: labelColor(cell.color) }}>
      <Value cell={cell} label={label} other={other} />
    </Text>)}</HStack>;
}

function visibleSkills(rows: CompareRow[], matches: (...parts: string[]) => boolean, changes: boolean) {
  const groups: CompareRow[][] = [];
  for (const row of rows) {
    if (row.heading || !groups.length) groups.push([]);
    groups[groups.length - 1].push(row);
  }
  return groups.flatMap(([heading, ...gems]) => {
    const whole = matches(heading.left, heading.right);
    const visible = gems.filter(gem => (whole || matches(gem.left, gem.right)) && (!changes || gem.left !== gem.right));
    return visible.length || (whole && (!changes || heading.left !== heading.right)) ? [heading, ...visible] : [];
  });
}

function Item({ text, color, expanded }: { text: string; color: string | null; expanded: boolean }) {
  const [name, ...lines] = text.split("\n");
  return <VStack gap="xs">
    <Text variant="subheadline" style={{ color: labelColor(color) }} title={text}>{name || "—"}</Text>
    {expanded && lines.map((line, i) => <Text key={i} variant="footnote" tone="secondary">{line}</Text>)}
  </VStack>;
}

function ItemRow({ row, expanded, edit, busy }: Editor & { row: CompareRow; expanded: boolean }) {
  const slot = row.slot;
  return <tr>
    <td><VStack gap="xs"><Text variant="subheadline">{row.label}</Text><Text variant="caption1" tone="secondary">{row.difference}</Text></VStack></td>
    <td className="align-top"><Item text={row.left} color={row.left_color} expanded={expanded} /></td>
    <td className="align-top"><VStack gap="xs">
      <Item text={row.right} color={row.right_color} expanded={expanded} />
      {slot && <HStack gap="xs" wrap>
        <Button size="xs" variant="outline" disabled={busy} onClick={() => edit({ action: "copyItem", slot, equip: false })}>Copy</Button>
        <Button size="xs" variant="outline" disabled={busy} onClick={() => edit({ action: "copyItem", slot, equip: true })}>Copy and equip</Button>
        <TradeDialog other slot={slot} name={row.right.split("\n")[0]} />
      </HStack>}
    </VStack></td>
  </tr>;
}

export function ComparisonTable({ view, names, data, busy, edit, power }: Props) {
  const [search, setSearch] = useState("");
  const [changes, setChanges] = useState(view === "Calcs");
  const [all, setAll] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [report, setReport] = useState(false);
  const matches = (...parts: string[]) => parts.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const summary = view === "Summary";
  const skills = view === "Skills";
  const items = view === "Items";
  const config = view === "Config";
  const headers = power ? ["Source", "Change", "Impact", "Per point"] : summary ? ["Stat", ...names, "Difference"] :
    skills ? names : [items ? "Slot" : config ? "Setting" : "Calculation", ...names];
  const rows: ReactNode[] = [];
  const starts: number[] = [];
  let previous = "";
  function group(title: string) {
    if (title && title !== previous) starts.push(rows.length);
    if (title && title !== previous) rows.push(<tr key={"section" + rows.length} className="bg-accent/40">
      <td colSpan={3}><Text variant="subheadline" weight="semibold">{title}</Text></td>
    </tr>);
    previous = title;
  }
  function controls(left: (ConfigField | CalcControl)[], right: (ConfigField | CalcControl)[]) {
    for (const { first, sides } of paired(left, right, f => f.id)) {
      if ("section" in first) {
        const title = [first.section, first.group].filter(Boolean).join(" · ");
        if (!all && !sides.some(f => f && "for_build" in f && f.for_build)) continue;
        if (!matches(first.label, title) || (changes && sides[0]?.value === sides[1]?.value)) continue;
        group(title);
      }
      rows.push(<tr key={"control" + rows.length}>
        <td title={"help" in first ? first.help : undefined}>{first.label}</td>
        {sides.map((field, i) => <td key={i}>{field && <Field field={field} other={i === 1} busy={busy} edit={edit} />}</td>)}
      </tr>);
    }
  }
  if (config && data.configs.length) controls(data.configs[0].fields, data.configs[1].fields);
  if (view === "Calcs" && data.calcs.length) {
    const [left, right] = data.calcs;
    controls(left.controls, right.controls);
    for (const { first, sides } of paired(calcRows(left), calcRows(right), r => r.group + "/" + r.label)) {
      const values = sides.map(r => r?.summary || (r?.cells.some(c => c.value || c.details.length) ? r.cells.map(c => c.value || "—").join(" · ") : ""));
      if (!values.some(Boolean)) continue;
      if (!matches(first.label, first.group) || (changes && values[0] === values[1])) continue;
      group(first.group);
      rows.push(<tr key={rows.length}><td>{first.label}</td>
        {sides.map((r, i) => <td key={i}>{r && values[i] ? r.summary || <Values cells={r.cells} label={r.label} other={i === 1} /> : "—"}</td>)}
      </tr>);
    }
  }
  const visible = skills ? visibleSkills(data.rows, matches, changes) : data.rows;
  if (summary || skills || items) visible.forEach((row, i) => {
    if (!skills && !matches(row.label, row.left, row.right)) return;
    if (changes && !skills && !power && (items ? ["Empty", "Match"].includes(row.difference ?? "") : row.left === row.right && !row.difference)) return;
    if (items || row.heading) starts.push(rows.length);
    if (items) rows.push(<ItemRow key={i} row={row} expanded={expanded} edit={edit} busy={busy} />);
    else if (skills) rows.push(<tr key={i} className={row.heading ? "bg-accent/40" : undefined}>
      <td style={{ color: labelColor(row.left_color) }}>{row.left || "—"}</td>
      <td style={{ color: labelColor(row.right_color) }}>{row.right || "—"}</td>
    </tr>);
    else rows.push(<tr key={i} className={row.heading ? "border-t-2" : undefined}>
      <td style={{ color: labelColor(row.color) }}>{row.label}</td>
      <td>{row.left}</td><td className={power ? (row.right.startsWith("-") ? "text-loss" : "text-gain") : undefined}>{row.right}</td>
      <td className={row.gain === null ? "text-muted-foreground" : row.gain ? "text-gain" : "text-loss"}>{row.difference || "—"}</td>
    </tr>);
  });
  const middle = rows.length / 2;
  const splitAt = power || middle < 5 ? undefined : starts
    .filter(index => index >= middle / 2 && index <= middle * 1.5)
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  return <>
    <HStack gap="md" paddingX="md" paddingY="sm" wrap>
      <Input value={search} onChange={e => setSearch(e.target.value)} className="h-8 w-44" aria-label="Filter comparison" placeholder={"Search " + view.toLowerCase()} />
      {!power && <Toggle label="Differences only" value={changes} change={setChanges} />}
      {summary && <Button variant="outline" size="sm" onClick={() => {
        if (power) edit({ action: "read" });
        setReport(!report);
      }}>{report ? "Close report" : "Power report"}</Button>}
      {items && <Toggle label="Expanded" value={expanded} change={setExpanded} />}
      {config && <>
        <Toggle label="Show all configurations" value={all} change={setAll} />
        <Button size="sm" variant="outline" disabled={busy} onClick={() => edit({ action: "copyConfig" })}>Copy to current build</Button>
      </>}
    </HStack>
    {report && <PowerReport data={data} busy={busy} edit={edit} power={power} />}
    <DataTable key={String(power)} headings={headers} numeric={summary && !power} wrapValues splitAt={splitAt}
      labelWidth={items ? "19%" : undefined}>
      {rows.length ? rows : <tr><td colSpan={headers.length}>{busy ? "Loading…" : "No matching rows."}</td></tr>}
    </DataTable>
  </>;
}
