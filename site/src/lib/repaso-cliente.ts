// En el navegador: las respuestas del verdadero o falso, afirmación por afirmación, para la cola de repaso (repaso.ts).
// Se guardan en este navegador (gufa:<ámbito>:<materia>/evaluacion:respuestas) y viajan con la llave de «Llevar mi
// avance» si hay una (llevar.ts).
import { claveEvaluacion } from "./evaluarte-cliente";
import { juntarRespuestas, leerRespuestasVf, type RespuestasVf } from "./repaso";

/** Cuántas respuestas guarda este navegador por materia (intentos y repasos). */
const RESPUESTAS = 300;

/** Las respuestas del verdadero o falso guardadas en este navegador, en orden de fecha. */
export function respuestasVfLocales(ambito: string, materia: string): RespuestasVf[] {
  try {
    const v = JSON.parse(localStorage.getItem(claveEvaluacion(ambito, materia, "respuestas")) ?? "null") as { respuestas?: unknown } | null;
    return Array.isArray(v?.respuestas) ? juntarRespuestas(v.respuestas.map(leerRespuestasVf).filter((r): r is RespuestasVf => r !== null)) : [];
  } catch {
    return [];
  }
}

/** Un id que no se repita entre navegadores. */
export const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

/** Guarda las respuestas en este navegador. Devuelve false si no se pudo (sin localStorage). */
export function guardarRespuestasVf(ambito: string, materia: string, r: RespuestasVf): boolean {
  try {
    const todas = juntarRespuestas(respuestasVfLocales(ambito, materia), [r]).slice(-RESPUESTAS);
    localStorage.setItem(claveEvaluacion(ambito, materia, "respuestas"), JSON.stringify({ respuestas: todas }));
    return true;
  } catch {
    return false;
  }
}
