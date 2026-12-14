import { Gem as GemGlyph } from "lucide-react";
import { useState } from "react";
import { ZStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import type { SocketGroup } from "@/engine";
import { type GemArt, gemArtUrl } from "./gem-art";

const ICON_SIZES = { xs: "size-6", sm: "size-7", lg: "size-[clamp(52px,4.5vw,88px)]" } as const;

/** The gem's art (square for skills, round for supports, as the game draws them), or a gem in
 * its attribute colour for gems without art. */
export function GemIcon({ gem, size }: { gem: GemArt | null; size: keyof typeof ICON_SIZES }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = gem && gemArtUrl(gem);
  const sized = `${ICON_SIZES[size]} shrink-0`;
  if (url && failed !== url) {
    const shape = gem.support ? "object-contain" : "rounded-md border border-border/60 object-cover";
    return <img data-slot="gem-icon" src={url} alt="" draggable={false} className={`${sized} ${shape}`} onError={() => setFailed(url)} />;
  }
  const placeholder = gem?.support
    ? "rounded-full border-current/40 bg-current/15"
    : "rounded-md border-dashed border-border bg-background/60";
  return (
    <ZStack data-slot="gem-icon" className={`${sized} ${placeholder} border text-muted-foreground`} style={{ color: gem?.color ?? undefined }}>
      <GemGlyph className={gem?.support ? "size-2/3" : "size-1/2"} aria-hidden />
    </ZStack>
  );
}

export function groupGem(group: SocketGroup, skill?: number) {
  const source = skill === undefined ? null : group.skills[skill]?.gem;
  return source == null ? group.gems.find(g => !g.support) ?? group.gems[0] : group.gems[source];
}

export function GroupIcon({ group, skill, size = "xs" }: {
  group: SocketGroup; skill?: number; size?: keyof typeof ICON_SIZES;
}) {
  return <GemIcon gem={groupGem(group, skill) ?? null} size={size} />;
}

export function SkillOption({ group, skill, name }: {
  group?: SocketGroup; skill?: number; name: string;
}) {
  return (
    <>
      {group && <GroupIcon group={group} skill={skill} />}
      <Text as="span" variant="footnote" lines={1} className="whitespace-normal" title={name}>{name}</Text>
    </>
  );
}
