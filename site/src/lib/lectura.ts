// Lo que la página de clase calcula de una lectura en el build: ids en los encabezados para el índice.
// Sin dependencias, para poder probarlo con node --test.

export interface Seccion {
  id: string;
  texto: string;
  nivel: 2 | 3;
}

const entidades: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
const textoPlano = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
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

/** Envuelve cada tabla en una caja que se desplaza sola si no entra, alcanzable con el teclado y con nombre: sus encabezados. */
export function envolverTablas(html: string, etiqueta = "Tabla"): string {
  return html.replace(/<table>[\s\S]*?<\/table>/g, (tabla) => {
    const encabezados = [...tabla.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => textoPlano(m[1])).filter(Boolean);
    const nombre = encabezados.length ? `${etiqueta}: ${encabezados.join(", ")}` : etiqueta;
    return `<div class="gufa-tabla" role="region" tabindex="0" aria-label="${atributo(nombre)}">${tabla}</div>`;
  });
}
