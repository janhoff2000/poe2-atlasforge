import { Trash2 } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import type { ItemEdit, ItemSummary } from "@/engine";

export function DeleteItemButton({ item, onEdit }: {
  item: ItemSummary;
  onEdit: (edit: ItemEdit) => void;
}) {
  return (
    <IconButton label={`Delete ${item.name} from the build`} disabled={false}
      onClick={() => onEdit({ kind: "delete", item: item.id })}>
      <Trash2 />
    </IconButton>
  );
}
