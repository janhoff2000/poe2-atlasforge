import { useState, type ReactElement } from "react";
import { HStack, VStack, ZStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { gemIconUrl, gemTooltip, type GemRef, type GemTooltip } from "@/engine";
import { GEM_BORDER, PobTooltipLine, pobAsset } from "@/pob-tooltip";
import { Changes } from "@/tree/NodeTooltip";
import { POB_ART_URL } from "@/tree/renderer";
import { useEngine } from "@/use-engine";
import { NoteHint, useNote } from "@/notes/Notes";
import { type GemArt, gemArtUrl } from "./gem-art";
import { lineageColor, lineageHelp } from "./LineageBadge";


/** Shows PoB's tooltip for a gem while the pointer rests on `children`; none for a gem PoB has no tooltip for. */
export function GemHover({ gem, art, children }: { gem: GemRef | null; art: GemArt; children: ReactElement }) {
  const [hovered, setHovered] = useState(false);
  const key = JSON.stringify(gem);
  const note = useNote(gem?.gem !== undefined ? { kind: "gem", group: gem.group, gem: gem.gem } : undefined);
  const { value: tooltip, error } = useEngine(hovered && gem ? () => gemTooltip(JSON.parse(key) as GemRef) : null, [hovered, key]);

  if (!gem) return children;
  return (
    <Tooltip open={hovered && (tooltip !== null || error !== null)} onOpenChange={setHovered} delayDuration={250}>
      <TooltipTrigger asChild onContextMenu={note?.onContextMenu}>{children}</TooltipTrigger>
      <TooltipContent bare={tooltip !== null} side="right" align="start" collisionPadding={8}
        className="max-h-[var(--radix-tooltip-content-available-height)] overflow-y-auto overscroll-contain">
        {tooltip ? <GemTooltipView tooltip={tooltip} art={art} note={note} /> : <Text variant="caption1" className="text-loss">{error}</Text>}
      </TooltipContent>
    </Tooltip>
  );
}

/** GemTooltip.lua's lines, drawn as PoB's Tooltip draws a "GEM" tooltip: title art, icon, the skill's background art. */
function GemTooltipView({ tooltip, art, note }: { tooltip: GemTooltip; art: GemArt; note: ReturnType<typeof useNote> }) {
  const firstSeparator = tooltip.lines.findIndex((line) => line.kind === "separator");
  const title = firstSeparator < 0 ? [] : tooltip.lines.slice(0, firstSeparator);
  const body = firstSeparator < 0 ? tooltip.lines : tooltip.lines.slice(firstSeparator);
  const iconUrl = tooltip.icon ? gemIconUrl(tooltip.icon) : gemArtUrl(art);
  const background = tooltip.background;

  return (
    <ZStack
      align="top-start"
      className="w-[496px] overflow-hidden border shadow-lg"
      style={{ borderColor: GEM_BORDER, background: "rgba(0, 0, 0, 0.9)" }}
    >
      {background && (
        <ZStack.Layer
          align="top-end"
          aria-hidden
          className="h-[213px] w-[400px]"
          style={{
            backgroundImage: `url("${gemIconUrl(background.art)}")`,
            backgroundSize: `${(background.atlas_width / background.width) * 100}% ${(background.atlas_height / background.height) * 100}%`,
            backgroundPosition: "0 0",
          }}
        />
      )}
      <VStack gap="none" className="w-full">
        <ZStack align="top-start" className="h-[47px]">
          <ZStack.Layer
            align="top-start"
            aria-hidden
            className="h-[47px] w-[300px]"
            style={{ backgroundImage: pobAsset(tooltip.lineage ? "gemhovertitleunique" : "gemhovertitle"), backgroundSize: "100% 100%" }}
          />
          <HStack gap="sm" paddingX="md" className="h-[47px]">
            {iconUrl && (
              <ZStack className="size-[38px] shrink-0">
                <img src={iconUrl} alt="" draggable={false} className="size-[37px] object-contain" />
                <img src={`${POB_ART_URL}Assets/skillpanelskilliconframe.png`} alt="" draggable={false} className="size-[38px]" />
              </ZStack>
            )}
            <VStack gap="none">
              {title.map((line, i) => (
                <PobTooltipLine key={i} line={line} separator="itemsseparatorgem" indent={false} />
              ))}
            </VStack>
          </HStack>
        </ZStack>
        <VStack gap="none" paddingX="sm" paddingY="sm">
          {tooltip.lineage && <Text variant="footnote" style={{ color: lineageColor }}>{lineageHelp}</Text>}
          {body.map((line, i) => (
            <PobTooltipLine key={i} line={line} separator="itemsseparatorgem" />
          ))}
          {tooltip.changes && tooltip.changes.length > 0 && (
            <>
              <PobTooltipLine line={{ kind: "separator", size: 10 }} separator="itemsseparatorgem" />
              <Changes heading="Selecting this gem will give you:" changes={tooltip.changes} />
            </>
          )}
        </VStack>
        <NoteHint action={note} />
      </VStack>
    </ZStack>
  );
}

