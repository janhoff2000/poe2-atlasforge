import { useEffect, useRef } from "react";
import { UserRound } from "lucide-react";
import type { Sprite, TreeLayout } from "@/engine";
import { treeBitmap } from "@/tree/renderer";

export const CLASS_CHOICE_SIZE = 112;
const portraits = new WeakMap<Sprite, Map<number, Promise<ImageBitmap>>>();

function pixelSize(size: number) {
  return Math.ceil(size * window.devicePixelRatio);
}

function portraitBitmap(version: string, sprite: Sprite, pixels: number) {
  const sizes = portraits.get(sprite) ?? new Map<number, Promise<ImageBitmap>>();
  const cached = sizes.get(pixels);
  if (cached) return cached;

  const bitmap = treeBitmap(version, sprite.file).then(sheet => {
    const { u0, v0, u1, v1 } = sprite;
    const x = Math.round(u0 * sheet.width);
    const y = Math.round(v0 * sheet.height);
    return createImageBitmap(sheet, x, y, Math.round(u1 * sheet.width) - x, Math.round(v1 * sheet.height) - y, {
      resizeWidth: pixels,
      resizeHeight: pixels,
      resizeQuality: "high",
    });
  }).catch(error => {
    sizes.delete(pixels);
    throw error;
  });
  sizes.set(pixels, bitmap);
  portraits.set(sprite, sizes);
  return bitmap;
}

export function usePreloadClassPortraits(layout: TreeLayout | null) {
  useEffect(() => {
    if (!layout) return;
    let active = true;
    async function preload(tree: TreeLayout) {
      for (const choice of tree.classes) {
        if (!active) return;
        const sprite = choice.background && tree.sprites[choice.background.sprite];
        if (sprite) {
          await portraitBitmap(tree.version, sprite, pixelSize(CLASS_CHOICE_SIZE)).catch(error =>
            console.error(`Could not preload ${sprite.file}`, error)
          );
        }
      }
    }
    void preload(layout);
    return () => { active = false; };
  }, [layout]);
}

export function ClassPortrait({ version, sprite, size, className = "" }: {
  version: string;
  sprite: Sprite | null | undefined;
  size: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pixels = pixelSize(size);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !sprite) return;
    let active = true;
    portraitBitmap(version, sprite, pixels).then(bitmap => {
      if (!active) return;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not draw the class portrait");
      context.globalCompositeOperation = "copy";
      context.drawImage(bitmap, 0, 0);
    }).catch(error => console.error(`Could not draw ${sprite.file}`, error));
    return () => { active = false; };
  }, [version, sprite, pixels]);

  const style = `shrink-0 rounded-full ${className}`;
  if (!sprite) return <UserRound aria-hidden size={size} className={style} />;
  return <canvas aria-hidden ref={ref} width={pixels} height={pixels} style={{ width: size, height: size }} className={style} />;
}
