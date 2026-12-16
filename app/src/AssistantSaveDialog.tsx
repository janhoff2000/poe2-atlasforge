import { useEffect, useRef, useState } from "react";
import { Channel } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HStack, VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { answerSave, watchSaves, type SavePrompt } from "./engine";

type Props = {
  busy: boolean;
  currentPath?: string | null;
  onSaved: (path: string, open: boolean) => Promise<void>;
};

export function AssistantSaveDialog({ busy, currentPath, onSaved }: Props) {
  const started = useRef(false);
  const [saving, setSaving] = useState(false);
  const [prompt, setPrompt] = useState<SavePrompt | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const channel = new Channel<SavePrompt | null>(setPrompt);
    void watchSaves(channel).catch((err: unknown) => setError(String(err)));
  }, []);

  if (error) {
    return (
      <Dialog open onOpenChange={() => setError(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assistant save unavailable</DialogTitle>
            <DialogDescription>{error}</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    );
  }
  if (!prompt) return null;
  const { destination, character, replace_library: library } = prompt.request;
  const replacingCurrent = library && destination === currentPath;
  async function answer(approved: boolean, open = false) {
    if (!prompt || saving) return;
    setSaving(true);
    try {
      const path = await answerSave(prompt.id, approved);
      if (path) await onSaved(path, open);
    } catch (err) {
      setError(String(err));
    } finally {
      setPrompt(current => current?.id === prompt.id ? null : current);
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) void answer(false); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{library ? "Replace saved build?" : "Save a new build?"}</DialogTitle>
          <DialogDescription>
            {library
              ? `Your assistant wants to overwrite this ${library} build. ${replacingCurrent ? "Your open build will refresh automatically." : "Your open build will stay selected."}`
              : "Your assistant wants to add a build to your Atlasforge library. Existing builds will stay unchanged."}
          </DialogDescription>
        </DialogHeader>
        <VStack gap="xs" padding="sm" className="rounded-lg border bg-background overflow-y-auto max-h-56 wrap-anywhere">
          <Text variant="headline">{destination}</Text>
          <Text variant="footnote" tone="secondary" className="whitespace-pre-line">{character}</Text>
        </VStack>
        <HStack gap="sm" justify="end">
          <Button disabled={saving} variant="outline" onClick={() => void answer(false)}>Cancel</Button>
          <Button disabled={busy || saving} variant={library ? "default" : "outline"} onClick={() => void answer(true)}>
            {library ? "Replace build" : "Save build"}
          </Button>
          {!library && <Button disabled={busy || saving} onClick={() => void answer(true, true)}>Save and open</Button>}
        </HStack>
      </DialogContent>
    </Dialog>
  );
}
