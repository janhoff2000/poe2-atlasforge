import { useLayoutEffect, useRef } from "react";
import type { NodePreview, StatChange, TreeNode } from "@/engine";
import { POB_ART_URL } from "./renderer";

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

/** PoB's tooltip colours: border, node name, MAGIC stat lines, reminder text, UNIQUE flavour text, NORMAL. */
const COLOR = {
  border: "#804d00",
  name: "#f8e6ca",
  stat: "#8888ff",
  reminder: "#a0a080",
  flavour: "#af6025",
  normal: "#c8c8c8",
};

/** The game's typefaces, when installed; Georgia is the closest that ships with Windows. */
export const FONTIN = '"Fontin", Georgia, serif';
export const FONTIN_SMALL_CAPS = '"Fontin SmallCaps", Georgia, serif';

/** Gap between the cursor and the tooltip, and the least room kept to the canvas edges. */
const OFFSET = 16;
const MARGIN = 8;

/** PoB's headings for the two comparisons, per action. */
const NODE_HEADING: Record<NodePreview["action"], string> = {
  add: "Allocating this node",
  remove: "Unallocating this node",
  granted: "Granted by an item. Removing it",
};

function pathHeading(preview: NodePreview): string {
  if (preview.action === "remove") {
    const others = preview.path_length - 1;
    return `With the ${others} ${others === 1 ? "node" : "nodes"} that depend on it`;
  }
  return `With the path (${preview.points} points)`;
}

/** A comparison as a table: stat, change in its own unit, and the relative change where PoB gives one. */
export function Changes({ heading, changes }: { heading: string; changes: StatChange[] }) {
  return (
    <div className="flex flex-col gap-1">
      <div style={{ color: COLOR.normal, fontSize: 13 }}>{heading}</div>
      <div className="grid gap-x-3 gap-y-0.5" style={{ gridTemplateColumns: "auto auto auto", fontSize: 13 }}>
        {changes.map((change, i) => (
          <div key={i} className="contents">
            <div style={{ color: COLOR.normal }}>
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

/** A passive node's tooltip as Path of Building draws it, with the game's header artwork. */
export function NodeTooltip({
  node,
  allocated,
  preview,
  hint,
  x,
  y,
  bounds,
}: {
  node: TreeNode;
  allocated: boolean;
  /** The engine's preview of allocating or removing the node; null until it arrives. */
  preview: NodePreview | null;
  /** A tip for what else can be done with the node, such as changing its choice. */
  hint: string | null;
  x: number;
  y: number;
  bounds: { width: number; height: number };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const header = HEADERS[node.header] ?? FALLBACK_HEADER;
  const slice = (part: string) => `url("${POB_ART_URL}Assets/${header.art}${part}.png")`;

  useLayoutEffect(() => {
    const tooltip = ref.current!;
    tooltip.style.left = `${place(x, tooltip.offsetWidth, bounds.width)}px`;
    tooltip.style.top = `${place(y, tooltip.offsetHeight, bounds.height)}px`;
  });

  const sections = [
    node.stats.length > 0 && (
      <div key="stats" className="flex flex-col gap-0.5" style={{ color: COLOR.stat, fontFamily: FONTIN_SMALL_CAPS, fontVariantCaps: "small-caps", fontSize: 16 }}>
        {node.stats.map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>
    ),
    node.reminder.length > 0 && (
      <div key="reminder" className="flex flex-col gap-0.5" style={{ color: COLOR.reminder, fontSize: 12 }}>
        {node.reminder.map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>
    ),
    node.flavour && (
      <div key="flavour" className="whitespace-pre-line italic" style={{ color: COLOR.flavour, fontFamily: FONTIN, fontSize: 15 }}>
        {node.flavour}
      </div>
    ),
    preview && (
      <div key="changes" className="flex flex-col gap-3">
        {preview.node_changes.length > 0 && <Changes heading={NODE_HEADING[preview.action]} changes={preview.node_changes} />}
        {preview.path_changes.length > 0 && <Changes heading={pathHeading(preview)} changes={preview.path_changes} />}
        {preview.node_changes.length === 0 && preview.path_changes.length === 0 && (
          <div style={{ color: COLOR.normal, fontSize: 13 }}>No stat changes</div>
        )}
      </div>
    ),
    (allocated || (preview && preview.points > 0)) && (
      <div key="state" style={{ color: COLOR.normal, fontSize: 13 }}>
        {allocated
          ? "Allocated"
          : `${preview!.points} ${preview!.points === 1 ? "point" : "points"} to node${preview!.reachable_without_path ? " · can be allocated without a path" : ""}`}
      </div>
    ),
    hint && (
      <div key="hint" style={{ color: COLOR.reminder, fontSize: 12 }}>
        {hint}
      </div>
    ),
  ].filter(Boolean);

  return (
    <div
      ref={ref}
      className="pointer-events-none absolute border shadow-lg"
      style={{ borderColor: COLOR.border, background: "rgba(0, 0, 0, 0.85)", width: "max-content", minWidth: 260, maxWidth: 440 }}
    >
      <div className="relative flex" style={{ height: HEADER_HEIGHT }}>
        <div style={{ width: header.side, backgroundImage: slice("left"), backgroundSize: "100% 100%" }} />
        <div className="flex-1" style={{ backgroundImage: slice("middle"), backgroundSize: `${HEADER_TILE}px 100%` }} />
        <div style={{ width: header.side, backgroundImage: slice("right"), backgroundSize: "100% 100%" }} />
        <div
          className="absolute inset-0 flex items-center justify-center whitespace-nowrap"
          style={{ color: COLOR.name, fontFamily: FONTIN, fontSize: 20, paddingInline: header.side + 4 }}
        >
          {node.name}
        </div>
      </div>
      {sections.length > 0 && (
        <div className="flex flex-col" style={{ padding: "10px 12px" }}>
          {sections.map((section, i) => (
            <div key={i} className="flex flex-col">
              {i > 0 && <div className="my-2 h-px" style={{ background: COLOR.border }} />}
              {section}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
