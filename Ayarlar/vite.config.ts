import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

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
      generateBundle(_options, bundle) {
        const htmlChunk = bundle["Html/index.html"];
        if (htmlChunk && htmlChunk.type === "asset") {
          htmlChunk.fileName = "index.html";
          if (typeof htmlChunk.source === "string") {
            htmlChunk.source = htmlChunk.source.replace(/(href|src)="\.\.\//g, '$1="./');
          }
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