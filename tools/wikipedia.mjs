// Palabras clave con su definición de Wikipedia. Quien escribe una clase enlaza la palabra a su artículo con un link
// común de Markdown, que en GitHub se lee como cualquier link:
//
//   El comando cuenta los [saltos de línea](https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea) de un archivo.
//
// En el original, Wikipedia en castellano; en lectura.en.md, en inglés (en.wikipedia.org). El sitio muestra la palabra
// resaltada y, al tocarla, el resumen del artículo con su atribución y licencia (site/src/lib/wikipedia.ts).
//
// Los resúmenes se traen al validar (el build valida antes de armar el sitio) con la API REST de Wikipedia
// (page/summary) y quedan en site/wikipedia.json, que va en el repo: solo se pide lo que falta en la caché, y nada se
// pide cuando alguien lee. Si un artículo no existe, o es una desambiguación, el validador avisa y el sitio muestra un
// link común. Sin red (o con WIKIPEDIA=no) no se pide nada: lo que no esté en la caché también queda como link común.
//
// Uso: node tools/wikipedia.mjs [--renovar] [carpeta…]   trae lo que falta (con --renovar, todo de nuevo) de las
//      carpetas dadas, o de cada base y carrera de carreras.json.
import { conTodoALaVista } from "./marcas.mjs";
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import { idiomasDe } from "./idiomas.mjs";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// La caché: site/wikipedia.json, o la que diga WIKIPEDIA_CACHE (desde la raíz de este repo). La usa la prueba de sumar una
// carrera (tools/fixtures/sumar-carrera/wikipedia.json), para no pedir nada a Wikipedia ni tocar la caché del sitio.
export const RUTA_CACHE = resolve(raiz, process.env.WIKIPEDIA_CACHE || join("site", "wikipedia.json"));

// Un User-Agent del proyecto, como pide Wikipedia a los clientes automáticos, sin datos de ninguna persona.
export const USER_AGENT = "PathsTo/1.0 (https://github.com/pathsto/app; validador del sitio)";

export const LICENCIA = { nombre: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" };

/** https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea#Historia → { idioma: "es", titulo: "Nueva_línea", clave: "es:Nueva_línea" }; otro link → null. */
export function articuloDeUrl(href) {
  const m = /^https?:\/\/([a-z][a-z-]{1,11})(?:\.m)?\.wikipedia\.org\/wiki\/([^?#]+)/i.exec(href ?? "");
  if (!m) return null;
  let titulo;
  try {
    titulo = decodeURIComponent(m[2]);
  } catch {
    return null;
  }
  titulo = titulo.replace(/ /g, "_");
  if (!titulo || /^(Especial|Special|Archivo|File|Categoría|Category|Wikipedia|Ayuda|Help|Plantilla|Template):/i.test(titulo)) return null;
  const idioma = m[1].toLowerCase();
  return { idioma, titulo, clave: `${idioma}:${titulo}` };
}

const entidades = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const desescapar = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => entidades[e]);
const textoPlano = (html) => desescapar(html.replace(/<[^>]+>/g, "")).trim();

/** Regex de un <a href="…">…</a> como lo escribe marked. */
export const RE_ENLACE = /<a href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g;

/** Los links a Wikipedia de un HTML que son palabras clave: los que tienen texto propio (un link pelado, con la dirección como texto, queda como link). */
export function enlacesWikipedia(html) {
  const enlaces = [];
  for (const [, href, , dentro] of html.matchAll(RE_ENLACE)) {
    const articulo = articuloDeUrl(desescapar(href));
    const texto = textoPlano(dentro);
    if (!articulo || !texto || texto === desescapar(href)) continue;
    enlaces.push({ ...articulo, texto });
  }
  return enlaces;
}

/** Los links a Wikipedia de un Markdown (lo convierte como el sitio, así cuentan también los links por referencia). */
export function enlacesDeMarkdown(md) {
  return enlacesWikipedia(marked.parse(md.replace(/^---\n[\s\S]*?\n---\n/, ""), { async: false }));
}

/** El idioma de un Markdown: lectura.en.md → en; lectura.md → el original. */
export function idiomaDeArchivo(nombre, idiomas) {
  return idiomas.slice(1).find((i) => nombre.endsWith(`.${i}.md`)) ?? idiomas[0];
}

function markdowns(dir, lista = []) {
  for (const n of readdirSync(dir)) {
    if (n.startsWith(".") || n === "node_modules") continue;
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) markdowns(ruta, lista);
    else if (n.endsWith(".md")) lista.push(ruta);
  }
  return lista;
}

/** Los links a Wikipedia de una carrera, una base o un curso en cápsulas: [{ archivo, idioma (el del archivo), titulo, clave, texto, avisos }]. */
export function enlacesDeContenido(dir) {
  const raizJson = ["camino.json", "carrera.json", "base.json", "atajo.json", "capsulas.json"].map((n) => join(dir, n)).find(existsSync);
  const idiomas = idiomasDe(raizJson ? JSON.parse(readFileSync(raizJson, "utf8")) : null);
  const enlaces = [];
  const avisos = [];
  for (const archivo of markdowns(dir)) {
    const enArchivo = idiomaDeArchivo(archivo, idiomas);
    for (const e of enlacesDeMarkdown(conTodoALaVista(readFileSync(archivo, "utf8")))) {
      enlaces.push({ archivo, ...e });
      if (e.idioma !== enArchivo)
        avisos.push(`${archivo}: «${e.texto}» enlaza a Wikipedia en ${e.idioma} y el archivo está en ${enArchivo}; usá ${enArchivo}.wikipedia.org (en la traducción, el artículo en su idioma)`);
    }
  }
  return { enlaces, avisos };
}

export function leerCache(ruta = RUTA_CACHE) {
  if (!existsSync(ruta)) return {};
  return JSON.parse(readFileSync(ruta, "utf8"));
}

/** Con las claves en orden, para que el diff de la caché muestre solo lo nuevo. */
export function guardarCache(cache, ruta = RUTA_CACHE) {
  const ordenada = Object.fromEntries(Object.keys(cache).sort().map((k) => [k, cache[k]]));
  writeFileSync(ruta, `${JSON.stringify(ordenada, null, 2)}\n`);
}

/** De la respuesta de page/summary, lo que guarda la caché y muestra el sitio. */
export function entradaDeResumen(r, hoy = new Date().toISOString().slice(0, 10)) {
  return {
    titulo: r.title,
    extracto: r.extract,
    url: r.content_urls?.desktop?.page ?? `https://${r.lang}.wikipedia.org/wiki/${encodeURIComponent(r.titles?.canonical ?? r.title)}`,
    idioma: r.lang,
    revision: r.revision,
    consultado: hoy,
  };
}

/** Pide el resumen de un artículo: { estado: "ok", entrada } | { estado: "no-existe" } | { estado: "desambiguacion" } | { estado: "sin-resumen" } | { estado: "error", detalle }. */
export async function traerResumen({ idioma, titulo }, pedir = fetch) {
  const url = `https://${idioma}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titulo)}`;
  let r;
  try {
    r = await pedir(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, redirect: "follow", signal: AbortSignal.timeout(15000) });
  } catch (e) {
    return { estado: "error", detalle: e?.message ?? String(e) };
  }
  if (r.status === 404) return { estado: "no-existe" };
  if (!r.ok) return { estado: "error", detalle: `respondió ${r.status}` };
  const datos = await r.json();
  if (datos.type === "disambiguation") return { estado: "desambiguacion" };
  if (!datos.extract?.trim()) return { estado: "sin-resumen" };
  return { estado: "ok", entrada: entradaDeResumen(datos) };
}

/**
 * Revisa los links a Wikipedia de unas carpetas: completa la caché con lo que falta y devuelve los avisos.
 * Con renovar, vuelve a pedir todos. Con red: false no pide nada. La caché la guarda solo si cambió.
 */
export async function revisarWikipedia(dirs, { pedir = fetch, red = process.env.WIKIPEDIA !== "no", renovar = false, rutaCache = RUTA_CACHE } = {}) {
  const cache = leerCache(rutaCache);
  const avisos = [];
  const porClave = new Map();
  for (const dir of dirs) {
    const { enlaces, avisos: a } = enlacesDeContenido(dir);
    avisos.push(...a);
    for (const e of enlaces) porClave.set(e.clave, [...(porClave.get(e.clave) ?? []), e]);
  }
  let cambio = false;
  let sinRed = 0;
  for (const [clave, usos] of porClave) {
    if (cache[clave] && !renovar) continue;
    if (!red) {
      sinRed++;
      continue;
    }
    const donde = [...new Set(usos.map((u) => u.archivo))].join(", ");
    const url = `https://${usos[0].idioma}.wikipedia.org/wiki/${usos[0].titulo}`;
    const r = await traerResumen(usos[0], pedir);
    if (r.estado === "ok") {
      cache[clave] = r.entrada;
      cambio = true;
    } else if (r.estado === "no-existe") avisos.push(`${donde}: el artículo de Wikipedia ${url} no existe; el sitio lo muestra como link común`);
    else if (r.estado === "desambiguacion") avisos.push(`${donde}: ${url} es una página de desambiguación; enlazá el artículo preciso`);
    else if (r.estado === "sin-resumen") avisos.push(`${donde}: ${url} no tiene resumen; el sitio lo muestra como link común`);
    else avisos.push(`${donde}: no se pudo consultar ${url} (${r.detalle}); si no está en la caché, el sitio lo muestra como link común`);
    if (r.estado !== "ok" && r.estado !== "error" && cache[clave]) {
      delete cache[clave];
      cambio = true;
    }
  }
  if (sinRed) avisos.push(`${sinRed} artículo(s) de Wikipedia no están en la caché y no se consultaron (sin red o WIKIPEDIA=no): el sitio los muestra como link común`);
  if (cambio) guardarCache(cache, rutaCache);
  return { avisos, articulos: porClave.size };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { carreras, bases } = await import("./carrera.mjs");
  const args = process.argv.slice(2);
  const renovar = args.includes("--renovar");
  const carpetas = args.filter((a) => !a.startsWith("--")).map((a) => resolve(a));
  const dirs = carpetas.length ? carpetas : [...bases(), ...carreras()].map((x) => x.dir).filter(existsSync);
  const { avisos, articulos } = await revisarWikipedia(dirs, { renovar });
  for (const a of avisos) console.warn(`aviso: ${a}`);
  console.log(`${articulos} artículo(s) de Wikipedia enlazados; la caché está en ${relative(process.cwd(), RUTA_CACHE)}.`);
}
