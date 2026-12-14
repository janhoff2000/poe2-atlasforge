import { useState, type ReactNode } from "react";
import { GripHorizontal } from "lucide-react";

export function FloatingPanel({ children, wide, index }: { children: ReactNode; wide: boolean; index: number }) {
  const [offset, setOffset] = useState({ x: 220 + index * 24, y: 96 + index * 24 });
  return (
    <aside className="fixed z-30 max-w-[95vw] overflow-hidden rounded-lg border bg-popover shadow-2xl focus-within:z-40"
      style={{ width: wide ? 740 : 330, left: `clamp(0px, ${offset.x}px, 100vw - ${wide ? 740 : 330}px)`, top: `clamp(0px, ${offset.y}px, 100vh - 72px)` }}>
      <button aria-label="Move panel with arrow keys" className="flex h-5 w-full touch-none cursor-grab items-center justify-center bg-muted text-muted-foreground active:cursor-grabbing"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setOffset({ x: rect.x + e.movementX, y: rect.y + e.movementY });
        }}
        onKeyDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          setOffset({ x: rect.x + (e.key === "ArrowRight" ? 16 : e.key === "ArrowLeft" ? -16 : 0),
            y: rect.y + (e.key === "ArrowDown" ? 16 : e.key === "ArrowUp" ? -16 : 0) });
        }}>
        <GripHorizontal className="size-4" />
      </button>
      <div className="max-h-[65vh] overflow-auto">{children}</div>
    </aside>
  );
}
