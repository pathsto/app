// @ts-check
import { defineConfig } from "astro/config";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { carreras as configuradas, bases as basesConfiguradas, cursos, faltaCarrera, faltaBase, faltaCapsulas, esBorrador, RESERVADAS, renombres } from "../tools/carrera.mjs";
import { enOrden } from "../tools/capsulas.mjs";
import { idiomasDe } from "../tools/idiomas.mjs";
import { planDeCurso, rutaPlan } from "../tools/formato.mjs";
import { RUTA_CACHE } from "../tools/wikipedia.mjs";
import { tramoDeAntes } from "../deploy/sitio.mjs";

// Los caminos y las bases de tramos comunes salen de caminos.json (o de CAMINOS / CARRERAS / CONTENT_DIR y BASES).
// La app no tiene ninguno escrito en el código. Adentro del código los caminos se siguen llamando «carreras» y los tramos
// «materias» (tools/formato.mjs).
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
// Los cursos en cápsulas (docs/capsulas.md): uno de carreras.json que no está es un error, como una carrera.
const listaCapsulas = cursos();
for (const { dir, repo } of listaCapsulas) {
  const falta = faltaCapsulas(dir, repo);
  if (falta) throw new Error(falta);
}

process.env.GUFA_CARRERAS = JSON.stringify(lista.map((c) => c.dir)); // las páginas (src/lib/contenido.ts) leen las rutas de acá
process.env.GUFA_CON_NIVELES = JSON.stringify(lista.filter((c) => c.niveles).map((c) => c.dir)); // los que tienen los niveles prendidos (docs/formato.md)
process.env.GUFA_BASES = JSON.stringify(listaBases.map((b) => b.dir));
process.env.GUFA_REPOS = JSON.stringify([...lista, ...listaBases, ...listaCapsulas].filter((x) => x.repo).map(({ dir, repo }) => ({ dir, repo }))); // los de carreras.json, para el pie
process.env.GUFA_RENOMBRES = JSON.stringify([...renombres()]); // los nombres de antes de los repos → los de ahora ("antes" en caminos.json)
process.env.GUFA_WIKIPEDIA_CACHE = RUTA_CACHE; // la caché de las palabras clave: site/wikipedia.json o WIKIPEDIA_CACHE (src/components/Md.astro)

const leerJson = (/** @type {string} */ ruta) => JSON.parse(readFileSync(ruta, "utf8"));

// Idiomas: los dice cada camino (camino.json → idiomas; si no, es y en). El primero es el original y va en la raíz;
// los demás, en /<idioma>/. El sitio tiene los idiomas de todas sus carreras. Sumar un idioma es sumarlo ahí y traducir
// los archivos; la interfaz usa src/textos/<idioma>.json si existe, y si no, castellano.
// Las bases dicen los suyos igual, en base.json; su original tiene que ser el mismo que el de las carreras.
const porCarrera = lista.map(({ dir }) => idiomasDe(leerJson(rutaPlan(dir))));
const ORIGINAL = porCarrera[0]?.[0] ?? "es";
for (const [i, ids] of porCarrera.entries())
  if (ids[0] !== ORIGINAL) throw new Error(`${lista[i].dir}: el original está en ${ids[0]} y el de las otras carreras en ${ORIGINAL}`);
for (const { dir } of listaBases) {
  const original = idiomasDe(leerJson(`${dir}/base.json`))[0];
  if (original !== ORIGINAL) throw new Error(`${dir}: el original de las materias comunes está en ${original} y el de las carreras en ${ORIGINAL}`);
}
const planes = listaCapsulas.map(({ dir }) => leerJson(`${dir}/${planDeCurso(dir)}`));
process.env.GUFA_CAPSULAS = JSON.stringify(listaCapsulas.map((entrada, i) => {
  const { dir, atajo } = entrada;
  // Sin índice común ni atajo.json, las propias cápsulas indican si el atajo sigue en borrador.
  const borrador = esBorrador(entrada, planes[i]) ?? enOrden(planes[i], dir).some((c) => !c.dir || leerJson(`${c.dir}/capsula.json`).estado !== "publicada");
  return { dir, atajo, borrador };
}));
const porCurso = planes.map((plan) => idiomasDe(plan));
for (const [i, ids] of porCurso.entries())
  if (ids[0] !== ORIGINAL) throw new Error(`${listaCapsulas[i].dir}: el original del curso está en ${ids[0]} y el de las carreras en ${ORIGINAL}`);
const IDIOMAS = [...new Set([ORIGINAL, ...porCarrera.flat(), ...porCurso.flat()])];
process.env.GUFA_IDIOMAS = JSON.stringify(IDIOMAS);

const { carreras, materias, numero, url } = await import("./src/lib/contenido.ts");
const leidas = carreras().map((carrera) => ({ carrera, materias: materias(carrera) }));
for (const { carrera } of leidas) {
  if (RESERVADAS.includes(carrera.id)) throw new Error(`la carrera ${carrera.id} usa una dirección de la app`);
  if (IDIOMAS.includes(carrera.id)) throw new Error(`la carrera ${carrera.id} usa el código de un idioma: chocaría con /${carrera.id}/`);
}

// Las direcciones de antes siguen andando, como redirecciones armadas con el sitio (sin servidor):
// - las de antes de que hubiera varias carreras (/materias/…, /correlatividades/) llevan al primer camino que tiene ese tramo;
// - las de antes de que «materia» pasara a «tramo» (/<camino>/materias/<tramo>/…, y /en/… igual) llevan a /<camino>/tramos/<tramo>/…;
// - las de las cuentas, que ya no existen (/entrar/ y /cuenta/, y /en/… igual), llevan a /mi-avance/.
function redirecciones() {
  /** @type {Record<string, string>} */
  const r = {};
  for (const idioma of IDIOMAS) {
    const pre = idioma === ORIGINAL ? "" : `/${idioma}`;
    for (const vieja of ["entrar", "cuenta"]) r[`${pre}/${vieja}`] = `${pre}/mi-avance/`;
  }
  if (leidas[0]) r["/correlatividades"] = url(leidas[0].carrera, "correlatividades");
  /** Las páginas de un tramo, como partes de su dirección después de /<camino>/tramos/<tramo>/. */
  const paginas = (/** @type {any} */ m) => [
    [],
    ...m.clases.filter((/** @type {any} */ x) => x.carpeta).map((/** @type {any} */ c) => [numero(c)]),
    ...(m.desafios ?? []).filter((/** @type {any} */ x) => x.carpeta).map((/** @type {any} */ d) => ["desafios", String(d.numero).padStart(2, "0")]),
    ...(m.evaluacion ? [["evaluarte"]] : []),
    ...(m.evaluacion?.verdadero_falso ? [["evaluacion"]] : []),
  ];
  for (const { carrera, materias: ms } of leidas) {
    for (const m of ms) {
      for (const partes of paginas(m)) {
        const viejo = ["", "materias", m.id, ...partes].join("/");
        if (!r[viejo] && partes[0] !== "evaluarte" && partes[0] !== "evaluacion") r[viejo] = url(carrera, "tramos", m.id, ...partes);
        for (const idioma of IDIOMAS) {
          const pre = idioma === ORIGINAL ? "" : `/${idioma}`;
          r[`${pre}/${carrera.id}/materias/${[m.id, ...partes].join("/")}`] = pre + url(carrera, "tramos", m.id, ...partes);
        }
      }
    }
  }
  return r;
}

// Las páginas de las redirecciones: Astro arma un meta refresh, que pierde el #paso y la query de la dirección vieja. Acá
// se reescriben con un script que los agrega (location.replace), y el meta refresh queda de respaldo sin JS. Se escribe
// también _redirects con un 301 por dirección, menos las que ya redirige el Worker (deploy/sitio.mjs): Workers acepta 2.000.
const escaparHtml = (/** @type {string} */ x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** @param {string} nueva */
export function paginaDeRedireccion(nueva) {
  const h = escaparHtml(nueva);
  return `<!doctype html><meta charset="utf-8"><title>${h}</title><meta name="robots" content="noindex"><link rel="canonical" href="${h}"><script>location.replace(${JSON.stringify(nueva).replace(/</g, "\\u003c")} + location.search + location.hash)</script><meta http-equiv="refresh" content="0;url=${h}"><a href="${h}">${h}</a>\n`;
}
/** @returns {import("astro").AstroIntegration} */
function redireccionesConHash() {
  return {
    name: "gufa-redirecciones",
    hooks: {
      "astro:build:done": ({ dir }) => {
        const r = Object.entries(redirecciones());
        for (const [vieja, nueva] of r) {
          const archivo = new URL(`.${vieja}/index.html`, dir);
          if (existsSync(archivo)) writeFileSync(archivo, paginaDeRedireccion(nueva));
        }
        const lineas = r.filter(([vieja, nueva]) => tramoDeAntes(vieja) !== nueva).flatMap(([vieja, nueva]) => [`${vieja} ${nueva} 301`, `${vieja}/ ${nueva} 301`]);
        writeFileSync(new URL("_redirects", dir), `# Las direcciones de antes (docs/formato.md), armadas por astro.config.mjs.\n${lineas.join("\n")}\n`);
      },
    },
  };
}

// El mapa del sitio para los buscadores (sitemap.xml), solo si se conoce la dirección del sitio (SITE_URL): todas las
// páginas armadas menos las redirecciones de las direcciones viejas, la de error y las soluciones (van con noindex).
/** @returns {import("astro").AstroIntegration} */
function mapaDelSitio() {
  return {
    name: "gufa-mapa-del-sitio",
    hooks: {
      "astro:build:done": ({ dir, pages }) => {
        const site = process.env.SITE_URL;
        if (!site) return;
        const viejas = new Set(Object.keys(redirecciones()).map((r) => r.replace(/^\//, "") + "/"));
        const rutas = pages.map((p) => p.pathname).filter((r) => r !== "404/" && !viejas.has(r) && !/\/solucion\/[^/]+\/$/.test(r));
        const urls = rutas.map((r) => `<url><loc>${new URL(r, site).href}</loc></url>`).join("");
        writeFileSync(new URL("sitemap.xml", dir), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`);
      },
    },
  };
}

export default defineConfig({
  site: process.env.SITE_URL,
  redirects: redirecciones(),
  // Las direcciones terminan en / (/<carrera>/), como siempre.
  trailingSlash: "ignore",
  integrations: [mapaDelSitio(), redireccionesConHash()],
  vite: {
    // Los scripts y las hojas de estilo van siempre en su archivo, nunca copiados dentro de cada página: el navegador los
    // baja una vez y los guarda en caché (Astro copia en la página los de menos de 4 KB). Lo demás, como siempre.
    build: { assetsInlineLimit: (/** @type {string} */ archivo) => (/\.(js|css)$/.test(archivo) ? false : undefined) },
    // En desarrollo (`npm run dev -w site`) la API es la del Worker, levantado aparte con `npm run local` en :8787.
    server: { proxy: { "/api": process.env.API_URL ?? "http://localhost:8787" } },
  },
});
