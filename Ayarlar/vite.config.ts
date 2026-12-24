import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: "./",
  root: path.resolve(__dirname, ".."),
  publicDir: path.resolve(__dirname, "../Png"),
  css: {
    postcss: path.resolve(__dirname, "./postcss.config.js"),
  },
  plugins: [
    react(),
    {
      name: "html-folder-bridge",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === "/" || req.url === "/index.html") {
            req.url = "/Html/index.html";
          }
          next();
        });
      },
      closeBundle() {
        const builtHtml = path.resolve(__dirname, "../dist/Html/index.html");
        const targetHtml = path.resolve(__dirname, "../dist/index.html");
        if (fs.existsSync(builtHtml)) {
          let html = fs.readFileSync(builtHtml, "utf-8");
          html = html.replace(/(href|src)="\.\.\//g, '$1="./');
          fs.writeFileSync(targetHtml, html, "utf-8");
          fs.rmSync(path.resolve(__dirname, "../dist/Html"), { recursive: true, force: true });
        }
      },
    },
  ],
  build: {
    outDir: path.resolve(__dirname, "../dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, "../Html/index.html"),
    },
  },
});