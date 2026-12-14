import { Hexagon, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ItemSummary } from "@/engine";
import art from "./item-art.json";

const baseArt = new Map(Object.entries(art.base));
const uniqueArt = new Map(Object.entries(art.unique));

export function ItemArt({ item, icon: Icon = Hexagon, className = "size-full" }: { item: ItemSummary; icon?: LucideIcon; className?: string }) {
  const unique = item.rarity === "UNIQUE" || item.rarity === "RELIC";
  const src = unique && item.title ? uniqueArt.get(item.title) : undefined;
  const fallback = item.base ? baseArt.get(item.base) : undefined;
  const [failed, setFailed] = useState<string[]>([]);
  const url = [src, fallback].find((candidate) => candidate && !failed.includes(candidate));
  if (!url) return <Icon aria-hidden className="size-5" style={{ color: item.color ?? undefined }} />;
  return (
    <img
      src={`/item-art/${url}`}
      alt=""
      draggable={false}
      className={`max-h-full max-w-full object-contain ${className}`}
      onError={() => setFailed((list) => [...list, url])}
    />
  );
}
