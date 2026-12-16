import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { HStack, VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { renameBuild, type SavedBuild } from "./engine";

export type RenameTarget = Pick<SavedBuild, "name" | "path" | "modified">;

export function RenameBuildDialog({ build, onClose, onRenamed }: {
  build: RenameTarget;
  onClose: () => void;
  onRenamed: (name: string, openPath: string | null) => void;
}) {
  const [name, setName] = useState(build.name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const next = name.trim();
  const valid = next.length > 0 && next !== build.name;

  async function submit() {
    if (!valid || pending) return;
    setPending(true);
    try {
      onRenamed(next, await renameBuild(build.path, build.modified, next));
    } catch (reason) {
      setError(String(reason));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Rename build</DialogTitle>
          <DialogDescription>This renames the XML file in its current folder.</DialogDescription>
        </DialogHeader>
        <VStack as="form" gap="md" onSubmit={event => { event.preventDefault(); void submit(); }}>
          <VStack gap="xs">
            <Text as="label" htmlFor="build-name" variant="footnote" weight="medium">Build name</Text>
            <Input id="build-name" value={name} disabled={pending} autoFocus onFocus={event => event.target.select()}
              onChange={event => { setName(event.target.value); setError(""); }} />
            <Text variant="caption1" tone="secondary" className="wrap-anywhere">{build.path}</Text>
            {error && <Text variant="footnote" role="alert" className="text-destructive wrap-anywhere">{error}</Text>}
          </VStack>
          <HStack gap="sm" justify="end">
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!valid || pending}>{pending ? "Renaming…" : "Rename"}</Button>
          </HStack>
        </VStack>
      </DialogContent>
    </Dialog>
  );
}
