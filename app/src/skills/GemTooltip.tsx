import { useEffect, useState, type CSSProperties, type ReactElement } from "react";
import { HStack, VStack, ZStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { gemIconUrl, gemTooltip, type GemRef, type GemTooltip, type TooltipLine } from "@/engine";
import { Changes, FONTIN, FONTIN_SMALL_CAPS } from "@/tree/NodeTooltip";
import { POB_ART_URL } from "@/tree/renderer";
import { type GemArt, gemArtUrl } from "./gem-art";

/** PoB draws gem tooltips 600 pixels wide at its own scale; this is that scale here. */
const SCALE = 0.8;
const GEM_COLOR = "#74cabf";
const asset = (name: string) => `url("${POB_ART_URL}Assets/${name}.png")`;

/** Shows PoB's tooltip for a gem while the pointer rests on `children`. */
export function GemHover({ gem, art, children }: { gem: GemRef; art: GemArt; children: ReactElement }) {
  const [hovered, setHovered] = useState(false);
  const [tooltip, setTooltip] = useState<GemTooltip | null>(null);
  const key = JSON.stringify(gem);

  useEffect(() => {
    if (!hovered) return;
    let current = true;
    gemTooltip(JSON.parse(key) as GemRef)
      .then((loaded) => current && setTooltip(loaded))
      .catch(() => current && setTooltip(null));
    return () => {
      current = false;
    };
  }, [hovered, key]);

  return (
    <Tooltip open={hovered && tooltip !== null} onOpenChange={setHovered} delayDuration={250}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent bare side="right" align="start" collisionPadding={8}>
        {tooltip && <GemTooltipView tooltip={tooltip} art={art} />}
      </TooltipContent>
    </Tooltip>
  );
}

/** GemTooltip.lua's lines, drawn as PoB's Tooltip draws a "GEM" tooltip: title art, icon, the skill's background art. */
function GemTooltipView({ tooltip, art }: { tooltip: GemTooltip; art: GemArt }) {
  const firstSeparator = tooltip.lines.findIndex((line) => line.kind === "separator");
  const title = firstSeparator < 0 ? [] : tooltip.lines.slice(0, firstSeparator);
  const body = firstSeparator < 0 ? tooltip.lines : tooltip.lines.slice(firstSeparator);
  const iconUrl = tooltip.icon ? gemIconUrl(tooltip.icon) : gemArtUrl(art);
  const background = tooltip.background;

  return (
    <ZStack
      align="top-start"
      className="w-[496px] overflow-hidden border shadow-lg"
      style={{ borderColor: GEM_COLOR, background: "rgba(0, 0, 0, 0.9)" }}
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
            style={{ backgroundImage: asset(tooltip.lineage ? "gemhovertitleunique" : "gemhovertitle"), backgroundSize: "100% 100%" }}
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
                <Line key={i} line={line} indent={false} />
              ))}
            </VStack>
          </HStack>
        </ZStack>
        <VStack gap="none" paddingX="sm" paddingY="sm">
          {body.map((line, i) => (
            <Line key={i} line={line} />
          ))}
          {tooltip.changes && tooltip.changes.length > 0 && (
            <>
              <Line line={{ kind: "separator", size: 10 }} />
              <Changes heading="Selecting this gem will give you:" changes={tooltip.changes} />
            </>
          )}
        </VStack>
      </VStack>
    </ZStack>
  );
}

function Line({ line, indent = true }: { line: TooltipLine; indent?: boolean }) {
  if (line.kind === "separator") {
    return (
      <VStack
        aria-hidden
        style={{ height: line.size * SCALE, backgroundImage: asset("itemsseparatorgem"), backgroundSize: "100% 100%" }}
      />
    );
  }
  const text = (
    <Text as="p" align={line.center ? "center" : "start"} className="whitespace-pre-wrap" style={lineStyle(line)}>
      {line.runs.map((run, i) => (
        <Text key={i} as="span" style={{ font: "inherit", color: run.color }}>
          {run.text}
        </Text>
      ))}
    </Text>
  );
  return indent && line.indented ? <VStack paddingX="sm">{text}</VStack> : text;
}

function lineStyle(line: Extract<TooltipLine, { kind: "text" }>): CSSProperties {
  const small = line.font.includes("SC");
  return {
    fontSize: line.size * SCALE,
    lineHeight: `${(line.size + 2) * SCALE}px`,
    fontFamily: line.font === "VAR" ? undefined : small ? FONTIN_SMALL_CAPS : FONTIN,
    fontVariantCaps: small ? "small-caps" : undefined,
    fontStyle: line.font.includes("ITALIC") ? "italic" : undefined,
    backgroundImage: line.striped ? asset("gemhovermodbg") : undefined,
    backgroundSize: "100% 100%",
  };
}
