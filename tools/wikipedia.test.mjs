// Palabras clave de Wikipedia: los links, la caché, el validador y la ficha del sitio. Sin red: Wikipedia se reemplaza por una función.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { articuloDeUrl, enlacesDeMarkdown, enlacesDeContenido, revisarWikipedia, traerResumen, USER_AGENT, leerCache, RUTA_CACHE } from "./wikipedia.mjs";
import { palabrasClave } from "../site/src/lib/wikipedia.ts";

test("articuloDeUrl reconoce artículos de cualquier Wikipedia y deja afuera lo demás", () => {
  assert.deepEqual(articuloDeUrl("https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea#Historia"), { idioma: "es", titulo: "Nueva_línea", clave: "es:Nueva_línea" });
  assert.deepEqual(articuloDeUrl("https://en.m.wikipedia.org/wiki/Newline"), { idioma: "en", titulo: "Newline", clave: "en:Newline" });
  assert.equal(articuloDeUrl("https://es.wikipedia.org/wiki/Especial:Buscar"), null);
  assert.equal(articuloDeUrl("https://es.wiktionary.org/wiki/hola"), null);
  assert.equal(articuloDeUrl("https://ejemplo.invalid/wiki/x"), null);
});

test("enlacesDeMarkdown toma los links con texto, también por referencia, y no los pelados", () => {
  const md = `---\noriginal: abc\n---\nUn [salto](https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea) y un [byte][b].\n\nPelado: https://es.wikipedia.org/wiki/Bit y <https://es.wikipedia.org/wiki/Bit>.\n\n[b]: https://es.wikipedia.org/wiki/Byte\n`;
  assert.deepEqual(
    enlacesDeMarkdown(md).map((e) => [e.clave, e.texto]),
    [["es:Nueva_línea", "salto"], ["es:Byte", "byte"]],
  );
});

const resumen = (titulo, lang = "es", extra = {}) => ({
  type: "standard",
  title: titulo,
  lang,
  revision: "1",
  extract: `${titulo} es una cosa.`,
  content_urls: { desktop: { page: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(titulo.replace(/ /g, "_"))}` } },
  ...extra,
});

/** Una Wikipedia de mentira: devuelve lo que diga paginas por título, o 404. Anota cada pedido. */
function wikipediaFalsa(paginas) {
  const pedidos = [];
  const pedir = async (url, opciones) => {
    pedidos.push({ url, opciones });
    const titulo = decodeURIComponent(url.split("/page/summary/")[1]);
    const p = paginas[titulo];
    return p ? { ok: true, status: 200, json: async () => p } : { ok: false, status: 404, json: async () => ({}) };
  };
  return { pedir, pedidos };
}

function carreraConLinks(es, en) {
  const dir = mkdtempSync(join(tmpdir(), "gufa-wiki-"));
  writeFileSync(join(dir, "carrera.json"), JSON.stringify({ id: "prueba", idiomas: ["es", "en"] }));
  const clase = join(dir, "materias", "m", "clases", "01-x");
  mkdirSync(clase, { recursive: true });
  writeFileSync(join(clase, "lectura.md"), es);
  if (en) writeFileSync(join(clase, "lectura.en.md"), en);
  return dir;
}

test("traerResumen manda un User-Agent del proyecto, sin datos de nadie, y distingue lo que no sirve", async () => {
  const { pedir, pedidos } = wikipediaFalsa({ Mercurio: resumen("Mercurio", "es", { type: "disambiguation" }), Vacio: resumen("Vacio", "es", { extract: "" }), Bit: resumen("Bit") });
  assert.equal((await traerResumen({ idioma: "es", titulo: "Bit" }, pedir)).estado, "ok");
  assert.equal((await traerResumen({ idioma: "es", titulo: "Mercurio" }, pedir)).estado, "desambiguacion");
  assert.equal((await traerResumen({ idioma: "es", titulo: "Vacio" }, pedir)).estado, "sin-resumen");
  assert.equal((await traerResumen({ idioma: "es", titulo: "No_existe" }, pedir)).estado, "no-existe");
  const error = await traerResumen({ idioma: "es", titulo: "Bit" }, async () => { throw new Error("sin red"); });
  assert.deepEqual(error, { estado: "error", detalle: "sin red" });
  assert.equal(pedidos[0].url, "https://es.wikipedia.org/api/rest_v1/page/summary/Bit");
  assert.equal(pedidos[0].opciones.headers["User-Agent"], USER_AGENT);
  assert.doesNotMatch(USER_AGENT, /@/);
});

test("revisarWikipedia trae a la caché solo lo que falta y avisa si un artículo no existe", async () => {
  const dir = carreraConLinks(
    "Un [bit](https://es.wikipedia.org/wiki/Bit), otro [bit](https://es.wikipedia.org/wiki/Bit) y algo [inventado](https://es.wikipedia.org/wiki/No_existe_gufa).\n",
    "---\noriginal: x\n---\nA [bit](https://en.wikipedia.org/wiki/Bit).\n",
  );
  const rutaCache = join(dir, "wikipedia.json");
  const { pedir, pedidos } = wikipediaFalsa({ Bit: resumen("Bit") });
  const { avisos, articulos } = await revisarWikipedia([dir], { pedir, rutaCache });
  assert.equal(articulos, 3);
  assert.equal(pedidos.length, 3, "un pedido por artículo, aunque se enlace dos veces");
  assert.ok(avisos.some((a) => a.includes("https://es.wikipedia.org/wiki/No_existe_gufa no existe")), avisos.join("\n"));
  const cache = leerCache(rutaCache);
  assert.deepEqual(Object.keys(cache).sort(), ["en:Bit", "es:Bit"]);
  assert.equal(cache["es:Bit"].extracto, "Bit es una cosa.");
  assert.equal(cache["es:Bit"].url, "https://es.wikipedia.org/wiki/Bit");

  // La segunda vez no pide lo que ya está; vuelve a preguntar por el que no existía.
  const segunda = wikipediaFalsa({ Bit: resumen("Bit") });
  await revisarWikipedia([dir], { pedir: segunda.pedir, rutaCache });
  assert.deepEqual(segunda.pedidos.map((p) => p.url), ["https://es.wikipedia.org/api/rest_v1/page/summary/No_existe_gufa"]);

  // Sin red no pide nada y avisa lo que no está en la caché.
  const sinRed = wikipediaFalsa({});
  const r = await revisarWikipedia([dir], { pedir: sinRed.pedir, rutaCache, red: false });
  assert.equal(sinRed.pedidos.length, 0);
  assert.ok(r.avisos.some((a) => a.startsWith("1 artículo(s) de Wikipedia no están en la caché")));
});

test("revisarWikipedia saca de la caché un artículo que dejó de existir al renovar", async () => {
  const dir = carreraConLinks("Un [bit](https://es.wikipedia.org/wiki/Bit).\n");
  const rutaCache = join(dir, "wikipedia.json");
  await revisarWikipedia([dir], { pedir: wikipediaFalsa({ Bit: resumen("Bit") }).pedir, rutaCache });
  assert.ok(leerCache(rutaCache)["es:Bit"]);
  await revisarWikipedia([dir], { pedir: wikipediaFalsa({}).pedir, rutaCache, renovar: true });
  assert.equal(leerCache(rutaCache)["es:Bit"], undefined);
});

test("avisa si un link no está en la Wikipedia del idioma del archivo", () => {
  const dir = carreraConLinks("Un [bit](https://en.wikipedia.org/wiki/Bit).\n", "---\noriginal: x\n---\nA [bit](https://es.wikipedia.org/wiki/Bit).\n");
  const { avisos } = enlacesDeContenido(dir);
  assert.equal(avisos.length, 2);
  assert.match(avisos[0], /lectura\.en\.md: «bit» enlaza a Wikipedia en es y el archivo está en en/);
  assert.match(avisos[1], /lectura\.md: «bit» enlaza a Wikipedia en en y el archivo está en es/);
});

test("la carrera de ejemplo tiene sus artículos en la caché del repo, en cada idioma", () => {
  const { enlaces, avisos } = enlacesDeContenido(new URL("./ejemplo", import.meta.url).pathname);
  assert.deepEqual(avisos, []);
  const cache = leerCache(RUTA_CACHE);
  // contar/01 y contar/03 enlazan los mismos dos artículos.
  assert.deepEqual([...new Set(enlaces.map((e) => e.clave))].sort(), ["en:Newline", "es:Nueva_línea"]);
  for (const e of enlaces) assert.ok(cache[e.clave]?.extracto, `falta ${e.clave} en site/wikipedia.json`);
});

const textos = { cerrar: "Cerrar", fuente: "Resumen del artículo {articulo} de Wikipedia, con licencia {licencia}.", leer: "Leer el artículo completo" };
const cache = { "es:Nueva_línea": { titulo: "Nueva línea", extracto: "Un carácter <especial> & más.", url: "https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea", idioma: "es" } };

test("palabrasClave cambia el link por la palabra y su ficha con resumen, atribución, licencia y link", () => {
  const html = palabrasClave('<p>Cuenta los <a href="https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea">saltos de <em>línea</em></a>.</p>', cache, textos, "es");
  const id = html.match(/popovertarget="(wiki-[a-z0-9]+-1)"/)[1];
  assert.match(html, new RegExp(`<button type="button" class="gufa-wiki" popovertarget="${id}" aria-haspopup="dialog">saltos de <em>línea</em></button>`));
  assert.match(html, new RegExp(`<span id="${id}" popover class="gufa-wiki-ficha not-content" role="dialog" aria-labelledby="${id}-t" lang="es">`));
  assert.match(html, /Un carácter &lt;especial&gt; &amp; más\./, "el resumen va escapado");
  assert.match(html, /popovertargetaction="hide" aria-label="Cerrar"/);
  assert.match(html, /<a class="gufa-wiki-leer" href="https:\/\/es\.wikipedia\.org\/wiki\/Nueva_l%C3%ADnea" hreflang="es">Leer el artículo completo<\/a>/);
  assert.match(html, /Resumen del artículo <a href="https:\/\/es\.wikipedia\.org\/wiki\/Nueva_l%C3%ADnea" hreflang="es">«<span lang="es">Nueva línea<\/span>»<\/a> de Wikipedia, con licencia <a href="https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\/" rel="license">CC BY-SA 4\.0<\/a>\./);
  assert.doesNotMatch(html.slice(html.indexOf("<button")), /<(p|div)[\s>]/, "dentro de un párrafo solo hay contenido en línea");
});

test("palabrasClave deja como link común lo que no está en la caché, los links pelados y los otros links", () => {
  const html = '<p><a href="https://es.wikipedia.org/wiki/Byte">byte</a> <a href="https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea">https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea</a> <a href="https://ejemplo.invalid">otro</a></p>';
  assert.equal(palabrasClave(html, cache, textos, "es"), html);
});

test("palabrasClave da ids distintos a cada palabra y los mismos en cada build", () => {
  const html = '<a href="https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea">uno</a> y <a href="https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea">dos</a>';
  const a = palabrasClave(html, cache, textos, "en");
  assert.equal(new Set([...a.matchAll(/ id="(wiki-[a-z0-9]+-[0-9]+)"/g)].map((m) => m[1])).size, 2);
  assert.equal(a, palabrasClave(html, cache, textos, "en"));
  assert.match(a, /role="dialog" aria-labelledby="[^"]+" lang="en">/, "los textos de la ficha van en el idioma de la página");
});

test("el validador revisa los links a Wikipedia sin pedir nada con WIKIPEDIA=no", async () => {
  const { spawnSync } = await import("node:child_process");
  const dir = mkdtempSync(join(tmpdir(), "gufa-wiki-"));
  cpSync(new URL("./ejemplo", import.meta.url).pathname, dir, { recursive: true });
  const lectura = join(dir, "materias/contar/clases/01-contar-renglones/lectura.md");
  writeFileSync(lectura, `${readFileSync(lectura, "utf8")}\nUn [término](https://en.wikipedia.org/wiki/Newline) en otro idioma.\n`);
  const antes = existsSync(RUTA_CACHE) ? readFileSync(RUTA_CACHE, "utf8") : null;
  const r = spawnSync(process.execPath, [new URL("./validar.mjs", import.meta.url).pathname, dir], { encoding: "utf8", env: { ...process.env, WIKIPEDIA: "no", BASES: new URL("./ejemplo-base", import.meta.url).pathname } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /«término» enlaza a Wikipedia en en y el archivo está en es/);
  assert.equal(antes === null ? null : readFileSync(RUTA_CACHE, "utf8"), antes, "sin cambios en la caché");
});
