import { Diamond } from "lucide-react";
import { ZStack } from "@/components/ui/layout";
import art from "./item-art.json";
import { EMPTY_RUNE } from "./rune-catalog";

const runeArt = new Map(Object.entries(art.rune));

export function RuneIcon({ name, className = "size-8" }: { name: string; className?: string }) {
  const file = runeArt.get(name);
  if (!file) return <Diamond aria-hidden className={`${className} text-muted-foreground`} />;
  return <img src={`/item-art/${file}`} alt="" draggable={false} className={`${className} shrink-0 object-contain`} />;
}

export function RuneSocket({ name, size = "24px" }: { name: string; size?: string }) {
  return (
    <ZStack aria-hidden className="shrink-0 rounded-full shadow-md ring-1 ring-black/80"
      style={{
        width: size, height: size, gridTemplate: "100% / 100%",
        background: "linear-gradient(145deg, #e1e2e5, #55565c 36%, #25262b 60%, #a9abb3)",
      }}>
      <ZStack className="size-[84%] rounded-full bg-black shadow-inner" style={{ gridTemplate: "100% / 100%" }}>
        {name !== EMPTY_RUNE && <RuneIcon name={name} className="size-full" />}
      </ZStack>
    </ZStack>
  );
}
