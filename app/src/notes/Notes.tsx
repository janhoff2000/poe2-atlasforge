import { createContext, useContext, useState, type MouseEvent, type ReactNode } from "react";
import { ArrowUpRight, NotebookPen, Pencil, Plus, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { ShortcutHint } from "@/components/ui/kbd";
import { Input } from "@/components/ui/input";
import { HStack, Spacer, VStack } from "@/components/ui/layout";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Text } from "@/components/ui/text";
import type { BuildNote, CalcResult, NoteTarget } from "@/engine";
import { NoteEditor, NotePreview } from "./NoteEditor";
import { parseNote } from "./markup";

function key(target: NoteTarget) {
  switch (target.kind) {
    case "general": return "general";
    case "slot": return "slot:" + target.slot;
    case "node": return "node:" + target.id;
    case "gem": return "gem:" + target.group + ":" + target.gem;
  }
}

const Notes = createContext<{ notes: Map<string, BuildNote>; open: (note: BuildNote) => void } | null>(null);

export function NoteProvider({ result, onResult, children }: {
  result: CalcResult | null; onResult: (result: CalcResult) => void; children: ReactNode;
}) {
  const [editing, open] = useState<BuildNote | null>(null);
  const notes = new Map(result?.notes.map(note => [key(note.target), note]));
  return (
    <Notes.Provider value={result ? { notes, open } : null}>
      {children}
      {editing && <NoteEditor note={editing} onResult={onResult} close={() => open(null)} />}
    </Notes.Provider>
  );
}

export function useAnnotatedNodes() {
  const context = useContext(Notes);
  return context ? Array.from(context.notes.values()).flatMap(({ target, text }) =>
    target.kind === "node" && text ? [target.id] : []) : [];
}

export function useNoteLookup() {
  const context = useContext(Notes);
  return (target?: NoteTarget, label?: string) => noteAction(context, target, label);
}

export function useNote(target?: NoteTarget) {
  return useNoteLookup()(target);
}

function noteAction(context: React.ContextType<typeof Notes>, target?: NoteTarget, label?: string) {
  if (!context || !target) return;
  const note = context.notes.get(key(target)) ?? (target.kind === "node"
    ? { target, label: label || "Passive " + target.id, text: "", generated: null } : null);
  if (!note) return;
  const open = () => context.open(note);
  return {
    note, open,
    onContextMenu(event: MouseEvent) {
      if (!event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      open();
    },
  };
}

const noteShortcut = "Shift + Right-click";
const noteLabel = (note: BuildNote) => note.text ? "Edit note" : "Add note";

export function NoteButton({ target }: { target: NoteTarget }) {
  const action = useNote(target);
  if (!action) return null;
  const saved = !!action.note.text;
  return (
    <IconButton label={noteLabel(action.note)} shortcut={noteShortcut} disabled={false} onClick={action.open}>
      {saved ? <NotebookPen className="text-primary" /> : <StickyNote className="text-muted-foreground" />}
    </IconButton>
  );
}

export function NoteHint({ action, standalone = false }: { action: ReturnType<typeof useNote>; standalone?: boolean }) {
  if (!action) return null;
  return (
    <VStack gap="sm" padding={standalone ? "none" : "sm"} className={standalone ? "min-w-0" : "border-t"}>
      {action.note.text && <NotePreview text={action.note.text} />}
      <ShortcutHint keys={noteShortcut}>{noteLabel(action.note)}</ShortcutHint>
    </VStack>
  );
}

function destination(target: NoteTarget) {
  switch (target.kind) {
    case "node": return { id: "tree", node: target.id };
    case "gem": return { id: "skills", group: target.group };
    case "slot": return { id: "items", slot: target.slot };
    case "general": return { id: "notes" };
  }
}

export function NotesView({ onOpen }: { onOpen: (place: ReturnType<typeof destination>) => void }) {
  const context = useContext(Notes)!;
  const [search, setSearch] = useState("");
  const general = context.notes.get("general")!;
  const entries = Array.from(context.notes.values()).filter(note => note.target.kind !== "general" && note.text);
  const matches = entries.filter(note => (note.label + " " + parseNote(note.text).doc.textContent)
    .toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <ScrollArea className="min-h-0 flex-1">
      <VStack align="center" padding="lg" gap="none">
        <VStack className="w-full max-w-3xl" gap="lg">
          <VStack as="section" gap="sm">
            <HStack gap="sm" justify="between">
              <Text variant="title2">Build notes</Text>
              <Button size="sm" variant="outline" onClick={() => context.open(general)}>
                {general.text ? <Pencil /> : <Plus />}{general.text ? "Edit" : "Add note"}
              </Button>
            </HStack>
            {general.text ? <Text className="whitespace-pre-wrap wrap-anywhere">{general.text}</Text> :
              <Text tone="secondary">Keep a build guide or a list of upgrades here. These notes stay with the PoB build.</Text>}
          </VStack>
          <hr />
          <VStack as="section" gap="md">
            <VStack gap="xs">
              <HStack gap="sm">
                <Text variant="title2">Planner notes</Text>
                <Text tone="secondary">{entries.length}</Text>
              </HStack>
              <Text tone="secondary">Shift + right-click a passive, gem or equipment slot to add a note for PoE2. Notes below are from the active sets.</Text>
            </VStack>
            {entries.length > 0 && <Input aria-label="Search planner notes" placeholder="Search planner notes…" value={search}
              onChange={event => setSearch(event.target.value)} />}
            {!entries.length && <HStack gap="sm" wrap>
              {["Tree", "Skills", "Items"].map(name => <Button key={name} variant="outline" size="sm"
                onClick={() => onOpen({ id: name.toLowerCase() })}>{name}<ArrowUpRight /></Button>)}
            </HStack>}
            {entries.length > 0 && !matches.length && <Text tone="secondary">No matching notes.</Text>}
            {matches.map(note => (
              <VStack key={key(note.target)} padding="md" gap="sm" className="rounded-lg border bg-card">
                <HStack gap="sm">
                  <Text variant="headline">{note.label}</Text>
                  <Text variant="caption1" tone="secondary">{note.target.kind === "node" ? "Passive" :
                    note.target.kind === "gem" ? "Gem · Group " + (note.target.group + 1) : "Equipment"}</Text>
                  <Spacer />
                  <IconButton label="Edit note" disabled={false} onClick={() => context.open(note)}><Pencil /></IconButton>
                  <IconButton label="Go to source" disabled={false} onClick={() => onOpen(destination(note.target))}><ArrowUpRight /></IconButton>
                </HStack>
                <NotePreview text={note.text} />
              </VStack>
            ))}
          </VStack>
        </VStack>
      </VStack>
    </ScrollArea>
  );
}
