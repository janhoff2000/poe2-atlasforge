import { expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import { activeList, toggleList } from "../src/notes/lists";
import { palette, parseNote, serializeNote } from "../src/notes/markup";

function listEditor(source: string, from = 0, to = from) {
  const { doc } = parseNote(source);
  let state = EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
  return {
    toggle(kind: Parameters<typeof toggleList>[0]) {
      toggleList(kind)(state, tr => { state = state.apply(tr); });
      return state.doc.textContent;
    },
    active: () => activeList(state),
    markup: () => serializeNote(state.doc),
  };
}

test("repeated clicks toggle markers on an empty line or at the start of text", () => {
  for (const text of ["", "Boots"]) {
    const editor = listEditor(text);
    expect(editor.toggle("bullet")).toBe("• " + text);
    expect(editor.active()).toBe("bullet");
    expect(editor.toggle("bullet")).toBe(text);
    expect(editor.toggle("number")).toBe("1. " + text);
    expect(editor.active()).toBe("number");
    expect(editor.toggle("number")).toBe(text);
    expect(editor.active()).toBeNull();
  }
});

test("switching lists replaces markers and preserves the selection and native formatting", () => {
  const editor = listEditor("<b>{Life}\nSpeed\nOther", 2, 11);
  expect(editor.toggle("bullet")).toBe("• Life\n• Speed\nOther");
  expect(editor.toggle("number")).toBe("1. Life\n2. Speed\nOther");
  expect(editor.toggle("bullet")).toBe("• Life\n• Speed\nOther");
  expect(editor.toggle("bullet")).toBe("Life\nSpeed\nOther");
  expect(editor.markup()).toBe("<b>{Life}\nSpeed\nOther");
});

test("mixed selections get one marker per line and existing numbers are recognized", () => {
  const text = "• Life\n12. Speed\n1.5% resistance";
  const editor = listEditor(text, 0, text.length);
  expect(editor.toggle("number")).toBe("1. Life\n2. Speed\n3. 1.5% resistance");
  expect(editor.toggle("number")).toBe("Life\nSpeed\n1.5% resistance");
});

test("PoE2 formatting survives editing and serialization", () => {
  for (const tag of ["b", "i", "u", "r", "s", "m", "l", ...palette.keys(), "rgb(0, 100, 255)"]) {
    const source = "<" + tag + ">{Speed & life\n• 第二}";
    const { doc, error } = parseNote(source);
    expect(error).toBe("");
    expect(serializeNote(doc)).toBe(source);
  }
});

test("nested formatting restores the outer colour after the inner range", () => {
  const { doc } = parseNote("<gold>{First <red>{<b>{second}} third}");
  expect(doc.textContent).toBe("First second third");
  expect(doc.child(1).marks.map(m => m.attrs.tag ?? m.type.name)).toEqual(["red", "b"]);
  expect(doc.child(2).marks[0].attrs.tag).toBe("gold");
  expect(parseNote(serializeNote(doc)).doc.eq(doc)).toBe(true);
});

test("malformed tags cannot be turned into styles", () => {
  for (const source of ["<rgb(256,0,0)>{x}", "<b>{text", "<a>{link}", "}", "<red;display:none>{x}"]) {
    expect(parseNote(source).error).toBeTruthy();
  }
  expect(parseNote("<script>alert(1)</script>").doc.textContent).toBe("<script>alert(1)</script>");
});
