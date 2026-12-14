import { createContext } from "react";
import type { ItemEdit } from "@/engine";

export type DragItem = { id: number } | { name: string; rare: boolean };
export const GearDrag = createContext<{
  source: DragItem | null;
  start: (item: DragItem | null) => void;
  equip: (edit: ItemEdit) => void;
} | null>(null);
