// La evaluación de una materia en el sitio: lo que se puede probar sin navegador. Sin dependencias, así lo usa node --test.
// La lista de casillas llega como Markdown (- [ ] …) convertido a HTML: acá se vuelve un formulario de checkboxes
// accesibles, cada uno con su campo para la frase que lo prueba, con los encabezados por debajo del de la sección, los
// criterios esenciales marcados y los links relativos apuntando a algo que exista en el sitio.

export interface OpcionesLista {
  /** El rótulo del campo de la frase de cada casilla (i desde 0). */
  rotuloFrase?: (i: number) => string;
  /** Qué secciones ## son de criterios esenciales (contando desde 0 todos los ## del archivo), y el texto de la marca. */
  esenciales?: { secciones: number[]; marca: string; quitar: string[] };
}

/**
 * El HTML de la lista listo para la página de la materia:
 * - saca el título (h1), porque la sección ya tiene el suyo, y baja dos niveles los demás encabezados (h2 → h4);
 * - cada casilla (<input disabled type="checkbox">) pasa a ser un checkbox habilitado dentro de su <label>, numerado en
 *   orden con data-casilla, que es lo que se guarda en el navegador; con rotuloFrase, debajo va un campo para la frase
 *   propia que la prueba (data-frase, con el mismo número);
 * - con esenciales, el título de cada criterio esencial lleva la marca (y pierde un « · esencial» escrito a mano, para no
 *   repetirla);
 * - cada link relativo pasa por enlazar(href): lo que devuelve reemplaza el href; null lo deja como texto.
 */
export function prepararLista(html: string, enlazar: (href: string) => string | null, opciones: OpcionesLista = {}): { html: string; casillas: number } {
  let n = 0;
  let h2 = 0;
  const esenciales = new Set(opciones.esenciales?.secciones ?? []);
  const quitar = (opciones.esenciales?.quitar ?? []).map((q) => q.toLocaleLowerCase());
  const salida = html
    .replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, "")
    .replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/g, (_, atributos: string, titulo: string) => {
      const i = h2++;
      if (!opciones.esenciales || !esenciales.has(i)) return `<h2${atributos}>${titulo}</h2>`;
      const m = /^([\s\S]*?)\s*·\s*([^·<>]+?)\s*$/.exec(titulo);
      const limpio = m && quitar.includes(m[2].toLocaleLowerCase()) ? m[1] : titulo;
      return `<h2${atributos} data-esencial="">${limpio} <span class="gufa-etiqueta gufa-esencial">${opciones.esenciales.marca}</span></h2>`;
    })
    .replace(/<(\/?)h([1-6])\b/g, (_, cierre: string, nivel: string) => `<${cierre}h${Math.min(6, Number(nivel) + 2)}`)
    .replace(/<li>\s*<input (?:checked="" )?disabled="" type="checkbox">\s?([\s\S]*?)<\/li>/g, (_, contenido: string) => {
      const i = n++;
      const frase = opciones.rotuloFrase
        ? `<label class="gufa-frase"><span class="gufa-frase-rotulo">${opciones.rotuloFrase(i)}</span><textarea class="gufa-texto" data-frase="${i}" rows="2"></textarea></label>`
        : "";
      return `<li class="gufa-casilla"><label><input type="checkbox" data-casilla="${i}"> <span>${contenido.trim()}</span></label>${frase}</li>`;
    })
    .replace(/<a href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g, (todo, href: string, resto: string, texto: string) => {
      if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(href)) return todo;
      const destino = enlazar(href);
      return destino === null ? texto : `<a href="${destino}"${resto}>${texto}</a>`;
    });
  return { html: salida, casillas: n };
}

/** Une una ruta relativa a una carpeta, con / y resolviendo ./ y ../: unirRuta("materias/x/evaluacion", "../materia.json") → "materias/x/materia.json". */
export function unirRuta(carpeta: string, relativa: string): string {
  const partes = carpeta.split("/").filter(Boolean);
  for (const p of relativa.split("#")[0].split("/")) {
    if (p === "..") partes.pop();
    else if (p && p !== ".") partes.push(p);
  }
  return partes.join("/");
}
