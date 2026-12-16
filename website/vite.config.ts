import { installerUrl } from "./download";
import { defineConfig, type Connect } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
function downloadRoute(server: { middlewares: Connect.Server }) {
  server.middlewares.use(async (req, res, next) => {
    if (req.url !== "/download") return next();
    res.writeHead(302, { Location: await installerUrl(), "Cache-Control": "no-store" }).end();
  });
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "installer-download",
      configureServer: downloadRoute,
      configurePreviewServer: downloadRoute,
    },
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  preview: { allowedHosts: process.env.CODEX_PREVIEW_HOST ? [process.env.CODEX_PREVIEW_HOST] : [] },
});
