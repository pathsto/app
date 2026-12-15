// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { carreras as configuradas, faltaCarrera, RESERVADAS } from "../tools/carrera.mjs";

// Las carreras salen de carreras.json (o de CARRERAS / CONTENT_DIR). La app no tiene ninguna escrita en el código.
const lista = configuradas();
for (const { dir, repo } of lista) {
  const falta = faltaCarrera(dir, repo);
  if (falta) throw new Error(falta);
}
process.env.GUFA_CARRERAS = JSON.stringify(lista.map((c) => c.dir)); // las páginas (src/lib/contenido.ts) leen las rutas de acá

const { carreras, materias, numero, url } = await import("./src/lib/contenido.ts");
const { barraLateral } = await import("./src/lib/barra.ts");
const { t } = await import("./src/lib/textos.ts");

const leidas = carreras().map((carrera) => ({ carrera, materias: materias(carrera) }));
for (const { carrera } of leidas) if (RESERVADAS.includes(carrera.id)) throw new Error(`la carrera ${carrera.id} usa una dirección de la app`);

// Las direcciones de antes de que hubiera varias carreras (/materias/…, /correlatividades/) siguen andando:
// llevan a la primera carrera que tiene esa materia.
function redirecciones() {
  /** @type {Record<string, string>} */
  const r = {};
  if (leidas[0]) r["/correlatividades"] = url(leidas[0].carrera, "correlatividades");
  for (const { carrera, materias: ms } of leidas) {
    for (const m of ms) {
      const viejo = `/materias/${m.id}`;
      if (r[viejo]) continue;
      r[viejo] = url(carrera, "materias", m.id);
      for (const c of m.clases.filter((x) => x.carpeta)) r[`${viejo}/${numero(c)}`] = url(carrera, "materias", m.id, numero(c));
      for (const d of (m.desafios ?? []).filter((x) => x.carpeta)) {
        const n = String(d.numero).padStart(2, "0");
        r[`${viejo}/desafios/${n}`] = url(carrera, "materias", m.id, "desafios", n);
      }
    }
  }
  return r;
}

export default defineConfig({
  site: process.env.SITE_URL,
  redirects: redirecciones(),
  integrations: [
    starlight({
      title: "GUFA",
      description: t("sitio.descripcion"),
      defaultLocale: "root",
      locales: { root: { label: "Español", lang: "es" } },
      sidebar: barraLateral(leidas),
      customCss: ["./src/styles/gufa.css"],
      pagefind: false,
    }),
  ],
  vite: {
    // En desarrollo (`npm run dev -w site`) la API corre aparte en :3000.
    server: { proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" } },
  },
});
