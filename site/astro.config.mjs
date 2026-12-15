// @ts-check
import { defineConfig } from "astro/config";

export default defineConfig({
  site: process.env.SITE_URL,
  outDir: process.env.OUT_DIR ?? "./dist",
  trailingSlash: "always",
  build: { inlineStylesheets: "never", assets: process.env.PUBLIC_PREVIEW === "1" ? "assets" : "_astro" },
  vite: {
    // En desarrollo (`npm run dev -w site`) la API corre aparte en :3000.
    server: { proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" } },
  },
});
