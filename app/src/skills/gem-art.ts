import { gemIconUrl } from "@/engine";
import supportIcons from "./support-icons.json";

const supportIconFiles: Record<string, string> = supportIcons;

/** What a gem's art is looked up by: `Gem` and `GemInfo` both have it. */
export type GemArt = { icon: string | null; game_id: string | null; support: boolean; color: string | null };

/** The gem's picture: PoB's own skill icon, else a support icon bundled from RePoE (see
 * `public/gem-art`), else none. */
export function gemArtUrl(gem: GemArt): string | null {
  if (gem.icon) return gemIconUrl(gem.icon);
  const file = gem.game_id ? supportIconFiles[gem.game_id] : undefined;
  return file ? `/gem-art/support/${file}` : null;
}
