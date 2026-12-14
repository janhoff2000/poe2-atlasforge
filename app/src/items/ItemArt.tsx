import { Hexagon, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { ZStack } from "@/components/ui/layout";
import type { ItemSummary } from "@/engine";
import art from "./item-art.json";

const baseArt = new Map(Object.entries(art.base));
const uniqueArt = new Map(Object.entries(art.unique));

export function ItemThumbnail({ item }: { item: ItemSummary }) {
  return (
    <ZStack padding="xs" className="size-8 rounded-sm bg-muted" style={{ gridTemplate: "100% / 100%" }}>
      <ItemArt item={item} />
    </ZStack>
  );
}

export function ItemArt({ item, icon: Icon = Hexagon }: { item: ItemSummary; icon?: LucideIcon }) {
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
      className="size-full max-h-full max-w-full object-contain"
      onError={() => setFailed((list) => [...list, url])}
    />
  );
}
