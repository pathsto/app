// Palabras clave con su definición de Wikipedia: un link de Markdown a un artículo de Wikipedia se muestra como la palabra
// resaltada, y al tocarla (o con Enter o Espacio) se abre una ficha con el resumen del artículo, la atribución, la licencia
// y el link al artículo. La ficha es un popover nativo del navegador: se cierra con Escape, tocando afuera o con su botón,
// sin JavaScript propio. Los resúmenes salen de la caché que arma el validador (site/wikipedia.json, ver
// tools/wikipedia.mjs): nada se pide a Wikipedia cuando alguien lee. Un artículo que no está en la caché queda como link común.
// Sin dependencias del navegador ni del armador, para poder probarlo con node --test.
import { sinEtiquetas } from "./lectura.ts";
import { articuloDeUrl, RE_ENLACE, LICENCIA } from "../../../tools/wikipedia.mjs";

export interface EntradaWikipedia {
  titulo: string;
  extracto: string;
  url: string;
  idioma: string;
}

export interface TextosWikipedia {
  /** Nombre del botón que cierra la ficha. */
  cerrar: string;
  /** La atribución, con {articulo} y {licencia} como links. */
  fuente: string;
  /** El texto del link al artículo completo. */
  leer: string;
}

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const desescapar = (t: string) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// Un hash corto del HTML, para que los ids de las fichas no choquen entre los Markdown de una misma página y sean
// iguales en cada build.
function hash(t: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/**
 * Cambia cada link a Wikipedia con texto propio y resumen en la caché por la palabra clave y su ficha.
 * pagina es el idioma de la interfaz: el de los textos de la ficha (el resumen va en el idioma del artículo).
 */
export function palabrasClave(html: string, cache: Record<string, EntradaWikipedia>, textos: TextosWikipedia, pagina: string): string {
  if (!html.includes("wikipedia.org/wiki/")) return html;
  const base = `wiki-${hash(html)}`;
  let n = 0;
  return html.replace(RE_ENLACE, (todo: string, href: string, _attrs: string, dentro: string) => {
    const articulo = articuloDeUrl(desescapar(href));
    const texto = sinEtiquetas(dentro).trim();
    if (!articulo || !texto || desescapar(texto) === desescapar(href)) return todo;
    const e = cache[articulo.clave];
    if (!e?.extracto) return todo;
    const id = `${base}-${++n}`;
    const articuloLink = `<a href="${escapar(e.url)}" hreflang="${escapar(e.idioma)}">«<span lang="${escapar(e.idioma)}">${escapar(e.titulo)}</span>»</a>`;
    const licencia = `<a href="${LICENCIA.url}" rel="license">${LICENCIA.nombre}</a>`;
    const fuente = escapar(textos.fuente).replace("{articulo}", articuloLink).replace("{licencia}", licencia);
    return (
      `<button type="button" class="gufa-wiki" popovertarget="${id}" aria-haspopup="dialog">${dentro}</button>` +
      `<span id="${id}" popover class="gufa-wiki-ficha not-content" role="dialog" aria-labelledby="${id}-t" lang="${escapar(pagina)}">` +
      `<span class="gufa-wiki-cabeza"><strong id="${id}-t" lang="${escapar(e.idioma)}">${escapar(e.titulo)}</strong>` +
      `<button type="button" class="gufa-wiki-cerrar" popovertarget="${id}" popovertargetaction="hide" aria-label="${escapar(textos.cerrar)}">×</button></span>` +
      `<span class="gufa-wiki-extracto" lang="${escapar(e.idioma)}">${escapar(e.extracto)}</span>` +
      `<a class="gufa-wiki-leer" href="${escapar(e.url)}" hreflang="${escapar(e.idioma)}">${escapar(textos.leer)}</a>` +
      `<span class="gufa-wiki-fuente">${fuente}</span>` +
      `</span>`
    );
  });
}
