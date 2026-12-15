// En el navegador: las respuestas del verdadero o falso, afirmación por afirmación, para la cola de repaso (repaso.ts).
// Se guardan en este navegador (gufa:<ámbito>:<materia>/evaluacion:respuestas) y, con sesión, en la cuenta
// (POST /api/respuestas-vf). Lo que se guardó sin cuenta se suma al entrar (avance-cliente.ts).
import { api, yo } from "./api";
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

/**
 * Guarda las respuestas en este navegador y, si hay sesión, en la cuenta. Devuelve dónde quedaron: "cuenta", "navegador"
 * (sin sesión) o "error" (con sesión, pero la cuenta no las recibió; quedan en el navegador y se suben al entrar).
 */
export async function guardarRespuestasVf(ambito: string, materia: string, version: string, r: RespuestasVf): Promise<"cuenta" | "navegador" | "error"> {
  try {
    const todas = juntarRespuestas(respuestasVfLocales(ambito, materia), [r]).slice(-RESPUESTAS);
    localStorage.setItem(claveEvaluacion(ambito, materia, "respuestas"), JSON.stringify({ respuestas: todas }));
  } catch {
    // Sin localStorage queda solo en la cuenta, si hay sesión.
  }
  if (!(await yo())) return "navegador";
  try {
    await api("/respuestas-vf", { body: { carrera: ambito, materia, version, ...r } });
    return "cuenta";
  } catch {
    return "error";
  }
}

/** Las respuestas de la cuenta tal como vienen de GET /api/evaluaciones. */
export type RespuestasDeCuenta = RespuestasVf & { carrera: string; materia: string };

/** Las respuestas de la cuenta de una materia, leídas con la misma tolerancia que las del navegador. */
export const deLaMateria = (todas: RespuestasDeCuenta[] | undefined, ambito: string, materia: string): RespuestasVf[] =>
  (todas ?? []).filter((x) => x.carrera === ambito && x.materia === materia).map(leerRespuestasVf).filter((r): r is RespuestasVf => r !== null);
