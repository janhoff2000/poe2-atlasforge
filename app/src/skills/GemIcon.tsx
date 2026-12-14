import { Gem as GemGlyph } from "lucide-react";
import { useState } from "react";
import { ZStack } from "@/components/ui/layout";
import { type GemArt, gemArtUrl } from "./gem-art";

const ICON_SIZES = { xs: "size-6", sm: "size-7", lg: "size-[clamp(52px,4.5vw,88px)]" } as const;

/** The gem's art (square for skills, round for supports, as the game draws them), or a gem in
 * its attribute colour for gems without art. */
export function GemIcon({ gem, size }: { gem: GemArt | null; size: keyof typeof ICON_SIZES }) {
  const [failed, setFailed] = useState(false);
  const url = gem && gemArtUrl(gem);
  const sized = `${ICON_SIZES[size]} shrink-0`;
  if (url && !failed) {
    const shape = gem.support ? "object-contain" : "rounded-md border border-border/60 object-cover";
    return <img src={url} alt="" draggable={false} className={`${sized} ${shape}`} onError={() => setFailed(true)} />;
  }
  const placeholder = gem?.support
    ? "rounded-full border-current/40 bg-current/15"
    : "rounded-md border-dashed border-border bg-background/60";
  return (
    <ZStack className={`${sized} ${placeholder} border text-muted-foreground`} style={{ color: gem?.color ?? undefined }}>
      <GemGlyph className={gem?.support ? "size-2/3" : "size-1/2"} aria-hidden />
    </ZStack>
  );
}
