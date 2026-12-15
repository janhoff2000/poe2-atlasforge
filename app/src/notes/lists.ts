import type { Command, EditorState } from "prosemirror-state";

type ListKind = "bullet" | "number";

function selectedLines({ doc, selection }: EditorState) {
  const text = doc.textContent;
  const lines = [];
  let start = text.slice(0, selection.from).lastIndexOf("\n") + 1;
  do {
    const end = text.indexOf("\n", start);
    const line = text.slice(start, end === -1 ? undefined : end);
    const prefix = /^(?:•|\d+\.) /.exec(line)?.[0] ?? "";
    const kind = prefix ? (prefix.startsWith("•") ? "bullet" : "number") : null;
    lines.push({ start, prefix, kind });
    if (end === -1) break;
    start = end + 1;
  } while (start < selection.to);
  return lines;
}

function commonKind(lines: ReturnType<typeof selectedLines>) {
  const first = lines[0].kind;
  return lines.every(line => line.kind === first) ? first : null;
}

export function activeList(state: EditorState) {
  return commonKind(selectedLines(state));
}

export function toggleList(kind: ListKind): Command {
  return (state, dispatch) => {
    const lines = selectedLines(state);
    const remove = commonKind(lines) === kind;
    const tr = state.tr;
    for (let index = lines.length - 1; index >= 0; index--) {
      const { start, prefix } = lines[index];
      const next = remove ? "" : kind === "bullet" ? "• " : (index + 1) + ". ";
      if (next !== prefix) tr.insertText(next, start, start + prefix.length);
    }
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}
