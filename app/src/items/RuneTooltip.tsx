import { useState, type ReactElement } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { TooltipLine } from "@/engine";
import { ItemTooltipView } from "./ItemTooltip";
import { EMPTY_RUNE, type Rune } from "./rune-catalog";

const runeTypes = new Map([["SoulCore", "Soul Core"], ["AbyssalEye", "Abyssal Eye"], ["CongealedMist", "Congealed Mist"]]);

function line(text: string, color = "#C8C8C8", size = 16): TooltipLine {
  return {
    kind: "text", size, font: "FONTIN SC", center: true, striped: false, indented: false,
    runs: [{ text, color }],
  };
}

function runeLines(name: string, rune?: Rune) {
  const lines: TooltipLine[] = [line(name, "#FFFFFF", 20), { kind: "separator", size: 10 }];
  if (rune) {
    lines.push(line(runeTypes.get(rune.category) ?? rune.category));
    if (rune.limit != null) lines.push(line(`Limited to: ${rune.limit}`));
    if (rune.level > 1) lines.push(line(`Requires: Level ${rune.level}`));
    lines.push({ kind: "separator", size: 10 });
    for (const effect of rune.lines) lines.push(line(effect, "#8888FF"));
  }
  return lines;
}

export function RuneTooltip({ name, rune, children }: { name: string; rune?: Rune; children: ReactElement }) {
  const [open, setOpen] = useState(false);
  if (name === EMPTY_RUNE) return children;
  return (
    <Tooltip open={open} onOpenChange={setOpen} delayDuration={200}>
      <TooltipTrigger asChild onFocus={event => {
        if (!event.target.matches(":focus-visible")) event.preventDefault();
      }}>
        {children}
      </TooltipTrigger>
      {open && <TooltipContent bare side="left" collisionPadding={8} className="w-72 max-h-[var(--radix-tooltip-content-available-height)] overflow-y-auto">
        <ItemTooltipView tooltip={{
          rarity: "NORMAL", color: "#C8C8C8", runic: false, comparisons: [], lines: runeLines(name, rune),
        }} />
      </TooltipContent>}
    </Tooltip>
  );
}
