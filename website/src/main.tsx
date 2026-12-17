import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { guides } from "./guides";
const guide = guides.find((item) => item.path === window.location.pathname.replace(/\/?$/, "/"));
const root = document.getElementById("root");
if (!root) throw new Error("Missing root");
if (root.hasChildNodes()) hydrateRoot(root, <App guide={guide} />);
else createRoot(root).render(<App guide={guide} />);
