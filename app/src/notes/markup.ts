import { Schema, type Mark, type MarkSpec, type Node } from "prosemirror-model";

export const palette = new Map(Object.entries({
  red: "#ff4040", orange: "#ffa500", yellow: "#ffff00", green: "#00d040",
  blue: "#5090ff", indigo: "#8060ee", violet: "#ee82ee", black: "#000000",
  white: "#ffffff", grey: "#a0a0a0", bronze: "#cd7f32", silver: "#c0c0c0",
  gold: "#ffd700", unique: "#af6025",
}));
export const sizes = new Map([["s", "Small"], ["m", "Medium"], ["l", "Large"]]);

function colour(tag: string) {
  const match = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(tag);
  return match && match.slice(1).every(n => Number(n) <= 255) ? tag : palette.get(tag);
}

function styled(style: (tag: string) => string): MarkSpec {
  return { attrs: { tag: {} }, toDOM: mark => ["span", { style: style(mark.attrs.tag) }, 0] };
}

export const schema = new Schema({
  nodes: { doc: { content: "text*", whitespace: "pre" }, text: { inline: true } },
  marks: {
    size: styled(tag => "font-size:" + (tag === "s" ? "0.85em" : tag === "l" ? "1.25em" : "1em")),
    colour: styled(tag => "color:" + colour(tag)),
    r: { excludes: "b i u", toDOM: () => ["span", 0] },
    b: { excludes: "r", toDOM: () => ["strong", 0] },
    i: { excludes: "r", toDOM: () => ["em", 0] },
    u: { excludes: "r", toDOM: () => ["u", 0] },
  },
});

function typeOf(tag: string) {
  if (sizes.has(tag)) return schema.marks.size;
  if (colour(tag)) return schema.marks.colour;
  if (["r", "b", "i", "u"].includes(tag)) return schema.marks[tag as "r" | "b" | "i" | "u"];
}

export function parseNote(source: string) {
  const nodes: Node[] = [];
  const stack: (readonly Mark[])[] = [];
  let marks: readonly Mark[] = [];
  let start = 0;
  let error = "";
  function flush(end: number) {
    if (end > start) nodes.push(schema.text(source.slice(start, end), marks));
  }
  for (const match of source.matchAll(/<([^<>\n]+)>\{|[{}]/g)) {
    const tag = match[1]?.toLowerCase();
    const type = tag && typeOf(tag);
    if (tag && !type) {
      error = "Unsupported tag <" + tag + ">. Check the source.";
      break;
    }
    if (!type && (match[0] === "{" || !stack.length)) {
      error = "Use braces only around formatted text in PoE2 notes.";
      break;
    }
    flush(match.index);
    start = match.index + match[0].length;
    if (type) {
      stack.push(marks);
      marks = type.create({ tag }).addToSet(marks);
    } else {
      marks = stack.pop()!;
    }
  }
  flush(source.length);
  if (!error && stack.length) error = "Missing closing brace in the note markup.";
  return { doc: schema.node("doc", null, nodes), error };
}

export function serializeNote(doc: Node) {
  let output = "";
  let open: readonly Mark[] = [];
  doc.forEach(node => {
    let common = 0;
    while (common < open.length && common < node.marks.length && open[common].eq(node.marks[common])) common++;
    output += "}".repeat(open.length - common);
    for (const mark of node.marks.slice(common)) output += "<" + (mark.attrs.tag ?? mark.type.name) + ">{";
    output += node.text;
    open = node.marks;
  });
  return output + "}".repeat(open.length);
}
