import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const path = (relative: string) => new URL(relative, import.meta.url).pathname;

export default defineConfig({
  root: "src/web",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@shared": path("./src/shared"), "@": path("./src/web") } },
  build: { outDir: path("./dist/web"), emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8080" } },
});
