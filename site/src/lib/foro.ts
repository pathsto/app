// El foro por tramo (docs/foro.md): lo que el navegador y la API tienen que hacer igual. Qué hilo es cada página, cómo se
// limpia un mensaje, cuántos links puede tener y qué nombre se muestra. Sin dependencias: lo importan el sitio
// (foro-cliente.ts), la API (api/src/foro.ts) y los tests (tools/foro.test.mjs).
import { limpiarAlias } from "./avisos.ts";
import { RE_NOMBRE, nombreDeBytes } from "./nombres.ts";

/** El largo máximo de un mensaje, en caracteres. */
export const LARGO_MENSAJE = 2000;
/** El largo mínimo: un «gracias» entra; una letra suelta, no. */
export const MINIMO_MENSAJE = 2;
/** Cuántos links puede tener un mensaje. */
export const MAX_LINKS = 2;
/** Los motivos de un reporte. */
export const MOTIVOS = ["spam", "agresion", "datos", "otro"] as const;
export type Motivo = (typeof MOTIVOS)[number];

/** Los idiomas del sitio con foro. */
export const IDIOMAS_FORO = ["es", "en"] as const;

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
/** «es/base/logica» o «es/base/logica/01». */
export const RE_HILO = new RegExp(`^(?:${IDIOMAS_FORO.join("|")})/${SLUG}/${SLUG}(?:/[0-9]{2})?$`);

/** El hilo de un tramo o de una clase. El ámbito es el de la carrera o, en un tramo común, el de su base. */
export function hiloDe(idioma: string, ambito: string, materia: string, clase?: string): string {
  return [idioma, ambito, materia, ...(clase ? [clase] : [])].join("/");
}

/** Si un texto es un hilo válido (y no es demasiado largo). */
export const esHilo = (x: unknown): x is string => typeof x === "string" && x.length <= 200 && RE_HILO.test(x);

// Invisibles que no suman nada a un mensaje (los mismos que en el alias): formato, dirección, rellenos en blanco. El unidor
// de ancho cero queda, que arma emojis.
const INVISIBLES = /(?!\u200D)[\p{Cf}\u034F\u115F\u1160\u2800\u3164\uFFA0]/gu;

/**
 * Un mensaje limpio: NFC, sin caracteres de control ni invisibles (los saltos de línea quedan), sin espacios al final de
 * cada renglón, como mucho una línea en blanco seguida y sin blancos en las puntas. No corta: el largo lo controla quien
 * llama, así el navegador avisa en lugar de recortar.
 */
export function limpiarMensaje(x: unknown): string {
  if (typeof x !== "string") return "";
  return x
    .normalize("NFC")
    .replace(/\r\n?|[\u2028\u2029\u0085]/g, "\n")
    .replace(/\t/g, "  ")
    .replace(/(?!\n)\p{Cc}/gu, "")
    .replace(INVISIBLES, "")
    .replace(/[ \u00A0]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\s+|\s+$/g, "");
}

/** El largo de un texto en caracteres (no en unidades de UTF-16: un emoji cuenta uno). */
export const largo = (x: string): number => [...x].length;

/** Cuántos links tiene un texto. */
export const contarLinks = (x: string): number => (x.match(/https?:\/\/|\bwww\./gi) ?? []).length;

/** Qué le falta a un mensaje para publicarse, o null si está bien. El texto tiene que venir limpio. */
export function problemaDelMensaje(texto: string): "corto" | "largo" | "links" | null {
  const n = largo(texto);
  if (n < MINIMO_MENSAJE) return "corto";
  if (n > LARGO_MENSAJE) return "largo";
  if (contarLinks(texto) > MAX_LINKS) return "links";
  return null;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/**
 * El autor de los mensajes de una llave: sha256 de «foro:<id del bulto>». No es el id (que dice dónde está el bulto) ni
 * la clave. El navegador lo calcula para saber su nombre generado antes de escribir; la API, para guardarlo.
 */
export async function autorDe(idBulto: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`foro:${idBulto}`)));
}

/**
 * El nombre generado de un autor: dos palabras y un número, como el de la llave pero de otros bytes (del autor, no del
 * id), así no es el que se ve en Mi avance y no sirve para reconocer la llave.
 */
export function nombreGenerado(autor: string): string {
  const b = new Uint8Array(4);
  for (let i = 0; i < 4; i++) b[i] = parseInt(autor.slice(i * 2, i * 2 + 2), 16) || 0;
  return nombreDeBytes(b);
}

/**
 * El nombre que se muestra: el alias, limpio como en Mi avance, o el generado si no hay. Un alias con la forma de un
 * nombre generado («puma-cobalto-42») que no es el propio no pasa: sería hacerse pasar por otra persona.
 */
export function nombreParaMostrar(alias: unknown, autor: string): string {
  const generado = nombreGenerado(autor);
  const limpio = limpiarAlias(alias);
  if (!limpio) return generado;
  if (RE_NOMBRE.test(limpio.toLowerCase()) && limpio.toLowerCase() !== generado) return generado;
  return limpio;
}
