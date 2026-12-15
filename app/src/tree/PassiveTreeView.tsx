import { ShortcutHint } from "@/components/ui/kbd";
import { NotebookPen, Redo2Icon, RotateCcwIcon, SearchIcon, Undo2Icon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  type Attribute,
  type CalcResult,
  editTree,
  type NodeChoice,
  type NodeClick,
  nodeChoices,
  type NodePreview,
  nodePreview,
  comparisonSearch,
  searchNodes,
  toggleNode,
  type TreeAllocation,
  type TreeEdit,
  type TreeLayout,
  type TreeNode,
} from "@/engine";
import { NodeTooltip } from "./NodeTooltip";
import { useAnnotatedNodes, useNoteLookup } from "@/notes/Notes";
import { type Camera, TreeRenderer } from "./renderer";

/**
 * How long the mouse rests on a node before the engine works out its preview, so passing over
 * nodes on the way to panning or zooming starts no calculation.
 */
const PREVIEW_DELAY_MS = 250;

/** PoB's hotkeys for picking an attribute while clicking an attribute node. */
const ATTRIBUTE_KEYS: Record<string, Attribute> = {
  "1": "Intelligence",
  i: "Intelligence",
  "2": "Strength",
  s: "Strength",
  "3": "Dexterity",
  d: "Dexterity",
};

/** How long typing pauses before the engine searches, so each keystroke doesn't start a search. */
const SEARCH_DELAY_MS = 150;

/** How far the mouse may move between press and release for it to count as a click, not a drag. */
const CLICK_SLOP_PX = 5;

interface Picker {
  node: TreeNode;
  choices: NodeChoice[];
  x: number;
  y: number;
}

interface Notice {
  text: string;
  /** Offers to undo what just happened. */
  undo?: boolean;
}

interface Hover {
  node: TreeNode;
  x: number;
  y: number;
}

/**
 * The passive tree on its own WebGL canvas: drag to move, scroll to zoom, hover a node for its
 * stats, click to allocate or remove it as in PoB.
 */
export function PassiveTreeView({
  layout,
  allocation,
  onResult,
  overlay,
  focusIds,
  onPickNode,
  other,
}: {
  layout: TreeLayout;
  allocation: TreeAllocation | null;
  /** The build after a click changed the tree. */
  onResult?: (result: CalcResult) => void;
  overlay?: TreeAllocation;
  focusIds?: Set<number>;
  onPickNode?: (id: number) => void;
  other?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<TreeRenderer | null>(null);
  const cameraRef = useRef<Camera | null>(null);
  const manualCamera = useRef(false);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const hoverIdRef = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const frameRef = useRef(0);
  const previewTimerRef = useRef(0);
  const previewBusyRef = useRef(false);
  const previewPendingRef = useRef(false);
  const pressRef = useRef<{ x: number; y: number; button: number } | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const heldAttributeRef = useRef<Attribute | null>(null);
  const clickBusyRef = useRef(false);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const editRef = useRef<(action: TreeEdit) => void>(() => {});
  const [hover, setHover] = useState<Hover | null>(null);
  const lookup = useNoteLookup();
  const annotated = useAnnotatedNodes();
  const badges = useRef(new Map<number, SVGSVGElement>());
  const nodeNote = (node: TreeNode) => onResult && lookup({ kind: "node", id: node.id }, node.name);
  const [preview, setPreview] = useState<{ id: number; data: NodePreview } | null>(null);
  const usePobTooltip = Boolean(onResult || onPickNode);
  const shownPreview = hover && !picker && preview?.id === hover.node.id ? preview : null;
  const tooltipShownRef = useRef(false);
  tooltipShownRef.current = shownPreview !== null;
  /** Alt is held over a tooltip: like the game's Alt, it keeps the tooltip open so it can be read and scrolled. */
  const [pinned, setPinned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<number[] | null>(null);

  function requestDraw() {
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      const renderer = rendererRef.current;
      const camera = cameraRef.current;
      const { width, height, dpr } = sizeRef.current;
      if (!renderer || !camera || width <= 0) return;
      renderer.draw(camera, width, height, dpr, hoverIdRef.current);
      for (const [id, badge] of badges.current) {
        const node = renderer.visibleNode(id);
        badge.style.visibility = node ? "visible" : "hidden";
        if (!node) continue;
        const offset = node.radius * camera.zoom * 0.7;
        const x = width / 2 + (node.x - camera.x) * camera.zoom + offset;
        const y = height / 2 + (node.y - camera.y) * camera.zoom - offset;
        badge.style.transform = "translate(" + x + "px," + y + "px) translate(-50%,-50%)";
      }
    });
  }

  useEffect(() => {
    const canvas = canvasRef.current!;
    let renderer: TreeRenderer;
    try {
      renderer = new TreeRenderer(canvas, layout, requestDraw);
    } catch (err) {
      setError(String(err));
      return;
    }
    rendererRef.current = renderer;
    cameraRef.current = null;
    manualCamera.current = false;
    fitIfNeeded();
    requestDraw();
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [layout]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setAllocation(allocation, overlay);
    hoverIdRef.current = null;
    setHover(null);
    setPreview(null);
    requestDraw();
    const pointer = pointerRef.current;
    if (pointer && !dragRef.current) hoverAt(pointer.x, pointer.y);
  }, [layout, allocation, overlay]);

  useEffect(() => {
    if (!query.trim()) {
      setMatches(null);
      return;
    }
    let current = true;
    const timer = window.setTimeout(() => {
      (other ? comparisonSearch : searchNodes)(query)
        .then((ids) => current && setMatches(ids))
        .catch((err) => current && setNotice({ text: `Could not search the tree: ${String(err)}` }));
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [query, allocation, other]);

  useEffect(() => {
    rendererRef.current?.setSearchMatches(matches ?? []);
    requestDraw();
  }, [matches, layout]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const dialog = e.target instanceof Element && e.target.closest('[role="dialog"]');
      if (dialog && dialog !== containerRef.current?.closest('[role="dialog"]')) return;
      if (!other && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (isTyping(e.target)) return;
      if (e.key === "Alt") {
        e.preventDefault();
        if (!e.repeat && tooltipShownRef.current) setPinned(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        const action: TreeEdit | null = key === "y" || (key === "z" && e.shiftKey) ? "redo" : key === "z" ? "undo" : null;
        if (action) {
          e.preventDefault();
          editRef.current(action);
          return;
        }
      }
      if (e.key === "Escape") setPicker(null);
      const attribute = ATTRIBUTE_KEYS[e.key.toLowerCase()];
      if (attribute && !e.ctrlKey && !e.metaKey && !e.altKey) heldAttributeRef.current = attribute;
    }
    function unpin() {
      setPinned(false);
      setHover(null);
      hoverNode(null);
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.key === "Alt") {
        e.preventDefault();
        unpin();
      }
      if (ATTRIBUTE_KEYS[e.key.toLowerCase()] === heldAttributeRef.current) heldAttributeRef.current = null;
    }
    function onBlur() {
      heldAttributeRef.current = null;
      unpin();
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [other]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /** Changes the hovered node and, once the mouse rests on it, asks the engine for its preview. */
  function hoverNode(id: number | null) {
    if (id === hoverIdRef.current) return;
    hoverIdRef.current = id;
    window.clearTimeout(previewTimerRef.current);
    rendererRef.current?.setPreview(null, null);
    setPreview(null);
    requestDraw();
    if (id !== null && usePobTooltip) previewTimerRef.current = window.setTimeout(requestPreview, PREVIEW_DELAY_MS);
  }

  /** Asks the engine for the hovered node's preview, one request at a time, so they never pile up. */
  function requestPreview() {
    const id = hoverIdRef.current;
    if (id === null) return;
    if (previewBusyRef.current) {
      previewPendingRef.current = true;
      return;
    }
    previewBusyRef.current = true;
    nodePreview(id)
      .then((data) => {
        if (hoverIdRef.current !== id) return;
        if (onResult) rendererRef.current?.setPreview(id, data);
        setPreview({ id, data });
        requestDraw();
      })
      .catch((err) => setNotice({ text: `Could not preview this node: ${String(err)}` }))
      .finally(() => {
        previewBusyRef.current = false;
        if (previewPendingRef.current) {
          previewPendingRef.current = false;
          requestPreview();
        }
      });
  }

  function fitIfNeeded() {
    const { width, height } = sizeRef.current;
    if (manualCamera.current || !width || !height || !layout.nodes.length) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const node of layout.nodes) {
      if (focusIds?.size && !focusIds.has(node.id)) continue;
      minX = Math.min(minX, node.x);
      maxX = Math.max(maxX, node.x);
      minY = Math.min(minY, node.y);
      maxY = Math.max(maxY, node.y);
    }
    if (!Number.isFinite(minX)) return;
    const padding = focusIds?.size ? 900 : 0;
    const zoom = Math.min(width / (maxX - minX + padding), height / (maxY - minY + padding)) * 0.95;
    cameraRef.current = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom };
  }

  useEffect(() => {
    const container = containerRef.current!;
    const canvas = canvasRef.current!;
    const observer = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      const width = container.clientWidth;
      const height = container.clientHeight;
      sizeRef.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      fitIfNeeded();
      requestDraw();
    });
    observer.observe(container);

    // React's wheel listener is passive, so it can't stop the page from scrolling.
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const camera = cameraRef.current;
      if (!camera) return;
      const { left, top } = canvas.getBoundingClientRect();
      const { width, height } = sizeRef.current;
      const px = e.clientX - left - width / 2;
      const py = e.clientY - top - height / 2;
      const worldX = camera.x + px / camera.zoom;
      const worldY = camera.y + py / camera.zoom;
      const zoom = Math.min(2, Math.max(0.005, camera.zoom * Math.exp(-e.deltaY * 0.0015)));
      manualCamera.current = true;
      cameraRef.current = { x: worldX - px / zoom, y: worldY - py / zoom, zoom };
      setHover(null);
      hoverNode(null);
      requestDraw();
    }
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      canvas.removeEventListener("wheel", onWheel);
      window.clearTimeout(previewTimerRef.current);
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    };
  }, []);

  /** The node under a point on the canvas, in CSS pixels from its top left. */
  function nodeAtPoint(x: number, y: number): TreeNode | null {
    const camera = cameraRef.current;
    const renderer = rendererRef.current;
    if (!camera || !renderer) return null;
    const { width, height } = sizeRef.current;
    return renderer.nodeAt(camera.x + (x - width / 2) / camera.zoom, camera.y + (y - height / 2) / camera.zoom, camera.zoom);
  }

  function hoverAt(x: number, y: number) {
    const node = nodeAtPoint(x, y);
    hoverNode(node?.id ?? null);
    setHover(node ? { node, x, y } : null);
  }

  function applyClick(click: NodeClick, node: TreeNode, x: number, y: number) {
    if (click.result) onResult?.(click.result);
    else if (click.choices.length > 0) setPicker({ node, choices: click.choices, x, y });
    else if (click.message) setNotice({ text: click.message });
  }

  /** PoB's clicks: left allocates or removes, right changes the choice of an allocated node. */
  async function clickNode(node: TreeNode, button: number, x: number, y: number) {
    if (onPickNode && button === 0) {
      onPickNode(node.id);
      return;
    }
    if (!onResult) return;
    if (clickBusyRef.current || (button !== 0 && button !== 2)) return;
    const allocated = allocation?.nodes.some((n) => n.id === node.id) ?? false;
    if (button === 2 && !allocated) return;
    clickBusyRef.current = true;
    try {
      if (button === 2) {
        const choices = await nodeChoices(node.id);
        if (choices.length > 0) setPicker({ node, choices, x, y });
      } else {
        applyClick(await toggleNode(node.id, { attribute: heldAttributeRef.current ?? undefined }), node, x, y);
      }
    } catch (err) {
      setNotice({ text: String(err) });
    } finally {
      clickBusyRef.current = false;
    }
  }

  async function pickChoice(choice: NodeChoice) {
    const current = picker;
    setPicker(null);
    if (!current || clickBusyRef.current) return;
    clickBusyRef.current = true;
    try {
      applyClick(await toggleNode(current.node.id, { choice: choice.index }), current.node, current.x, current.y);
    } catch (err) {
      setNotice({ text: String(err) });
    } finally {
      clickBusyRef.current = false;
    }
  }

  async function runEdit(action: TreeEdit) {
    if (!onResult) return;
    if (clickBusyRef.current) return;
    clickBusyRef.current = true;
    setPicker(null);
    try {
      const result = await editTree(action);
      if (result) onResult(result);
      if (action === "reset") setNotice(result ? { text: "Passive tree reset.", undo: true } : null);
      else if (notice?.undo) setNotice(null);
    } catch (err) {
      setNotice({ text: String(err) });
    } finally {
      clickBusyRef.current = false;
    }
  }
  editRef.current = runEdit;

  const points = allocation?.points;
  const spent = points
    ? points.passives.used + points.ascendancy.used + points.weapon_sets.reduce((n, set) => n + set.used, 0)
    : 1;

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const camera = cameraRef.current;
    const renderer = rendererRef.current;
    if (!camera || !renderer) return;
    const { left, top } = e.currentTarget.getBoundingClientRect();
    pointerRef.current = { x: e.clientX - left, y: e.clientY - top };
    const drag = dragRef.current;
    if (drag) {
      manualCamera.current = true;
      cameraRef.current = {
        ...camera,
        x: camera.x - (e.clientX - drag.x) / camera.zoom,
        y: camera.y - (e.clientY - drag.y) / camera.zoom,
      };
      dragRef.current = { x: e.clientX, y: e.clientY };
      requestDraw();
      return;
    }
    if (!pinned) hoverAt(pointerRef.current.x, pointerRef.current.y);
  }

  return (
    <div ref={containerRef} className="relative h-full w-full min-h-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        aria-label="Passive tree"
        className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pressRef.current = { x: e.clientX, y: e.clientY, button: e.button };
          if (e.button === 0) dragRef.current = { x: e.clientX, y: e.clientY };
          setPicker(null);
          setHover(null);
          hoverNode(null);
        }}
        onPointerUp={(e) => {
          e.currentTarget.releasePointerCapture(e.pointerId);
          dragRef.current = null;
          const press = pressRef.current;
          pressRef.current = null;
          const { left, top } = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - left;
          const y = e.clientY - top;
          if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < CLICK_SLOP_PX) {
            const node = nodeAtPoint(x, y);
            if (node && onResult && press.button === 2 && e.shiftKey) {
              nodeNote(node)?.open();
              return;
            }
            if (node) clickNode(node, press.button, x, y);
          }
          hoverAt(x, y);
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          pointerRef.current = null;
          if (pinned) return;
          setHover(null);
          hoverNode(null);
        }}
      />

      {onResult && annotated.map(id => (
        <NotebookPen key={id} aria-hidden className="pointer-events-none absolute top-0 left-0 size-3.5 rounded-sm bg-background text-primary"
          ref={badge => { if (badge) badges.current.set(id, badge); else badges.current.delete(id); }} />
      ))}

      {hover && !usePobTooltip && (
        <div className="pointer-events-none absolute bottom-10 left-3 max-w-[90%] rounded-lg border bg-popover p-3 shadow-lg">
          <Text variant="subheadline" weight="medium">{hover.node.name}</Text>
          {hover.node.stats.map((stat, index) => <Text key={index} variant="footnote" tone="secondary">{stat}</Text>)}
        </div>
      )}

      {hover && shownPreview && (
        <NodeTooltip
          tooltip={shownPreview.data.tooltip}
          note={nodeNote(hover.node)}
          hints={[
            ...(onResult && allocation?.nodes.find((n) => n.id === hover.node.id)?.chosen ? ["Right-click to change your choice"] : []),
            ...(pinned ? [] : ["Hold Alt to keep this open and scroll it"]),
          ]}
          pinned={pinned}
          x={hover.x}
          y={hover.y}
          bounds={sizeRef.current}
        />
      )}

      {picker && (
        <ChoicePicker picker={picker} bounds={sizeRef.current} onPick={pickChoice} onCancel={() => setPicker(null)} />
      )}

      {notice && (
        <div
          role="status"
          className={`absolute bottom-10 left-1/2 flex max-w-md -translate-x-1/2 items-center gap-3 rounded-md border bg-popover px-3 py-2 shadow-lg ${notice.undo ? "" : "pointer-events-none"}`}
        >
          <Text variant="footnote">{notice.text}</Text>
          {notice.undo && (
            <Button variant="outline" size="xs" onClick={() => runEdit("undo")}>
              Undo
            </Button>
          )}
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-8">
          <Text tone="secondary" align="center">
            {error}
          </Text>
        </div>
      )}

      <div className="absolute top-3 left-3 flex items-center gap-2">
        <div className="relative w-72 max-w-full">
          <Input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (query) setQuery("");
                else e.currentTarget.blur();
              }
            }}
            placeholder={other ? "Search compared nodes" : "Search nodes (Ctrl+F)"}
            aria-label="Search the passive tree"
            spellCheck={false}
            className="bg-popover/90 pr-8 pl-8 backdrop-blur-sm dark:bg-popover/90"
          />
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          {query && (
            <button
              type="button"
              aria-label="Clear the search"
              className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={() => {
                setQuery("");
                searchRef.current?.focus();
              }}
            >
              <XIcon className="size-3.5" />
            </button>
          )}
        </div>
        {matches && (
          <Text variant="footnote" tone={matches.length ? "secondary" : "tertiary"} className="tabular-nums">
            {matches.length === 0 ? "No nodes match" : `${matches.length} ${matches.length === 1 ? "node" : "nodes"}`}
          </Text>
        )}
      </div>

      {onResult && <div className="absolute top-3 right-3 flex items-center gap-1">
        <HistoryButton label="Undo" shortcut="Ctrl+Z" disabled={!allocation?.can_undo} onClick={() => runEdit("undo")}>
          <Undo2Icon />
        </HistoryButton>
        <HistoryButton label="Redo" shortcut="Ctrl+Y" disabled={!allocation?.can_redo} onClick={() => runEdit("redo")}>
          <Redo2Icon />
        </HistoryButton>
        <Button
          variant="outline"
          size="sm"
          className="ml-1 bg-popover/90 backdrop-blur-sm dark:bg-popover/90"
          disabled={spent === 0}
          onClick={() => runEdit("reset")}
        >
          <RotateCcwIcon data-icon="inline-start" />
          Reset tree
        </Button>
      </div>}

      <div className="pointer-events-none absolute bottom-3 left-4">
        <Text variant="footnote" tone="tertiary">
          {onResult && "Click a node to allocate or remove it · "}Drag to move · Scroll to zoom
        </Text>
      </div>
    </div>
  );
}

function HistoryButton({
  label,
  shortcut,
  disabled,
  onClick,
  children,
}: {
  label: string;
  shortcut: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={label}
            aria-keyshortcuts={shortcut.replace("Ctrl", "Control")}
            disabled={disabled}
            onClick={onClick}
            className="bg-popover/90 backdrop-blur-sm dark:bg-popover/90"
          >
            {children}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <ShortcutHint keys={shortcut}>{label}</ShortcutHint>
      </TooltipContent>
    </Tooltip>
  );
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** PoB's "Choose Attribute" and variant popups, as a menu at the clicked node. */
function ChoicePicker({
  picker,
  bounds,
  onPick,
  onCancel,
}: {
  picker: Picker;
  bounds: { width: number; height: number };
  onPick: (choice: NodeChoice) => void;
  onCancel: () => void;
}) {
  const attributes = picker.choices.some((c) => c.color);
  const flipX = picker.x > bounds.width / 2;
  const flipY = picker.y > bounds.height / 2;
  return (
    <div
      role="menu"
      aria-label={attributes ? "Choose attribute" : "Choose variant"}
      className="absolute flex w-max max-w-sm min-w-56 flex-col gap-1 rounded-lg border bg-popover p-1.5 shadow-xl"
      style={{
        left: picker.x + (flipX ? -12 : 12),
        top: picker.y + (flipY ? -12 : 12),
        transform: `translate(${flipX ? "-100%" : "0"}, ${flipY ? "-100%" : "0"})`,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="px-2 pt-1 pb-0.5">
        <Text variant="footnote" tone="tertiary">
          {attributes ? `Choose an attribute for ${picker.node.name}` : `Choose ${picker.node.name}`}
        </Text>
      </div>
      {picker.choices.map((choice) => (
        <button
          key={choice.index}
          type="button"
          role="menuitem"
          className="flex flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
          onClick={() => onPick(choice)}
        >
          <span className="text-sm font-medium" style={choice.color ? { color: choice.color } : undefined}>
            {choice.name}
            {choice.selected && <span className="text-muted-foreground"> · current</span>}
          </span>
          {!attributes &&
            choice.stats.map((line, i) => (
              <span key={i} className="text-xs text-muted-foreground">
                {line}
              </span>
            ))}
        </button>
      ))}
      {attributes && (
        <div className="px-2 pt-1">
          <Text variant="footnote" tone="tertiary">
            Tip: hold S, D or I while clicking to pick Strength, Dexterity or Intelligence without this menu.
          </Text>
        </div>
      )}
      <button
        type="button"
        className="rounded-md px-2 py-1 text-left text-xs text-muted-foreground hover:bg-accent"
        onClick={onCancel}
      >
        Cancel
      </button>
    </div>
  );
}
