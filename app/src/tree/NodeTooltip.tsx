import { useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Text } from "@/components/ui/text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { nodePreview, type NodeTooltip as NodeTooltipData, type StatChange } from "@/engine";
import { GEM_BORDER, PobTooltipLine, pobAsset } from "@/pob-tooltip";
import { useEngine } from "@/use-engine";
import { labelColor } from "@/lib/label-color";
import { NoteHint, useNote } from "@/notes/Notes";

/** PoB's Tooltip.lua header artwork per header kind: a left, middle and right slice, the sides this wide. */
const HEADERS: Record<string, { art: string; side: number }> = {
  PASSIVE: { art: "normalpassiveheader", side: 32 },
  NOTABLE: { art: "notablepassiveheader", side: 38 },
  KEYSTONE: { art: "keystonepassiveheader", side: 32 },
  JEWEL: { art: "jewelpassiveheader", side: 32 },
  ASCENDANCY: { art: "ascendancypassiveheader", side: 32 },
  ORACLE_PASSIVE: { art: "oraclenormalpassiveheader", side: 32 },
  ORACLE_NOTABLE: { art: "oraclenotablepassiveheader", side: 38 },
  ORACLE_KEYSTONE: { art: "oraclekeystonepassiveheader", side: 32 },
};
const FALLBACK_HEADER = { art: "itemsheaderwhite", side: 32 };
const HEADER_HEIGHT = 38;
const HEADER_TILE = 32;
/** The separator art PoB's Tooltip picks for a passive node's tooltip. */
const NODE_SEPARATOR = "itemsseparatorwhite";

/** PoB's tooltip colours: border, reminder text, NORMAL. */
const COLOR = {
  border: "#804d00",
  reminder: "#a0a080",
  normal: "#c8c8c8",
};

/** Gap between the cursor and the tooltip, and the least room kept to the canvas edges. */
const OFFSET = 16;
const MARGIN = 8;

/** A comparison as a table: stat, change in its own unit, and the relative change where PoB gives one. */
export function Changes({ heading, changes }: { heading: ReactNode; changes: StatChange[] }) {
  return (
    <div className="flex flex-col gap-1">
      <div style={{ color: COLOR.normal, fontSize: 13 }}>{heading}</div>
      <div className="grid gap-x-3 gap-y-0.5" style={{ gridTemplateColumns: "auto auto auto", fontSize: 13 }}>
        {changes.map((change, i) => (
          <div key={i} className="contents">
            <div style={{ color: labelColor(change.color) ?? COLOR.normal }}>
              {change.minion && "Minion "}
              {change.label}
            </div>
            <div className={`text-right tabular-nums ${change.better ? "text-gain" : "text-loss"}`}>{change.change}</div>
            <div className={`text-right tabular-nums opacity-70 ${change.better ? "text-gain" : "text-loss"}`}>
              {change.percent && `(${change.percent})`}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Where a tooltip of this size goes: beside the cursor, flipped to the other side where it would not fit. */
function place(cursor: number, size: number, room: number): number {
  const after = cursor + OFFSET;
  const before = cursor - OFFSET - size;
  const start = after + size + MARGIN <= room || before < MARGIN ? after : before;
  return Math.max(MARGIN, Math.min(start, room - size - MARGIN));
}

/**
 * The tree's hover tooltip for a node, kept inside the tree's `bounds` next to the pointer. Taller
 * than the tree, it scrolls while `pinned`, when the pointer can move onto it.
 */
export function NodeTooltip({
  note,
  tooltip,
  hints,
  pinned,
  x,
  y,
  bounds,
}: {
  tooltip: NodeTooltipData;
  note?: ReturnType<typeof useNote>;
  /** Tips for what else can be done with the node and its tooltip. */
  hints: string[];
  pinned: boolean;
  x: number;
  y: number;
  bounds: { width: number; height: number };
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current!;
    element.style.left = `${place(x, element.offsetWidth, bounds.width)}px`;
    element.style.top = `${place(y, element.offsetHeight, bounds.height)}px`;
  });

  return (
    <div
      ref={ref}
      className={`absolute z-10 overflow-y-auto overscroll-contain ${pinned ? "" : "pointer-events-none"}`}
      style={{ maxHeight: bounds.height - 2 * MARGIN }}
    >
      <NodeTooltipPanels tooltip={tooltip} hints={hints} note={note} />
    </div>
  );
}

/** Shows a passive node's tooltip while the pointer rests on `children`, as hovering it on the tree does. */
export function NodeHover({ id, children }: { id: number; children: ReactElement }) {
  const note = useNote({ kind: "node", id });
  const [hovered, setHovered] = useState(false);
  const { value: preview, error } = useEngine(hovered ? () => nodePreview(id) : null, [hovered, id]);

  return (
    <Tooltip open={hovered && (preview !== null || error !== null)} onOpenChange={setHovered} delayDuration={150}>
      <TooltipTrigger asChild onContextMenu={note?.onContextMenu}>{children}</TooltipTrigger>
      <TooltipContent bare={preview !== null} side="top" align="start" collisionPadding={8}>
        {preview ? (
          <div className="overflow-y-auto overscroll-contain" style={{ maxHeight: "var(--radix-tooltip-content-available-height)" }}>
            <NodeTooltipPanels tooltip={preview.tooltip} hints={[]} note={note} />
          </div>
        ) : (
          <Text variant="caption1" className="text-loss">
            {error}
          </Text>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

/** PassiveTreeView's node tooltip, with the tooltips of the skills the node grants beside it, as PoB draws them. */
function NodeTooltipPanels({ tooltip, hints, note }: { tooltip: NodeTooltipData; hints: string[]; note?: ReturnType<typeof useNote> }) {
  const header = HEADERS[tooltip.header] ?? FALLBACK_HEADER;
  const slice = (part: string) => pobAsset(`${header.art}${part}`);

  return (
    <div className="flex items-start gap-1">
      <div
        className="border shadow-lg"
        style={{ borderColor: COLOR.border, background: "rgba(0, 0, 0, 0.85)", width: "max-content", minWidth: 260, maxWidth: 640 }}
      >
        <div className="relative flex" style={{ height: HEADER_HEIGHT }}>
          <div style={{ width: header.side, backgroundImage: slice("left"), backgroundSize: "100% 100%" }} />
          <div className="flex-1" style={{ backgroundImage: slice("middle"), backgroundSize: `${HEADER_TILE}px 100%` }} />
          <div style={{ width: header.side, backgroundImage: slice("right"), backgroundSize: "100% 100%" }} />
          <div className="absolute inset-0 flex items-center justify-center whitespace-nowrap" style={{ paddingInline: header.side + 4 }}>
            <PobTooltipLine line={tooltip.title} separator={NODE_SEPARATOR} indent={false} />
          </div>
        </div>
        <div className="flex flex-col" style={{ padding: "6px 12px 10px" }}>
          {tooltip.lines.map((line, i) => (
            <PobTooltipLine key={i} line={line} separator={NODE_SEPARATOR} />
          ))}
          {hints.length > 0 && (
            <div className="mt-2 flex flex-col" style={{ color: COLOR.reminder, fontSize: 12 }}>
              {hints.map((hint) => (
                <div key={hint}>{hint}</div>
              ))}
            </div>
          )}
        </div>
        <NoteHint action={note} />
      </div>
      {tooltip.skills.length > 0 && (
        <div className="flex w-[480px] flex-col border shadow-lg" style={{ borderColor: GEM_BORDER, background: "rgba(0, 0, 0, 0.9)", padding: "8px 12px" }}>
          {tooltip.skills.map((line, i) => (
            <PobTooltipLine key={i} line={line} separator="itemsseparatorgem" />
          ))}
        </div>
      )}
    </div>
  );
}
