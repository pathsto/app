// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const CONTENT_DIR = resolve(process.env.CONTENT_DIR ?? join(process.cwd(), "..", "contenido"));
const leer = (/** @type {string} */ p) => JSON.parse(readFileSync(p, "utf8"));

// Barra lateral armada desde el contenido: una sección por materia escrita.
function barraLateral() {
  const items = [{ label: "Inicio", link: "/" }];
  const vistas = new Set();
  for (const d of readdirSync(CONTENT_DIR)) {
    const rutaCarrera = join(CONTENT_DIR, d, "carrera.json");
    if (!statSync(join(CONTENT_DIR, d)).isDirectory() || !existsSync(rutaCarrera)) continue;
    for (const m of leer(rutaCarrera).materias) {
      if (!m.carpeta || vistas.has(m.id)) continue;
      vistas.add(m.id);
      const materia = leer(join(CONTENT_DIR, m.carpeta, "materia.json"));
      items.push({
        label: materia.titulo,
        items: [
          { label: "Programa", link: `/materias/${materia.id}/` },
          ...materia.clases
            .filter((/** @type {any} */ c) => c.carpeta)
            .map((/** @type {any} */ c) => ({
              label: `${c.numero}. ${c.titulo.split(":")[0]}`,
              link: `/materias/${materia.id}/${String(c.numero).padStart(2, "0")}/`,
            })),
        ],
      });
    }
  }
  items.push({ label: "Mi cuenta", link: "/cuenta/" }, { label: "Cómo funciona", link: "/acerca/" });
  return items;
}

export default defineConfig({
  site: process.env.SITE_URL,
  integrations: [
    starlight({
      title: "GUFA",
      description: "Global University For All: carreras abiertas, texto y práctica primero.",
      defaultLocale: "root",
      locales: { root: { label: "Español", lang: "es" } },
      sidebar: barraLateral(),
      customCss: ["./src/styles/gufa.css"],
      pagefind: false,
    }),
  ],
  vite: {
    // En desarrollo (`npm run dev -w site`) la API corre aparte en :3000.
    server: { proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" } },
  },
});
