import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import { ArrowDownToLine, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HStack, VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { checkUpdate, downloadUpdate, installUpdate } from "./engine";

type Offer = NonNullable<Awaited<ReturnType<typeof checkUpdate>>>;
type Work = "Checking…" | "Downloading…" | "Restarting…";

function size(bytes: number) {
  return bytes < 1000000 ? Math.ceil(bytes / 1000) + " KB" : (bytes / 1000000).toFixed(1) + " MB";
}

export function UpdateNotice({ busy }: { busy: boolean }) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [received, setReceived] = useState(0);
  const [message, setMessage] = useState("");
  const [later, setLater] = useState(false);
  const locked = useRef(false);
  const started = useRef(false);

  async function check(manual: boolean) {
    if (locked.current) return;
    locked.current = true;
    if (manual) {
      setWork("Checking…");
      setMessage("");
    }
    try {
      const next = await checkUpdate();
      setOffer(next);
      setMessage(manual && !next ? "Atlasforge " + await getVersion() + " is up to date" : "");
    } catch (error) {
      if (manual) setMessage(String(error));
      else console.warn("Update check failed", error);
    } finally {
      locked.current = false;
      setWork(null);
    }
  }

  useEffect(() => {
    if (offer || import.meta.env.DEV) return;
    if (!started.current) {
      started.current = true;
      void check(false);
    }
    const interval = window.setInterval(() => void check(false), 6 * 60 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [offer]);

  async function apply(update: Offer) {
    if (locked.current) return;
    locked.current = true;
    setMessage("");
    setReceived(0);
    setWork(update.ready ? "Restarting…" : "Downloading…");
    try {
      if (update.ready) {
        await installUpdate();
      } else {
        const stop = await listen<number>("update-progress", event => setReceived(event.payload));
        try {
          await downloadUpdate();
          setOffer({ ...update, ready: true });
        } finally {
          stop();
        }
      }
    } catch (error) {
      setMessage(String(error));
      setOffer(null);
    } finally {
      locked.current = false;
      setWork(null);
    }
  }

  if (import.meta.env.DEV) return null;
  if (!offer || later) return (
    <VStack gap="xs" aria-live="polite">
      <Button size="xs" variant="ghost" className="text-muted-foreground" disabled={!!work}
        onClick={() => offer ? setLater(false) : void check(true)}>
        <RefreshCw />{work ?? (offer ? "Update to " + offer.version : "Check for updates")}
      </Button>
      {message && <Text variant="caption1" tone="secondary" className="break-all">{message}</Text>}
    </VStack>
  );

  const total = offer.app_bytes + offer.engine_bytes;
  return (
    <VStack gap="sm" padding="sm" className="rounded-lg border bg-card" aria-live="polite">
      <Text variant="subheadline" weight="semibold">Atlasforge {offer.version}</Text>
      <Text variant="caption1" tone="secondary">
        {offer.ready ? "Ready to install" : "Update available · " + size(total)}
      </Text>
      {work === "Downloading…" && <progress aria-label="Update download" className="w-full accent-primary" max={total} value={received} />}
      {message && <Text variant="caption1" className="break-all text-loss">{message}</Text>}
      <HStack gap="xs">
        <Button size="xs" disabled={!!work || (busy && offer.ready)} onClick={() => void apply(offer)}>
          {!work && !offer.ready && <ArrowDownToLine />}
          {work ?? (offer.ready ? "Restart & update" : "Download")}
        </Button>
        <Button size="xs" variant="ghost" disabled={!!work} onClick={() => setLater(true)}>Later</Button>
      </HStack>
      <Dialog open={work === "Restarting…"}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Restarting Atlasforge</DialogTitle>
            <DialogDescription>Verifying the update and finishing pending edits…</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </VStack>
  );
}
