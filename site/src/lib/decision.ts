// La decisión antes de leer de una clase, lista para el sitio (la regla está en tools/decision.mjs y docs/decision.md):
// la pregunta de opción, sus opciones, cuál es la correcta (para comparar después, nunca se muestra antes), el paso
// donde vuelve y en qué idioma quedó el texto. Nunca se inventa: sin una pregunta en el contenido, no hay decisión.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { preguntas, idiomaDeArchivo, carreras, materias, clase as leerClase, numero, mdLinea, urlEn, original, type Clase, type Pregunta } from "./contenido.ts";
import { sinFormato } from "./en-linea.ts";
import { elegirDecision, posicionDeDecision, quitarRotulo, PREFIJO } from "../../../tools/decision.mjs";

export { PREFIJO, quitarRotulo };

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
  /** El paso delante del cual va la tarjeta: el primero después de la pregunta previa y del repaso. null: al final. */
  antesDe: string | null;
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
    antesDe: clase.pasos[posicionDeDecision(clase.pasos)]?.id ?? null,
  };
}

/** Una decisión antes de leer en el catálogo de Mi avance: dónde se guarda, qué pregunta y adónde lleva. */
export interface DecisionDelCatalogo {
  ambito: string;
  clase: string;
  id: string;
  pregunta: string;
  /** El enunciado en HTML de una línea (sale del contenido, armado en el build). */
  enunciado: string;
  /** Las opciones, sin formato: Mi avance las escribe como texto. */
  opciones: string[];
  /** La opción correcta (desde 0), para decir en Mi avance si lo elegido antes y lo respondido después lo era. */
  correcta: number;
  /** El número del paso donde vuelve. */
  paso: number;
  materia: string;
  href: string;
}

/**
 * Las decisiones antes de leer de todas las clases publicadas, una vez por clase (una materia común, con el link de la
 * primera carrera que la usa). Mi avance las cruza con lo que respondió quien estudia.
 */
export function catalogoDecisiones(idioma = original()): DecisionDelCatalogo[] {
  const vistas = new Map<string, DecisionDelCatalogo>();
  for (const c of carreras(idioma))
    for (const m of materias(c, idioma))
      for (const x of m.clases.filter((x) => x.carpeta)) {
        const clase = `${m.id}/${numero(x)}`;
        if (vistas.has(`${m.ambito} ${clase}`)) continue;
        const d = decisionDe(leerClase(m, x, idioma));
        if (!d) continue;
        vistas.set(`${m.ambito} ${clase}`, {
          ambito: m.ambito,
          clase,
          id: d.id,
          pregunta: d.pregunta,
          enunciado: mdLinea(quitarRotulo(d.enunciado)),
          opciones: d.opciones.map(sinFormato),
          correcta: d.correcta,
          paso: d.paso.numero,
          materia: m.titulo,
          href: urlEn(idioma)(c, "tramos", m.id, numero(x)),
        });
      }
  return [...vistas.values()];
}
