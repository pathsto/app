// La decisión antes de leer de una clase, lista para el sitio (la regla está en tools/decision.mjs y docs/decision.md):
// la pregunta de opción, sus opciones, cuál es la correcta (para comparar después, nunca se muestra antes), el paso
// donde vuelve y en qué idioma quedó el texto. Nunca se inventa: sin una pregunta en el contenido, no hay decisión.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { preguntas, idiomaDeArchivo, type Clase, type Pregunta } from "./contenido.ts";
import { elegirDecision, PREFIJO } from "../../../tools/decision.mjs";

export { PREFIJO };

export interface Decision {
  /** El id con que se guarda la elección: antes-<id de la pregunta>. */
  id: string;
  /** El id de la pregunta en su chequeo. */
  pregunta: string;
  enunciado: string;
  opciones: string[];
  correcta: number;
  /** El paso donde vuelve la pregunta: su id, su número en la clase (desde 1) y su título, si tiene. */
  paso: { id: string; numero: number; titulo?: string };
  /** El idioma en que quedó el texto (el original, si el chequeo no está traducido). */
  idioma: string;
}

export function decisionDe(clase: Clase): Decision | null {
  const elegida = elegirDecision(clase as unknown as { pasos: { id: string; tipo: string; archivo?: string }[] }, (archivo: string) =>
    archivo && existsSync(join(clase.dir, archivo)) ? preguntas(clase, archivo) : null,
  ) as { paso: { id: string; archivo: string; titulo?: string }; pregunta: Pregunta; i: number } | null;
  if (!elegida) return null;
  const { paso, pregunta: q, i } = elegida;
  return {
    id: `${PREFIJO}${q.id}`,
    pregunta: q.id,
    enunciado: q.enunciado,
    opciones: q.opciones ?? [],
    correcta: q.correcta ?? 0,
    paso: { id: paso.id, numero: i + 1, titulo: paso.titulo },
    idioma: idiomaDeArchivo(clase.dir, paso.archivo, clase.idioma),
  };
}
