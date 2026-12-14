import type { CSSProperties } from "react";
import { VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import type { TooltipLine } from "@/engine";
import { POB_ART_URL } from "@/tree/renderer";

/** PoB sizes its tooltips in its own pixels; this is their scale here. */
export const TOOLTIP_SCALE = 0.8;
/** The border PoB draws around gem tooltips. */
export const GEM_BORDER = "#74cabf";

/** The game's typefaces, when installed; Georgia is the closest that ships with Windows. */
export const FONTIN = '"Fontin", Georgia, serif';
export const FONTIN_SMALL_CAPS = '"Fontin SmallCaps", Georgia, serif';

export const pobAsset = (name: string) => `url("${POB_ART_URL}Assets/${name}.png")`;

/** A line of one of PoB's tooltips, drawn as its Tooltip draws it; separators use the `separator` art. */
export function PobTooltipLine({ line, separator, indent = true }: { line: TooltipLine; separator: string; indent?: boolean }) {
  if (line.kind === "separator") {
    return (
      <VStack
        aria-hidden
        style={{ height: line.size * TOOLTIP_SCALE, backgroundImage: pobAsset(separator), backgroundSize: "100% 100%" }}
      />
    );
  }
  if (line.kind === "blank") {
    return <VStack aria-hidden style={{ height: line.size * TOOLTIP_SCALE }} />;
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
    fontSize: line.size * TOOLTIP_SCALE,
    lineHeight: `${(line.size + 2) * TOOLTIP_SCALE}px`,
    fontFamily: line.font === "VAR" ? undefined : small ? FONTIN_SMALL_CAPS : FONTIN,
    fontVariantCaps: small ? "small-caps" : undefined,
    fontStyle: line.font.includes("ITALIC") ? "italic" : undefined,
    backgroundImage: line.striped ? pobAsset("gemhovermodbg") : undefined,
    backgroundSize: "100% 100%",
  };
}
