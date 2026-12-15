// La evaluación de una materia en el sitio: lo que se puede probar sin navegador. Sin dependencias, así lo usa node --test.
// La lista de casillas llega como Markdown (- [ ] …) convertido a HTML: acá se vuelve un formulario de checkboxes
// accesibles, con los encabezados por debajo del de la sección y los links relativos apuntando a algo que exista en el sitio.

/**
 * El HTML de la lista listo para la página de la materia:
 * - saca el título (h1), porque la sección ya tiene el suyo, y baja dos niveles los demás encabezados (h2 → h4);
 * - cada casilla (<input disabled type="checkbox">) pasa a ser un checkbox habilitado dentro de su <label>, numerado en
 *   orden con data-casilla, que es lo que se guarda en el navegador;
 * - cada link relativo pasa por enlazar(href): lo que devuelve reemplaza el href; null lo deja como texto.
 */
export function prepararLista(html: string, enlazar: (href: string) => string | null): { html: string; casillas: number } {
  let n = 0;
  const salida = html
    .replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, "")
    .replace(/<(\/?)h([1-6])\b/g, (_, cierre: string, nivel: string) => `<${cierre}h${Math.min(6, Number(nivel) + 2)}`)
    .replace(/<li>\s*<input (?:checked="" )?disabled="" type="checkbox">\s?([\s\S]*?)<\/li>/g, (_, contenido: string) => {
      const i = n++;
      return `<li class="gufa-casilla"><label><input type="checkbox" data-casilla="${i}"> <span>${contenido.trim()}</span></label></li>`;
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
