// Las soluciones de una clase (la de la práctica con entrega y la del error plantado) van cada una en su propia página
// estática, …/tramos/<tramo>/<clase>/solucion/<paso>/, y no dentro de la clase: no se ven hasta entregar, y en una clase
// larga eran casi la cuarta parte de la página. La clase deja en su lugar un enlace a esa página, que el navegador
// precarga cuando está libre y mete en la clase todavía oculta (lib/clase.ts): al entregar se ve igual que antes, también
// si después se cortó la señal. Sin JS o si no se pudo traer, queda el enlace.
import { urlEn, type Clase, type Materia, type Paso } from "./contenido";

/** Los pasos de la clase que tienen solución en su propia página. */
export const pasosConSolucion = (clase: Clase): Paso[] =>
  clase.pasos.filter((p) => typeof p.solucion === "string" && (p.tipo === "error_plantado" || (p.tipo === "practica" && p.entrega === true)));

/** La dirección de la página con la solución de un paso. */
export const urlSolucion = (idioma: string, materia: Materia, clase: Clase, paso: Paso) =>
  urlEn(idioma)(materia.carrera, "tramos", materia.id, clase.id.split("/")[1], "solucion", paso.id);


/**
 * Cuánto va a medir una solución dentro de la clase, en líneas de su texto (lh), en compu y en celu: lo que reserva su
 * lugar mientras llega, así al llegar no corre lo que está debajo (Seguir, el paso siguiente). Es una estimación desde
 * el HTML: cada bloque de texto ocupa sus letras sobre las que entran en una línea, un bloque de código sus líneas (no
 * se parte: se desplaza de costado) y cada bloque suma su margen. En lh sigue al tamaño de letra que elija la persona.
 */
export function altoSolucion(html: string): { compu: number; celu: number } {
  // Letras por línea: la medida del texto (33 veces el cuerpo) en compu; en celu, el ancho de una pantalla de 390 px.
  // Calibradas con las soluciones de los caminos: unos 5 % de error en promedio, en los dos anchos.
  const porLinea = { compu: 74, celu: 40 };
  const codigo = 0.9 * (1.5 / 1.65); // una línea de código, en líneas de texto (0.9em con interlineado 1.5)
  let resto = html;
  const alto = { compu: 0, celu: 0 };
  const sumar = (compu: number, celu = compu) => {
    alto.compu += compu;
    alto.celu += celu;
  };
  resto = resto.replace(/<pre[\s\S]*?<\/pre>/g, (pre) => {
    const lineas = pre.replace(/<[^>]+>/g, "").replace(/\n$/, "").split("\n").length;
    sumar(lineas * codigo + 1.8); // y el relleno y el margen de la caja
    return "";
  });
  resto = resto.replace(/<span class="katex-display"[\s\S]*?<\/span>\s*<\/span>\s*<\/span>/g, () => {
    sumar(2.6);
    return "";
  });
  resto = resto.replace(/<tr[\s>][\s\S]*?<\/tr>/g, (tr) => {
    const celdas = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => texto(m[1]).length);
    const ancho = Math.max(1, ...celdas);
    const n = Math.max(1, celdas.length);
    // Cada fila, tan alta como su celda más larga en el ancho que le toca (la tabla va en .9em).
    sumar(0.95 * Math.max(1, Math.ceil(ancho / ((porLinea.compu * 1.1) / n))) + 0.5, 0.95 * Math.max(1, Math.ceil(ancho / ((porLinea.celu * 1.1) / n))) + 0.5);
    return "";
  });
  for (const m of resto.matchAll(/<(p|li|h[1-6]|dt|dd)[\s>]([\s\S]*?)<\/\1>/g)) {
    const letras = texto(m[2]).length;
    if (!letras) continue;
    const titulo = m[1].startsWith("h");
    const escala = titulo ? 1.2 * (1.3 / 1.65) : 1; // un título: letra más grande, interlineado más justo
    const lineas = (n: number) => Math.max(1, Math.ceil((letras * (titulo ? 1.2 : 1)) / n)) * escala;
    const margen = titulo ? 2.1 * 1.2 : m[1] === "li" ? 0.35 / 1.65 : 1 / 1.65;
    sumar(lineas(porLinea.compu) + margen, lineas(porLinea.celu) + margen);
  }
  // El relleno de la caja (.75rem arriba y abajo), menos el margen del último bloque.
  sumar(0.3);
  return { compu: Math.round(alto.compu * 10) / 10, celu: Math.round(alto.celu * 10) / 10 };
}

const texto = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z#0-9]+;/gi, "x")
    .replace(/\s+/g, " ")
    .trim();
