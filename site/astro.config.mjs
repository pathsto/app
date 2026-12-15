// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { dirCarrera, faltaCarrera } from "../tools/carrera.mjs";

const CONTENT_DIR = dirCarrera();
const falta = faltaCarrera(CONTENT_DIR);
if (falta) throw new Error(falta);
process.env.CONTENT_DIR = CONTENT_DIR; // las páginas (src/lib/contenido.ts) leen la ruta de acá
const leer = (/** @type {string} */ p) => JSON.parse(readFileSync(p, "utf8"));

// Barra lateral armada desde el contenido: una sección por materia con material, con sus clases y desafíos.
function barraLateral() {
  const items = [
    { label: "Inicio", link: "/" },
    { label: "Correlatividades", link: "/correlatividades/" },
  ];
  for (const m of leer(join(CONTENT_DIR, "carrera.json")).materias) {
    const rutaMateria = join(CONTENT_DIR, "materias", m.id, "materia.json");
    if (!existsSync(rutaMateria)) continue;
    const materia = leer(rutaMateria);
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
        ...(materia.desafios ?? [])
          .filter((/** @type {any} */ d) => d.carpeta)
          .map((/** @type {any} */ d) => ({
            label: `Desafío ${d.numero}`,
            link: `/materias/${materia.id}/desafios/${String(d.numero).padStart(2, "0")}/`,
          })),
      ],
    });
  }
  items.push({ label: "Mi cuenta", link: "/cuenta/" }, { label: "Cómo funciona", link: "/acerca/" });
  return items;
}

export default defineConfig({
  site: process.env.SITE_URL,
  integrations: [
    starlight({
      title: "GUFA",
      description: "Guía Universal de Formación Abierta: carreras abiertas, texto y práctica primero.",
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
