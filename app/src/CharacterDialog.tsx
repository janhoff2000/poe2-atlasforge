import { useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { CLASS_CHOICE_SIZE, ClassPortrait } from "@/ClassPortrait";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import type { ClassArt, TreeAllocation, TreeLayout } from "@/engine";

export type CharacterMode = "create" | "class" | "ascendancy";

type Props = {
  mode: CharacterMode;
  current: TreeAllocation | null;
  layout: TreeLayout | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onApply: (name: string, choice: ClassArt, ascendancy: string | null) => void;
};

export function CharacterDialog({ mode, current, layout, busy, error, onClose, onApply }: Props) {
  const creating = mode === "create";
  const original = creating ? null : layout?.classes.find(c => c.id === current?.class_id);
  const [selected, setSelected] = useState<ClassArt | null>(mode === "ascendancy" ? original ?? null : null);
  const [ascendancy, setAscendancy] = useState<string | null>(selected ? current?.ascendancy ?? null : null);
  const [name, setName] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const classChanged = !creating && selected?.id !== original?.id;
  const unchanged = !creating && !classChanged && current?.ascendancy === ascendancy;
  const needsConfirmation = !creating && (classChanged || !!current?.ascendancy);
  const saving = submitted && busy;
  const portrait = selected?.ascendancies.find(a => a.id === ascendancy)?.sprite ?? selected?.background?.sprite;
  const title = selected ? (creating ? `New ${selected.name}` : `${selected.name} ascendancy`) : "Choose your class";
  const destination = [selected?.name, ascendancy].filter(Boolean).join(" · ");

  function apply() {
    if (!selected || busy || unchanged) return;
    if (needsConfirmation && !confirming) {
      setConfirming(true);
      return;
    }
    setSubmitted(true);
    onApply(name.trim(), selected, ascendancy);
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl" showCloseButton={!saving}>
        <DialogHeader>
          <DialogTitle>{confirming ? `Switch to ${destination}?` : title}</DialogTitle>
          <DialogDescription>
            {confirming
              ? classChanged
                ? "This removes your current ascendancy and any passives that lose their connection to the new starting point. Your items and skills stay in the build."
                : "This removes the passive points allocated to your current ascendancy. Your main passive tree stays in place."
              : selected
              ? "Pick an ascendancy now or choose one later on the passive tree."
              : creating ? "Your class determines where you start on the passive tree and which ascendancies you can choose."
              : `Your current class is ${original?.name}. Choose it to edit your ascendancy or pick another class.`}
          </DialogDescription>
        </DialogHeader>
        {!layout ? (
          <Text role="status" tone="secondary">{error ?? "Loading classes…"}</Text>
        ) : confirming ? (
          <VStack gap="md">
            <Text variant="subheadline" tone="secondary">You can undo this change on the Tree screen.</Text>
            <HStack gap="sm" justify="end">
              <Button autoFocus variant="outline" disabled={saving} onClick={() => setConfirming(false)}>Back</Button>
              <Button disabled={busy} onClick={apply}>{saving ? "Applying…" : "Confirm change"}</Button>
            </HStack>
          </VStack>
        ) : !selected ? (
          <Grid columns={5} gap="sm">
            {[...layout.classes].sort((a, b) => a.name.localeCompare(b.name)).map(choice => (
              <button
                key={choice.id}
                type="button"
                aria-pressed={choice.id === original?.id}
                className="group rounded-lg outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary/10 aria-pressed:ring-1 aria-pressed:ring-primary"
                onClick={() => {
                  setSelected(choice);
                  setAscendancy(choice.id === original?.id ? current?.ascendancy ?? null : null);
                }}
              >
                <VStack align="center" padding="sm" gap="sm">
                  <ClassPortrait
                    version={layout.version}
                    sprite={choice.background && layout.sprites[choice.background.sprite]}
                    size={CLASS_CHOICE_SIZE}
                    className="ring-1 ring-border group-hover:ring-primary"
                  />
                  <Text as="span" variant="headline">{choice.name}</Text>
                </VStack>
              </button>
            ))}
          </Grid>
        ) : (
          <VStack as="form" gap="lg" onSubmit={event => {
            event.preventDefault();
            apply();
          }}>
            <HStack gap="lg" paddingX="md">
              <ClassPortrait
                version={layout.version}
                sprite={portrait ? layout.sprites[portrait] : null}
                size={288}
                className="ring-1 ring-border"
              />
              <VStack fill gap="md">
                <VStack gap="xs" role="group" aria-label="Ascendancy">
                  <Text variant="headline">Ascendancy</Text>
                  {[null, ...selected.ascendancies].map(option => {
                    const id = option?.id ?? null;
                    const active = ascendancy === id;
                    const art = option?.sprite ?? selected.background?.sprite;
                    return (
                      <button
                        key={id ?? "base"}
                        type="button"
                        disabled={saving}
                        aria-pressed={active}
                        className="rounded-md border border-transparent outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary/60 aria-pressed:bg-primary/10"
                        onClick={() => setAscendancy(id)}
                      >
                        <HStack gap="sm" paddingX="sm" paddingY="xs">
                          <ClassPortrait version={layout.version} sprite={art ? layout.sprites[art] : null} size={32} />
                          <VStack fill gap="none">
                            <Text variant="subheadline" as="span" align="start">{id ?? (creating ? "Choose later" : "No ascendancy")}</Text>
                          </VStack>
                          {active && <Check aria-hidden className="size-4 text-primary" />}
                        </HStack>
                      </button>
                    );
                  })}
                </VStack>
                {creating && <VStack as="label" gap="xs">
                  <Text variant="headline" as="span">Build name</Text>
                  <Input autoFocus disabled={saving} value={name} placeholder={selected.name} onChange={event => setName(event.target.value)} />
                </VStack>}
              </VStack>
            </HStack>
            <HStack gap="sm" justify="between">
              {mode === "ascendancy" ? (
                <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>Cancel</Button>
              ) : <Button type="button" variant="ghost" disabled={saving} onClick={() => {
                setSelected(null);
                setAscendancy(null);
                setSubmitted(false);
              }}>
                <ArrowLeft /> Change class
              </Button>}
              <Button type="submit" disabled={busy || unchanged}>
                {saving ? "Applying…" : creating ? "Create build" : needsConfirmation ? "Review change" : "Apply"}
              </Button>
            </HStack>
          </VStack>
        )}
        {submitted && error && <Text role="alert" className="text-destructive">{error}</Text>}
      </DialogContent>
    </Dialog>
  );
}
