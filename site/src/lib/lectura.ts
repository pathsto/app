// Lo que la página de clase calcula de una lectura en el build: ids en los encabezados para el índice.
// Sin dependencias, para poder probarlo con node --test.

export interface Seccion {
  id: string;
  texto: string;
  nivel: 2 | 3;
}

const entidades: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
// Extrae el texto para comparar o rotular; no es un saneador de HTML.
export function sinEtiquetas(html: string): string {
  let texto = "";
  let etiqueta = false;
  for (const caracter of html) {
    if (caracter === "<") etiqueta = true;
    else if (caracter === ">") etiqueta = false;
    else if (!etiqueta) texto += caracter;
  }
  return texto;
}

const textoPlano = (html: string) =>
  sinEtiquetas(html)
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e) => entidades[e])
    .trim();

const slug = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "seccion";

/** Pone un id a cada h2 y h3 (con el prefijo del paso, para que no choquen entre lecturas) y devuelve el índice. */
export function indexar(html: string, prefijo: string): { html: string; secciones: Seccion[] } {
  const usados = new Set<string>();
  const secciones: Seccion[] = [];
  // El "(7 min)" del título ya lo dice la barra de la lectura: no hace falta verlo ni escucharlo dos veces.
  const sinMinutos = html.replace(/(<h1[^>]*>[\s\S]*?)\s*\(\d+\s*min(?:utos)?\)\s*(<\/h1>)/i, "$1$2");
  const conIds = sinMinutos.replace(/<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g, (todo, n: string, attrs: string | undefined, dentro: string) => {
    if (attrs && /\sid=/.test(attrs)) return todo;
    const texto = textoPlano(dentro);
    let id = `${prefijo}-${slug(texto)}`;
    for (let k = 2; usados.has(id); k++) id = `${prefijo}-${slug(texto)}-${k}`;
    usados.add(id);
    secciones.push({ id, texto, nivel: Number(n) as 2 | 3 });
    return `<h${n} id="${id}"${attrs ?? ""}>${dentro}</h${n}>`;
  });
  return { html: conIds, secciones };
}

const atributo = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const textoHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Envuelve cada tabla en una caja que se desplaza sola si no entra, alcanzable con el teclado y con nombre: sus encabezados. */
export function envolverTablas(html: string, etiqueta = "Tabla"): string {
  return html.replace(/<table>[\s\S]*?<\/table>/g, (tabla) => {
    const encabezados = [...tabla.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => textoPlano(m[1])).filter(Boolean);
    const nombre = encabezados.length ? `${etiqueta}: ${encabezados.join(", ")}` : etiqueta;
    return `<div class="gufa-tabla" role="region" tabindex="0" aria-label="${atributo(nombre)}">${tabla}</div>`;
  });
}

export interface TextosAmpliar {
  /** El nombre de la figura que se desplaza y de la vista ampliada. */
  nombre: string;
  /** El enlace que abre el diagrama. */
  ampliar: string;
  /** El que cierra la vista ampliada. */
  cerrar: string;
}

/**
 * Debajo de cada diagrama que puede no entrar en la columna, un enlace para verlo aparte a tamaño natural: una imagen SVG
 * con texto (data-ampliar, de conImagenes) o un diagrama dibujado en el build. El enlace se ve solo si la columna es más
 * angosta que el ancho con que se lee; lo decide el navegador con una consulta de contenedor, que no acepta variables: por
 * eso cada uno lleva la suya. Con JavaScript abre un diálogo (ampliar-cliente.ts); sin él, el archivo de la imagen o, en
 * un diagrama del build, la figura a pantalla completa (:target, en gufa.css). El texto alternativo queda donde estaba.
 */
export function conAmpliar(html: string, textos: TextosAmpliar, idioma?: string): string {
  const lang = idioma ? ` lang="${atributo(idioma)}"` : "";
  const enlace = (etiqueta: "div" | "span", href: string, ancho: string, volver = "") =>
    `<${etiqueta} class="gufa-ampliar" data-desde="${ancho}"${lang}${volver && ` id="${volver}"`}>` +
    `<style>@container (min-width:${ancho}px){[data-desde="${ancho}"]>a{display:none}}</style>` +
    `<a href="${href}" data-nombre="${atributo(textos.nombre)}" data-cerrar="${atributo(textos.cerrar)}">${textoHtml(textos.ampliar)}</a>` +
    `${volver && `<a class="gufa-ampliar-cerrar" href="#${volver}">${textoHtml(textos.cerrar)}</a>`}</${etiqueta}>`;
  const deImagen = (etiqueta: "div" | "span", img: string) => {
    const ancho = /\sdata-ampliar="(\d+)"/.exec(img)?.[1];
    const src = /\ssrc="([^"]+)"/.exec(img)?.[1];
    return ancho && src ? enlace(etiqueta, src, ancho) : "";
  };
  return html
    // Lo que ya es un enlace queda como está: un enlace no puede llevar otro adentro.
    .replace(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<\/a>|<p>\s*(<img\b[^>]*\sdata-ampliar="[^>]*>)\s*<\/p>|<img\b[^>]*\sdata-ampliar="[^>]*>/g, (todo, sola?: string) =>
      todo.replace(/\sdata-ampliar="\d+"/, "") + (sola ? deImagen("div", sola) : todo.startsWith("<a") ? "" : deImagen("span", todo)),
    )
    .replace(/<figure class="gufa-diagrama"([^>]*)>(<svg id="([^"]+)"[^>]*>)([\s\S]*?)<\/figure>/g, (_, attrs: string, svg: string, id: string, resto: string) => {
      const ancho = /;width:(\d+)px;max-width:none/.exec(svg)?.[1];
      return `<figure class="gufa-diagrama" aria-label="${atributo(textos.nombre)}"${attrs}>${svg}${resto}</figure>${ancho ? enlace("div", `#${id}`, ancho, `${id}-ampliar`) : ""}`;
    });
}
