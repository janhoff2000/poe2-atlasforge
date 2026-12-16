import { readFile, writeFile } from "node:fs/promises";
import { renderToString } from "react-dom/server";
import { App } from "./App";
const file = "dist/index.html";
const html = await readFile(file, "utf8");
const shell = '<div id="root"></div>';
if (!html.includes(shell)) throw new Error("Missing prerender root");
await writeFile(
  file,
  html.replace(shell, () => '<div id="root">' + renderToString(<App />) + "</div>"),
);
