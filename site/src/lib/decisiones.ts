// Mi avance: las decisiones antes de leer que tomó quien estudia (docs/decision.md), cruzadas con lo que respondió
// después en el chequeo, y la última clase que tocó. Sin navegador ni API: lo usan mi-avance.astro y tools/decisiones.test.mjs.
import type { DecisionDelCatalogo } from "./decision";

/**
 * La elección «Todavía no sé» de una decisión antes de leer: cuenta como elegir (abre Seguir) y se guarda así, sin nota,
 * como cualquier elección. Al comparar en el chequeo se lee «no sabías».
 */
export const NO_SE = "nose";

export type Respuestas = Record<string, { respuesta: string; correcta: boolean | null }>;

export interface DecisionTomada extends DecisionDelCatalogo {
  /** La opción que eligió antes de leer (su índice, como texto), o NO_SE. */
  elegida: string;
  /** Lo que respondió después, en el chequeo; sin esto, la decisión está para revisar. */
  despues?: { respuesta: string; correcta: boolean | null };
}

/**
 * Las decisiones que tomó, en el orden del catálogo: primero las que todavía no comparó (eligió antes de leer y no
 * respondió la pregunta en su chequeo), después las ya comparadas. respuestasDe da las respuestas guardadas de una clase.
 */
export function decisionesTomadas(catalogo: DecisionDelCatalogo[], respuestasDe: (ambito: string, clase: string) => Respuestas | null): DecisionTomada[] {
  const tomadas: DecisionTomada[] = [];
  for (const d of catalogo) {
    const r = respuestasDe(d.ambito, d.clase);
    const antes = r?.[d.id];
    if (!antes || typeof antes.respuesta !== "string" || (antes.respuesta !== NO_SE && !(Number(antes.respuesta) in d.opciones))) continue;
    const despues = r?.[d.pregunta];
    tomadas.push({ ...d, elegida: antes.respuesta, ...(despues ? { despues } : {}) });
  }
  return [...tomadas.filter((d) => !d.despues), ...tomadas.filter((d) => d.despues)];
}

/** La clave ("<ámbito> <clase>") de la clase tocada más recientemente, o null. ultimas: clave → fecha ISO. */
export function ultimaClase(ultimas: Iterable<[string, string | null | undefined]>): string | null {
  let mejor: [string, string] | null = null;
  for (const [clave, fecha] of ultimas) if (fecha && (!mejor || fecha > mejor[1])) mejor = [clave, fecha];
  return mejor?.[0] ?? null;
}

/** Si después, en el chequeo, respondió bien. */
export const bienDespues = (como: Comparacion) => como === "bienBien" || como === "malBien" || como === "noSabiaBien";

/** Cómo salió una decisión ya comparada: si lo elegido antes era la correcta y cómo respondió después. */
export type Comparacion = "bienBien" | "bienMal" | "malBien" | "malIgual" | "malOtra" | "noSabiaBien" | "noSabiaMal";

/**
 * antes y despues son las opciones elegidas (su índice, como texto); correcta, la de la pregunta. Coincidir antes y
 * después no es acertar: «malIgual» es repetir la misma respuesta equivocada. Antes «Todavía no sé» (NO_SE): «noSabia…».
 */
export function comparar(antes: string, despues: string | undefined, correcta: string | number): Comparacion {
  const c = String(correcta);
  if (antes === NO_SE) return despues === c ? "noSabiaBien" : "noSabiaMal";
  if (antes === c) return despues === c ? "bienBien" : "bienMal";
  if (despues === c) return "malBien";
  return despues === antes ? "malIgual" : "malOtra";
}
