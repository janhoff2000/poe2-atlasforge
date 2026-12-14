import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { HStack, VStack } from "@/components/ui/layout";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ItemEdit, Items } from "@/engine";

const actionLabels = {
  create_item_set: "Create item set",
  copy_item_set: "Copy item set",
  rename_item_set: "Rename item set",
};

type NameAction = keyof typeof actionLabels;

export function ItemSets({ items, onEdit }: { items: Items; onEdit: (edit: ItemEdit) => void }) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<NameAction | null>(null);
  const [name, setName] = useState("");
  const active = items.item_sets.find((set) => set.id === items.item_set);
  const title = name.trim();

  function start(next: NameAction, initialName: string) {
    setName(initialName);
    setAction(next);
  }

  function submit() {
    if (!action || !title) return;
    onEdit(action === "create_item_set" ? { kind: action, title } : { kind: action, id: items.item_set, title });
    setOpen(false);
  }

  return (
    <HStack gap="xs">
      <Select value={String(items.item_set)} onValueChange={(id) => onEdit({ kind: "item_set", id: Number(id) })}>
        <SelectTrigger size="sm" aria-label="Item set" className="max-w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.item_sets.map((set) => (
            <SelectItem key={set.id} value={String(set.id)}>{set.title}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Dialog open={open} onOpenChange={(next) => {
        if (next) setAction(null);
        setOpen(next);
      }}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Manage item sets" title="Manage item sets">
            <Ellipsis />
          </Button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>{action ? actionLabels[action] : "Manage item sets"}</DialogTitle>
          {action ? (
            <VStack as="form" gap="md" onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}>
              <Input
                aria-label="Item set name"
                placeholder="Item set name"
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <HStack gap="sm" justify="end">
                <Button type="button" variant="outline" onClick={() => setAction(null)}>Back</Button>
                <Button type="submit" disabled={!title || (action === "rename_item_set" && title === active?.title)}>
                  Save
                </Button>
              </HStack>
            </VStack>
          ) : (
            <VStack gap="xs">
              <Button variant="outline" onClick={() => start("create_item_set", "")}>Create empty set</Button>
              <Button variant="outline" disabled={!active} onClick={() => start("copy_item_set", `${active?.title} (Copy)`)}>
                Copy current set
              </Button>
              <Button variant="outline" disabled={!active} onClick={() => start("rename_item_set", active?.title ?? "")}>
                Rename current set
              </Button>
              <DialogClose asChild>
                <Button variant="destructive" disabled={items.item_sets.length < 2} onClick={() => onEdit({ kind: "delete_item_set", id: items.item_set })}>
                  Delete current set
                </Button>
              </DialogClose>
            </VStack>
          )}
        </DialogContent>
      </Dialog>
    </HStack>
  );
}
