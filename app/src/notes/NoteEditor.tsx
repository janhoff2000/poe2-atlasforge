import { useLayoutEffect, useRef, useState } from "react";
import { Bold, Italic, Underline, Eraser, Palette, List, ListOrdered, Type } from "lucide-react";
import { DOMSerializer, Slice, type MarkType } from "prosemirror-model";
import { EditorState, type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { baseKeymap, toggleMark } from "prosemirror-commands";
import { history, redo, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import "prosemirror-view/style/prosemirror.css";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HStack, Spacer, VStack } from "@/components/ui/layout";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { editNote, type BuildNote, type CalcResult } from "@/engine";
import { palette, parseNote, schema, serializeNote, sizes } from "./markup";
import { activeList, toggleList } from "./lists";

export function NotePreview({ text }: { text: string }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const { doc, error } = parseNote(text);
    ref.current!.replaceChildren(error ? text : DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
  }, [text]);
  return <Text as="p" variant="subheadline" ref={ref} className="whitespace-pre-wrap wrap-anywhere" />;
}

const { b, i, u, r, colour, size } = schema.marks;
const styles = [
  [b, Bold, "Bold", "B"], [i, Italic, "Italic", "I"], [u, Underline, "Underline", "U"], [r, Type, "Regular", "R"],
] as const;

const newline: Command = (state, dispatch) => {
  dispatch?.(state.tr.insertText("\n").scrollIntoView());
  return true;
};

function VisualEditor({ initial, onChange, generated }: {
  initial: string; onChange: (text: string) => void; generated: string | null;
}) {
  const host = useRef<HTMLElement>(null);
  const [start] = useState(initial);
  const [view, setView] = useState<EditorView>();
  const [state, setState] = useState<EditorState>();
  const [picker, setPicker] = useState(false);
  useLayoutEffect(() => {
    const editor = new EditorView(host.current, {
      state: EditorState.create({
        doc: parseNote(start).doc,
        plugins: [history(), keymap({
          Enter: newline, "Shift-Enter": newline, "Mod-z": undo, "Mod-y": redo, "Mod-Shift-z": redo,
          "Mod-b": toggleMark(b), "Mod-i": toggleMark(i), "Mod-u": toggleMark(u),
        }), keymap(baseKeymap)],
      }),
      attributes: { role: "textbox", "aria-label": "Note text", "aria-multiline": "true", class: "min-h-48 outline-none" },
      handlePaste(editor, event) {
        const text = event.clipboardData?.getData("text/plain");
        if (!text) return false;
        editor.dispatch(editor.state.tr.insertText(text.replaceAll("\r\n", "\n")));
        return true;
      },
      dispatchTransaction(tr) {
        const next = editor.state.apply(tr);
        editor.updateState(next);
        setState(next);
        if (tr.docChanged) onChange(serializeNote(next.doc));
      },
    });
    setView(editor);
    setState(editor.state);
    editor.focus();
    return () => editor.destroy();
  }, [start, onChange]);

  const marks = state?.storedMarks ?? state?.selection.$from.marks() ?? [];
  function run(command: Command) {
    if (!view) return;
    command(view.state, view.dispatch, view);
    view.focus();
  }
  function apply(type: MarkType, tag: string) {
    run((state, dispatch) => {
      const { from, to, empty } = state.selection;
      const mark = type.create({ tag });
      dispatch?.(empty ? state.tr.addStoredMark(mark) : state.tr.addMark(from, to, mark));
      return true;
    });
  }
  const list = state && activeList(state);
  return (
    <VStack gap="none" className="rounded-lg border bg-background">
      <HStack gap="xs" padding="xs" wrap className="border-b">
        {styles.map(([type, Icon, label, key]) => (
          <Button key={key} size="icon-sm" variant={type.isInSet(marks) ? "secondary" : "ghost"}
            aria-label={label} aria-pressed={!!type.isInSet(marks)} title={type === r ? label : label + " (Ctrl+" + key + ")"}
            onClick={() => run(toggleMark(type))}><Icon /></Button>
        ))}
        <Select value={size.isInSet(marks)?.attrs.tag ?? "m"} onValueChange={tag => apply(size, tag)}>
          <SelectTrigger size="sm" aria-label="Text size"><SelectValue /></SelectTrigger>
          <SelectContent>{Array.from(sizes, ([tag, label]) => <SelectItem key={tag} value={tag}>{label}</SelectItem>)}</SelectContent>
        </Select>
        <Popover open={picker} onOpenChange={setPicker}>
          <PopoverTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="Text colour" title="Text colour"><Palette /></Button>
          </PopoverTrigger>
          <PopoverContent className="w-56">
            <HStack gap="xs" wrap>
              {Array.from(palette, ([tag, color]) => (
                <Button key={tag} size="icon-xs" aria-label={tag} title={tag} style={{ backgroundColor: color }}
                  onClick={() => { apply(colour, tag); setPicker(false); }} />
              ))}
            </HStack>
            <HStack gap="sm" justify="between">
              <Text variant="footnote">Custom RGB</Text>
              <input type="color" aria-label="Custom RGB" defaultValue="#ffffff" onChange={event => {
                const channels = event.target.value.slice(1).match(/../g)!.map(hex => parseInt(hex, 16));
                apply(colour, "rgb(" + channels.join(", ") + ")");
              }} />
            </HStack>
          </PopoverContent>
        </Popover>
        <Button size="icon-sm" variant={list === "bullet" ? "secondary" : "ghost"} aria-pressed={list === "bullet"}
          aria-label="Bulleted list" title="Bulleted list" onClick={() => run(toggleList("bullet"))}><List /></Button>
        <Button size="icon-sm" variant={list === "number" ? "secondary" : "ghost"} aria-pressed={list === "number"}
          aria-label="Numbered list" title="Numbered list" onClick={() => run(toggleList("number"))}><ListOrdered /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Clear formatting" title="Clear formatting" onClick={() => run((state, dispatch) => {
          const { from, to, empty } = state.selection;
          dispatch?.(empty ? state.tr.setStoredMarks([]) : state.tr.removeMark(from, to));
          return true;
        })}><Eraser /></Button>
        {generated && <Button size="xs" variant="ghost" onClick={() => run((state, dispatch) => {
          dispatch?.(state.tr.replaceSelection(new Slice(parseNote(generated).doc.content, 0, 0)));
          return true;
        })}>Insert item stats</Button>}
      </HStack>
      <VStack gap="none" ref={host} padding="md" className="max-h-[45vh] overflow-y-auto wrap-anywhere" />
    </VStack>
  );
}

const hints = {
  general: "Saved with the PoB build. The in-game planner uses the separate export description.",
  node: "PoE2 shows this on the passive tree when the node is included in the exported build.",
  slot: "This note stays with the slot even if you change items. In the PoE2 planner, it replaces the automatic item description.",
  gem: "For exported gems, this replaces the level and quality hint in the gem-cutting window.",
};

export function NoteEditor({ note, onResult, close }: {
  note: BuildNote; onResult: (result: CalcResult) => void; close: () => void;
}) {
  const [text, setText] = useState(note.text);
  const [mode, setMode] = useState(() => parseNote(note.text).error ? 1 : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const general = note.target.kind === "general";
  const issue = general ? "" : parseNote(text).error;
  const changed = text !== note.text;
  async function save() {
    if (busy || !changed || issue) return;
    setBusy(true);
    try {
      onResult(await editNote(note.target, text));
      close();
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
      <DialogContent className="sm:max-w-xl" onInteractOutside={event => { if (changed) event.preventDefault(); }}
        onKeyDown={event => {
          if (event.ctrlKey && event.key === "Enter") { event.preventDefault(); void save(); }
        }}>
        <DialogHeader>
          <DialogTitle>{note.label}</DialogTitle>
          <DialogDescription>
            {hints[note.target.kind]}
            {note.target.kind === "slot" && note.generated && " To include both, choose “Insert item stats” in Write mode."}
          </DialogDescription>
        </DialogHeader>
        {!general && <HStack gap="sm" justify="between">
          <SegmentedControl label="Note mode" options={["Write", "Source", "Preview"]} value={mode}
            onChange={next => setMode(issue ? 1 : next)} />
          <Text variant="caption1" tone="secondary">PoE2 .build</Text>
        </HStack>}
        {general || mode === 1 ? (
          <Textarea autoFocus aria-label={general ? "Build notes" : "PoE2 markup"} className="min-h-56 max-h-[45vh]"
            value={text} onChange={event => setText(event.target.value)} />
        ) : mode === 0 ? <VisualEditor initial={text} onChange={setText} generated={note.generated} /> : (
          <VStack gap="sm" padding="md" className="min-h-56 max-h-[45vh] overflow-y-auto rounded-lg bg-black text-white">
            <Text variant="headline">{note.label}</Text>
            <hr />
            <NotePreview text={text || "No note"} />
          </VStack>
        )}
        {(issue || error) && <Text variant="footnote" role="alert" className="text-loss">{issue || error}</Text>}
        <HStack gap="sm">
          {note.text && text && <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setText(""); setMode(1); }}>Clear</Button>}
          <Spacer />
          <Button variant="ghost" size="sm" disabled={busy} onClick={close}>Cancel</Button>
          <Button size="sm" disabled={!changed || busy || !!issue} onClick={save}>{busy ? "Saving…" : note.text && !text ? "Remove note" : "Save note"}</Button>
        </HStack>
      </DialogContent>
    </Dialog>
  );
}
