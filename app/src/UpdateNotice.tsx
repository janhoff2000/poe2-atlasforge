import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { ArrowDownToLine, Bug, Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HStack, VStack } from "@/components/ui/layout";
import { NavItem } from "@/components/ui/nav-item";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { checkUpdate, downloadUpdate, installUpdate } from "./engine";

type Offer = NonNullable<Awaited<ReturnType<typeof checkUpdate>>>;
type Work = "Checking…" | "Downloading…" | "Restarting…";
type Feedback = "current" | { error: string } | null;

function size(bytes: number) {
  return bytes < 1000000 ? Math.ceil(bytes / 1000) + " KB" : (bytes / 1000000).toFixed(1) + " MB";
}

export function UpdateNotice({ busy }: { busy: boolean }) {
  if (import.meta.env.DEV || import.meta.env.TAURI_ENV_DEBUG === "true") {
    return <UpdatePreview busy={busy} />;
  }
  return <LiveUpdate busy={busy} />;
}

function LiveUpdate({ busy }: { busy: boolean }) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [received, setReceived] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [later, setLater] = useState(false);
  const locked = useRef(false);
  const started = useRef(false);

  async function check(manual: boolean) {
    if (locked.current) return;
    locked.current = true;
    if (manual) {
      setWork("Checking…");
      setFeedback(null);
    }
    try {
      const next = await checkUpdate();
      setOffer(next);
      setFeedback(manual && !next ? "current" : null);
    } catch (error) {
      if (manual) setFeedback({ error: String(error) });
      else console.warn("Update check failed", error);
    } finally {
      locked.current = false;
      setWork(null);
    }
  }

  useEffect(() => {
    if (offer) return;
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
    setFeedback(null);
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
      setFeedback({ error: String(error) });
      setOffer(null);
    } finally {
      locked.current = false;
      setWork(null);
    }
  }

  return (
    <UpdatePanel busy={busy} offer={offer} work={work} received={received} feedback={feedback} later={later}
      onCheck={() => void check(true)} onApply={apply} onLater={setLater} />
  );
}

type PanelProps = {
  busy: boolean;
  offer: Offer | null;
  work: Work | null;
  received: number;
  feedback: Feedback;
  later: boolean;
  onCheck: () => void;
  onApply: (offer: Offer) => void;
  onLater: (later: boolean) => void;
  onClosePreview?: () => void;
};

function UpdatePanel({ busy, offer, work, received, feedback, later, onCheck, onApply, onLater, onClosePreview }: PanelProps) {
  if (!offer || later) {
    const current = feedback === "current";
    const label = offer ? "Update to " + offer.version : "Check for updates";
    return (
      <VStack gap="xs" aria-live="polite">
        <NavItem
          icon={current ? Check : offer ? ArrowDownToLine : RefreshCw}
          disabled={!!work}
          title={current ? "Check again" : undefined}
          aria-label={current ? "Up to date. Check again" : undefined}
          trailing={current && <RefreshCw aria-hidden className="size-3.5 text-muted-foreground" />}
          onClick={() => offer ? onLater(false) : onCheck()}
        >
          {work ?? (current ? "Up to date" : label)}
        </NavItem>
        {feedback && !current && (
          <HStack gap="none" paddingX="sm">
            <Text variant="caption1" tone="secondary" className="wrap-anywhere">{feedback.error}</Text>
          </HStack>
        )}
      </VStack>
    );
  }

  const total = offer.app_bytes + offer.engine_bytes;
  const downloading = work === "Downloading…";
  const percent = total > 0 ? Math.min(100, Math.floor(received * 100 / total)) : 0;
  return (
    <VStack gap="sm" padding="sm" className="rounded-lg border bg-card" aria-live="polite">
      <Text variant="subheadline" weight="semibold">Atlasforge {offer.version}</Text>
      {downloading ? (
        <>
          <HStack justify="between" gap="xs">
            <Text variant="caption1" tone="secondary">{percent === 100 ? "Verifying…" : "Downloading…"}</Text>
            <Text variant="caption1" weight="medium" className="tabular-nums" aria-hidden>{percent}%</Text>
          </HStack>
          <Progress label="Update download" value={percent} />
          <Text variant="caption2" tone="secondary" className="tabular-nums" aria-live="off">
            {size(received)} of {size(total)}
          </Text>
        </>
      ) : (
        <>
          <Text variant="caption1" tone="secondary">
            {offer.ready ? "Ready to install" : "Update available · " + size(total)}
          </Text>
          <HStack gap="xs">
            <Button size="xs" disabled={!!work || (busy && offer.ready)} onClick={() => onApply(offer)}>
              {!work && !offer.ready && <ArrowDownToLine />}
              {work ?? (offer.ready ? "Restart & update" : "Download")}
            </Button>
            <Button size="xs" variant="ghost" disabled={!!work} onClick={() => onLater(true)}>Later</Button>
          </HStack>
        </>
      )}
      <Dialog open={work === "Restarting…"} onOpenChange={open => { if (!open) onClosePreview?.(); }}>
        <DialogContent showCloseButton={!!onClosePreview}>
          <DialogHeader>
            <DialogTitle>Restarting Atlasforge</DialogTitle>
            <DialogDescription>Verifying the update and finishing pending edits…</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </VStack>
  );
}

function UpdatePreview({ busy }: { busy: boolean }) {
  const states = ["Off", "Idle", "Checking", "Up to date", "Available", "Downloading", "Verifying", "Ready", "Restarting", "Error"] as const;
  type Preview = typeof states[number];
  const [stage, setStage] = useState<Preview>("Off");
  const [later, setLater] = useState(false);
  const [percent, setPercent] = useState(0);

  function show(next: Preview) {
    setLater(false);
    setPercent(0);
    setStage(next);
  }

  useEffect(() => {
    if (stage !== "Downloading") return;
    const timer = window.setInterval(() => setPercent(value => Math.min(100, value + 1)), 80);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    if (stage !== "Downloading" || percent !== 100) return;
    const timer = window.setTimeout(() => setStage("Ready"), 1500);
    return () => window.clearTimeout(timer);
  }, [stage, percent]);

  const ready = stage === "Ready" || stage === "Restarting";
  const downloading = stage === "Downloading" || stage === "Verifying";
  const offer = ready || downloading || stage === "Available"
    ? { version: "0.2.0", app_bytes: 22_200_000, engine_bytes: 0, ready }
    : null;
  const work = stage === "Checking" ? "Checking…" : downloading ? "Downloading…" : stage === "Restarting" ? "Restarting…" : null;
  const feedback = stage === "Error" ? { error: "Could not reach the update server." }
    : stage === "Up to date" ? "current" : null;

  return (
    <VStack gap="sm">
      <Select value={stage} onValueChange={value => {
        const next = states.find(state => state === value);
        if (next) show(next);
      }}>
        <SelectTrigger size="sm" aria-label="Preview update state" className="w-full text-muted-foreground">
          <Bug aria-hidden />
          <SelectValue>{stage === "Off" ? "Preview update" : stage}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {states.map(state => <SelectItem key={state} value={state}>{state}</SelectItem>)}
        </SelectContent>
      </Select>
      {stage !== "Off" && (
        <UpdatePanel busy={busy} offer={offer} work={work} feedback={feedback} later={later}
          received={(offer?.app_bytes ?? 0) * (stage === "Verifying" ? 100 : percent) / 100}
          onCheck={() => show("Available")} onApply={() => show(ready ? "Restarting" : "Downloading")}
          onLater={setLater} onClosePreview={() => show("Ready")} />
      )}
    </VStack>
  );
}
