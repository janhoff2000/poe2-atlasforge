import { useEffect, useRef, useState } from "react";
import { Text } from "@/components/ui/text";
import { type NodePreview, nodePreview, type TreeAllocation, type TreeLayout, type TreeNode } from "@/engine";
import { NodeTooltip } from "./NodeTooltip";
import { type Camera, TreeRenderer } from "./renderer";

/**
 * How long the mouse rests on a node before the engine works out its preview, so passing over
 * nodes on the way to panning or zooming starts no calculation.
 */
const PREVIEW_DELAY_MS = 250;

interface Hover {
  node: TreeNode;
  x: number;
  y: number;
}

/** The passive tree on its own WebGL canvas: drag to move, scroll to zoom, hover a node for its stats. */
export function PassiveTreeView({ layout, allocation }: { layout: TreeLayout; allocation: TreeAllocation | null }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<TreeRenderer | null>(null);
  const cameraRef = useRef<Camera | null>(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const hoverIdRef = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const frameRef = useRef(0);
  const previewTimerRef = useRef(0);
  const previewBusyRef = useRef(false);
  const previewPendingRef = useRef(false);
  const [hover, setHover] = useState<Hover | null>(null);
  const [preview, setPreview] = useState<{ id: number; data: NodePreview } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function requestDraw() {
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      const renderer = rendererRef.current;
      const camera = cameraRef.current;
      const { width, height, dpr } = sizeRef.current;
      if (renderer && camera && width > 0) renderer.draw(camera, width, height, dpr, hoverIdRef.current);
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
    renderer.setAllocation(allocation);
    hoverIdRef.current = null;
    setHover(null);
    setPreview(null);
    requestDraw();
  }, [layout, allocation]);

  /** Changes the hovered node and, once the mouse rests on it, asks the engine for its preview. */
  function hoverNode(id: number | null) {
    if (id === hoverIdRef.current) return;
    hoverIdRef.current = id;
    window.clearTimeout(previewTimerRef.current);
    rendererRef.current?.setPreview(null, null);
    setPreview(null);
    requestDraw();
    if (id !== null) previewTimerRef.current = window.setTimeout(requestPreview, PREVIEW_DELAY_MS);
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
        rendererRef.current?.setPreview(id, data);
        setPreview({ id, data });
        requestDraw();
      })
      .catch((err) => console.error(`Could not preview node ${id}:`, err))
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
    if (cameraRef.current || width === 0 || layout.nodes.length === 0) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const node of layout.nodes) {
      minX = Math.min(minX, node.x);
      maxX = Math.max(maxX, node.x);
      minY = Math.min(minY, node.y);
      maxY = Math.max(maxY, node.y);
    }
    const zoom = Math.min(width / (maxX - minX), height / (maxY - minY)) * 0.95;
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

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const camera = cameraRef.current;
    const renderer = rendererRef.current;
    if (!camera || !renderer) return;
    const drag = dragRef.current;
    if (drag) {
      cameraRef.current = {
        ...camera,
        x: camera.x - (e.clientX - drag.x) / camera.zoom,
        y: camera.y - (e.clientY - drag.y) / camera.zoom,
      };
      dragRef.current = { x: e.clientX, y: e.clientY };
      requestDraw();
      return;
    }
    const { left, top } = e.currentTarget.getBoundingClientRect();
    const { width, height } = sizeRef.current;
    const x = e.clientX - left;
    const y = e.clientY - top;
    const node = renderer.nodeAt(camera.x + (x - width / 2) / camera.zoom, camera.y + (y - height / 2) / camera.zoom, camera.zoom);
    hoverNode(node?.id ?? null);
    setHover(node ? { node, x, y } : null);
  }

  return (
    <div ref={containerRef} className="relative h-full w-full min-h-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        aria-label="Passive tree"
        className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = { x: e.clientX, y: e.clientY };
          setHover(null);
          hoverNode(null);
        }}
        onPointerUp={(e) => {
          e.currentTarget.releasePointerCapture(e.pointerId);
          dragRef.current = null;
        }}
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          setHover(null);
          hoverNode(null);
        }}
      />

      {hover && (
        <NodeTooltip
          node={hover.node}
          allocated={allocation?.nodes.some((n) => n.id === hover.node.id) ?? false}
          preview={preview?.id === hover.node.id ? preview.data : null}
          x={hover.x}
          y={hover.y}
          bounds={sizeRef.current}
        />
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-8">
          <Text tone="secondary" align="center">
            {error}
          </Text>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-4">
        <Text variant="footnote" tone="tertiary">
          Drag to move · Scroll to zoom
        </Text>
      </div>
    </div>
  );
}
