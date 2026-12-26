// Qué parte del texto de una página entra en el índice del explorador (explorar.ts): lo que explica algo. Las fuentes y las
// frases de plantilla se siguen viendo en la página; acá se sacan para que no se encuentren ni aparezcan en un extracto.
// Sin dependencias, para probarlo con node --test. Ver docs/explorar.md.

/**
 * Lo que se lee entre las etiquetas, para comparar. Se parte también en cada «<» o «>» suelto: lo que queda no puede tener
 * una etiqueta, ni entera ni a medias, venga como venga el HTML.
 */
export const texto = (html: string) => html.split(/<[^>]*>|[<>]/).join("").replace(/\s+/g, " ").trim();

// «Fuente:», «Fuentes. », «Solo consulta, en inglés:». Después del rótulo va el signo, o una coma: «La fuente y el destino» y
// «Source and destination aren’t…» son contenido.
const ROTULO = /^(fuentes?|sources?|solo consulta|(for )?(reference|consultation) only|look only|para leer en la fuente|read it at the source)(,[^:.]{0,40})?[:.]|^(fuentes|sources)$/i;
// Una licencia con su versión, o «Autor, título, solo enlace.», es una cita. «Ahora con un solo enlace» (un archivo) no.
const CITA = /\bCC BY(-[A-Z]{2})* \d|, (solo enlace|link only)\./i;
// Sin eso ni rótulo, una atribución nombra la licencia y dice qué se hizo con la obra. Las dos cosas: una clase puede hablar de licencias.
const LICENCIA = /\bCC BY\b|\bCC0\b|\bGPL\b|solo enlace|link only|©/i;
const OBRA = /adaptaci[oó]n|adaptad[oa]|adapted|adaptation|palabras propias|our own words|traducci[oó]n de|translated from|^(referencia|reference|solo enlace|link only)\b/i;
const esFuente = (parrafo: string) => {
  const t = texto(parrafo);
  return ROTULO.test(t) || CITA.test(t) || (LICENCIA.test(t) && OBRA.test(t));
};

const LISTA = /^(para seguir leyendo|further reading|fuentes de este bloque|sources for this block)$/i;
/** Sin la sección que es una lista de fuentes: desde su encabezado, del nivel que sea, hasta el próximo igual o más alto. */
function sinListas(html: string): string {
  for (const m of html.matchAll(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1>/g)) {
    if (!LISTA.test(texto(m[0]))) continue;
    const resto = html.slice(m.index + m[0].length);
    const fin = resto.search(new RegExp(`<h[1-${m[1]}]\\b`));
    return sinListas(html.slice(0, m.index) + (fin < 0 ? "" : resto.slice(fin)));
  }
  return html;
}

/** Sin los párrafos que dicen de dónde salió algo ni las listas de fuentes. */
export const sinFuentes = (html: string) => sinListas(html).replace(/<p\b[^>]*>[\s\S]*?<\/p>/g, (p) => (esFuente(p) ? "" : p));

/** En cuántas páginas tiene que estar, igual, un encabezado o un párrafo para ser de la plantilla y no de una de ellas. */
const REPETIDO = 5;
const BLOQUE = /<(h[1-6]|p)\b[^>]*>[\s\S]*?<\/\1>/g;

/** Sin los encabezados y párrafos que se repiten en muchas páginas: «Para llevarte», «Guardá tu respuesta para el chequeo». */
export function sinPlantilla(cuerpos: string[]): string[] {
  const veces = new Map<string, number>();
  for (const c of cuerpos) for (const t of new Set([...c.matchAll(BLOQUE)].map((m) => texto(m[0])))) veces.set(t, (veces.get(t) ?? 0) + 1);
  return cuerpos.map((c) => c.replace(BLOQUE, (b) => (veces.get(texto(b))! >= REPETIDO ? "" : b)));
}
