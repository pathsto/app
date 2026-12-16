// El texto de un mensaje del foro, en trozos para mostrar con textContent (docs/foro.md): párrafos con sus saltos de
// línea, bloques de código entre tres comillas invertidas y links http(s), nada más. No hay HTML en ningún paso: quien
// muestra arma cada trozo con createElement y textContent, así nada de lo que alguien escriba se interpreta.

export type Parte = { texto: string } | { link: string };
export type Bloque = { tipo: "parrafo"; partes: Parte[] } | { tipo: "codigo"; texto: string };

// Un link termina antes del espacio y sin la puntuación que lo sigue en una frase («mirá https://x.org.»).
const RE_LINK = /https?:\/\/[^\s<>"'`]+/g;
const FINAL = /[.,;:!?¡¿)\]}»”’]+$/;

/** Separa los links de un renglón de texto. Solo http y https: nada de javascript:, data: ni otros. */
export function partes(texto: string): Parte[] {
  const salida: Parte[] = [];
  let desde = 0;
  for (const m of texto.matchAll(RE_LINK)) {
    let link = m[0];
    const sobra = FINAL.exec(link)?.[0] ?? "";
    // Un paréntesis que cierra uno abierto dentro del link (como en Wikipedia) es parte del link.
    if (sobra.startsWith(")") && (link.match(/\(/g) ?? []).length > 0) link = link.slice(0, link.length - sobra.length + 1);
    else link = link.slice(0, link.length - sobra.length);
    if (!/^https?:\/\/[^/?#]/.test(link)) continue;
    if (m.index! > desde) salida.push({ texto: texto.slice(desde, m.index) });
    salida.push({ link });
    desde = m.index! + link.length;
  }
  if (desde < texto.length) salida.push({ texto: texto.slice(desde) });
  return salida;
}

/**
 * Los bloques de un mensaje: un renglón que empieza con ``` abre o cierra un bloque de código (si no se cierra, llega
 * hasta el final); lo demás son párrafos separados por renglones vacíos, que conservan sus saltos de línea.
 */
export function bloques(texto: string): Bloque[] {
  const salida: Bloque[] = [];
  let parrafo: string[] = [];
  let codigo: string[] | null = null;
  const cerrarParrafo = () => {
    const t = parrafo.join("\n").trim();
    if (t) salida.push({ tipo: "parrafo", partes: partes(t) });
    parrafo = [];
  };
  for (const renglon of texto.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^\s*```/.test(renglon)) {
      if (codigo) {
        salida.push({ tipo: "codigo", texto: codigo.join("\n") });
        codigo = null;
      } else {
        cerrarParrafo();
        codigo = [];
      }
    } else if (codigo) codigo.push(renglon);
    else if (!renglon.trim()) cerrarParrafo();
    else parrafo.push(renglon);
  }
  if (codigo) salida.push({ tipo: "codigo", texto: codigo.join("\n") });
  cerrarParrafo();
  return salida;
}
