import { useState } from "react";
import { ChevronRight, PanelsTopLeft, X } from "lucide-react";
import { DataTable } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { HStack, VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { HelpTooltip, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ItemHover } from "@/items/ItemTooltip";
import { labelColor } from "@/lib/label-color";
import type { CalcCell, CalcSection } from "@/engine";
import { cn } from "@/lib/utils";

export function Breakdown({ details, other }: { details: CalcCell["details"]; other?: boolean }) {
  return (
    <VStack gap="md" className="min-w-0 select-text">
      {details.map((detail, i) => (
        <VStack key={i} gap="xs" className="min-w-0">
          {detail.title && <Text variant="subheadline" weight="medium">{detail.title}</Text>}
          {detail.lines.map((line, j) => (
            <Text key={j} variant="footnote" className="whitespace-pre-wrap tabular-nums">
              {line.map(({ color, text }, k) => (
                <Text key={k} as="span" variant="footnote" weight={color === "#ffffff" ? "medium" : "regular"}
                  style={{ color }}>
                  {text}
                </Text>
              ))}
            </Text>
          ))}
          {detail.radius !== null && (
            <svg viewBox="-150 -75 300 150" role="img" aria-label={`Radius ${detail.radius}`} className="h-40 w-full rounded-md bg-background">
              <g transform="scale(1 .55)">
                {[20,40,60,80,100,120].map(r => <circle key={r} r={r} className="fill-none stroke-border" />)}
                <circle r={detail.radius} className="fill-primary/25 stroke-primary" />
                <circle r={2} className="fill-foreground" />
              </g>
            </svg>
          )}
          {!!detail.rows.length && (
            <DataTable>
              <tr>{detail.columns.map((column, j) => <th key={j} scope="col">{column}</th>)}</tr>
              {detail.rows.map((row, j) => (
                <tr key={j}>{row.map((source, k) => {
                  const content = <Text as="span" variant="caption1" style={{ color: labelColor(source.color) }}>{source.text}</Text>;
                  return (
                    <td key={k}>
                      {source.item && !other ? <ItemHover item={{ id: source.item }}>{content}</ItemHover>
                        : <HelpTooltip hint={source.hint ?? undefined}>{content}</HelpTooltip>}
                    </td>
                  );
                })}</tr>
              ))}
            </DataTable>
          )}
          {detail.footer && <Text variant="footnote" tone="secondary" className="whitespace-pre-wrap">{detail.footer}</Text>}
        </VStack>
      ))}
    </VStack>
  );
}

export function Value({ cell, label, other }: { cell: CalcCell; label: string; other?: boolean }) {
  if (!cell.details.length) return cell.value;
  return (
    <Dialog>
      <Tooltip delayDuration={300}>
        <TooltipTrigger asChild onFocus={(event) => {
          if (!event.target.matches(":focus-visible")) event.preventDefault();
        }}>
          <DialogTrigger aria-label={`${label} ${cell.value}, show breakdown`}
            className="cursor-pointer rounded-sm decoration-muted-foreground/60 underline decoration-dotted underline-offset-4 outline-none hover:text-primary-foreground hover:decoration-primary focus-visible:ring-2 focus-visible:ring-ring">
            {cell.value || "Details"}
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent bare collisionPadding={12} className="pointer-events-none max-h-[45vh] max-w-[min(42rem,80vw)] overflow-hidden rounded-lg border bg-popover shadow-xl">
          <VStack gap="none" padding="md">
            <Breakdown details={cell.details} other={other} />
          </VStack>
        </TooltipContent>
      </Tooltip>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{cell.value}</DialogDescription>
        </DialogHeader>
        <Breakdown details={cell.details} other={other} />
      </DialogContent>
    </Dialog>
  );
}

const names: Record<string, string> = {
  SkillSelect: "Active effects", SkillTypeStats: "Skill costs and mechanics",
  Crit: "Critical hits", Resist: "Resistances", Speed: "Attack and cast rate",
};

export function titleFor(section: CalcSection) {
  return names[section.id] ?? section.parts[0].title;
}

type Part = CalcSection["parts"][number];

export function statLabel(label: string) {
  return label.replace(/^MH /, "Main hand · ").replace(/^OH /, "Off hand · ")
    .replace("Eff. DPS Mod", "Effective DPS multiplier")
    .replace("Enemy Ail. Thresh.", "Enemy ailment threshold")
    .replace("Inc. Att. Speed", "Increased attack speed")
    .replace("Att. per second", "Attacks per second")
    .replace("Dmg. Reduct.", "damage reduction");
}

function Rows({ part, query, effects }: { part: Part; query: string; effects: boolean }) {
  const headers = part.rows.find(row => !row.label)?.cells;
  return (
    <DataTable numeric wrapValues={effects}>
      {part.rows.map(({ label, color, cells }, i) => (
        <tr key={i}>
          <th scope="row">
            <Text as="span" variant="footnote" style={{ color: labelColor(color) }} className={cn(query && statLabel(label).toLowerCase().includes(query) && "text-foreground")}>{statLabel(label)}</Text>
          </th>
          {cells.map((cell, j) => {
            const heading = headers?.[j]?.value.replace(/:$/, "");
            return label ? (
              <td key={j} style={{ color: labelColor(cell.color) }}>
                {effects && !cell.value && !cell.details.length ? "None" :
                  <Value cell={cell} label={[part.title, statLabel(label), heading].filter(Boolean).join(" · ")} />}
              </td>
            ) : <th key={j} scope="col" style={{ color: labelColor(cell.color) }}>{heading}</th>;
          })}
        </tr>
      ))}
    </DataTable>
  );
}

export function CalculationTable({ section, query, floating, toggle }: {
  section: CalcSection; query: string; floating: boolean; toggle: () => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const title = titleFor(section);
  const primary = section.parts[0];
  const open = (part: Part) => !!query || (expanded[part.title] ?? !part.collapsed);
  return (
    <VStack gap="none" className="min-w-0 overflow-hidden rounded-lg border bg-background/25">
      {section.parts.map((part, i) => {
        if (i && !open(primary)) return null;
        const label = i ? part.title : title;
        return (
          <VStack gap="none" key={part.title}>
            <HStack gap="xs" paddingX="sm" className={cn("bg-muted/40", i && "border-t")}>
              <button className="min-h-9 min-w-0 flex-1 cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-expanded={open(part)} disabled={!!query}
                onClick={() => setExpanded({ ...expanded, [part.title]: !open(part) })}>
                <HStack gap="sm" justify="between">
                  <HStack gap="xs">
                    <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground", open(part) && "rotate-90")} />
                    <Text as="span" align="start" variant="subheadline" weight="medium">{label}</Text>
                  </HStack>
                  <Text as="span" variant="footnote" tone="secondary" align="end" className="tabular-nums wrap-anywhere">{part.summary}</Text>
                </HStack>
              </button>
              {!i && section.id !== "SkillSelect" && (
                <IconButton label={floating ? `Dock ${title}` : `Float ${title} across tabs`} onClick={toggle} disabled={false}>
                  {floating ? <X /> : <PanelsTopLeft />}
                </IconButton>
              )}
            </HStack>
            {open(part) && <Rows part={part} query={query} effects={section.id === "SkillSelect"} />}
          </VStack>
        );
      })}
    </VStack>
  );
}
