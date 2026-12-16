// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { readFileSync, readdirSync } from "node:fs";
import { carreras as configuradas, bases as basesConfiguradas, faltaCarrera, faltaBase, RESERVADAS } from "../tools/carrera.mjs";
import { idiomasDe, autonimo } from "../tools/idiomas.mjs";
import { RUTA_CACHE } from "../tools/wikipedia.mjs";

// Las carreras y las bases de materias comunes salen de carreras.json (o de CARRERAS / CONTENT_DIR y BASES).
// La app no tiene ninguna escrita en el código.
const lista = configuradas();
for (const { dir, repo } of lista) {
  const falta = faltaCarrera(dir, repo);
  if (falta) throw new Error(falta);
}
// Una base que no está se saltea con un aviso: si una carrera usa sus materias, el validador (prebuild) ya falló.
const listaBases = basesConfiguradas().filter(({ dir, repo }) => {
  const falta = faltaBase(dir, repo);
  if (falta) console.warn(`aviso: ${falta}`);
  return !falta;
});
process.env.GUFA_CARRERAS = JSON.stringify(lista.map((c) => c.dir)); // las páginas (src/lib/contenido.ts) leen las rutas de acá
process.env.GUFA_BASES = JSON.stringify(listaBases.map((b) => b.dir));
process.env.GUFA_REPOS = JSON.stringify([...lista, ...listaBases].filter((x) => x.repo).map(({ dir, repo }) => ({ dir, repo }))); // los de carreras.json, para el pie
process.env.GUFA_WIKIPEDIA_CACHE = RUTA_CACHE; // la caché de las palabras clave: site/wikipedia.json o WIKIPEDIA_CACHE (src/components/Md.astro)

const leerJson = (/** @type {string} */ ruta) => JSON.parse(readFileSync(ruta, "utf8"));

// Idiomas: los dice cada carrera (carrera.json → idiomas; si no, es y en). El primero es el original y va en la raíz;
// los demás, en /<idioma>/. El sitio tiene los idiomas de todas sus carreras. Sumar un idioma es sumarlo ahí y traducir
// los archivos; la interfaz usa src/textos/<idioma>.json si existe, y si no, castellano.
// Las bases dicen los suyos igual, en base.json; su original tiene que ser el mismo que el de las carreras.
const porCarrera = lista.map(({ dir }) => idiomasDe(leerJson(`${dir}/carrera.json`)));
const ORIGINAL = porCarrera[0]?.[0] ?? "es";
for (const [i, ids] of porCarrera.entries())
  if (ids[0] !== ORIGINAL) throw new Error(`${lista[i].dir}: el original está en ${ids[0]} y el de las otras carreras en ${ORIGINAL}`);
for (const { dir } of listaBases) {
  const original = idiomasDe(leerJson(`${dir}/base.json`))[0];
  if (original !== ORIGINAL) throw new Error(`${dir}: el original de las materias comunes está en ${original} y el de las carreras en ${ORIGINAL}`);
}
const IDIOMAS = [...new Set([ORIGINAL, ...porCarrera.flat()])];
const TRADUCCIONES = IDIOMAS.slice(1);
process.env.GUFA_IDIOMAS = JSON.stringify(IDIOMAS);

const { carreras, materias, numero, url } = await import("./src/lib/contenido.ts");
const { barraLateral } = await import("./src/lib/barra.ts");
const { crearTraductor } = await import("./src/lib/traductor.ts");

// Los textos de la interfaz, leídos del disco (textos.ts usa import.meta.glob, que es de Vite y no corre acá).
const dirTextos = new URL("./src/textos/", import.meta.url);
/** @type {Record<string, any>} */
const diccionarios = Object.fromEntries(readdirSync(dirTextos).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), leerJson(new URL(f, dirTextos).pathname)]));
const tDe = (/** @type {string} */ idioma) => crearTraductor(idioma, diccionarios[idioma] ?? {}, diccionarios.es);
const t = tDe(ORIGINAL);

const leidas = carreras().map((carrera) => ({ carrera, materias: materias(carrera) }));
for (const { carrera } of leidas) {
  if (RESERVADAS.includes(carrera.id)) throw new Error(`la carrera ${carrera.id} usa una dirección de la app`);
  if (IDIOMAS.includes(carrera.id)) throw new Error(`la carrera ${carrera.id} usa el código de un idioma: chocaría con /${carrera.id}/`);
}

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
      locales: {
        root: { label: autonimo(ORIGINAL), lang: ORIGINAL },
        ...Object.fromEntries(TRADUCCIONES.map((i) => [i, { label: autonimo(i), lang: i }])),
      },
      sidebar: barraLateral(IDIOMAS, (idioma) => carreras(idioma).map((carrera) => ({ carrera, materias: materias(carrera, idioma) })), tDe),
      // En el lugar del buscador (pagefind está apagado), el enlace a Mi avance y los idiomas como links cortos, visibles también en celu.
      // La portada usa este mismo encabezado; su hero lo arma la página (ver src/components/Hero.astro).
      // El pie del sitio va debajo del contenido de cada página, fuera de <main> (ver src/components/ContenidoConPie.astro).
      components: { Search: "./src/components/Encabezado.astro", Hero: "./src/components/Hero.astro", TwoColumnContent: "./src/components/ContenidoConPie.astro" },
      customCss: ["./src/styles/gufa.css"],
      pagefind: false,
    }),
  ],
  vite: {
    // En desarrollo (`npm run dev -w site`) la API corre aparte en :3000.
    server: { proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" } },
  },
});
