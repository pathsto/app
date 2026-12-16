// Cuándo una materia con evaluación cuenta como «aprobada para vos» (DESAFIOS.md de la guía, sección 10): las tres cosas
// a la vez, sin promediar:
// - el verdadero o falso aprobado, si la materia tiene;
// - un intento de un caso y otro de su variante, en días distintos, cada uno con todos los criterios esenciales en
//   «logrado» o «destacado», y con evidencia: una casilla cuenta solo con la frase propia copiada al lado;
// - las pruebas de cada desafío escrito de la materia, si tiene: quien estudia las corre en su máquina y marca en la
//   página del desafío que pasaron (con la salida de la prueba si quiere, como evidencia).
// Es para quien estudia, sin supervisión: no es la aprobación de la carrera (desafíos, proyecto y evaluación final).
// Una materia puede tener una evaluación que cubre solo algunas clases (evaluacion.clases en materia.json, un tramo):
// entonces la regla aprueba esas clases y no la materia entera (ver avance.ts).
// Sin dependencias, así se prueba con node --test (tools/avance.test.mjs).
import { enLista, type T } from "./traductor.ts";

/** Lo que la materia pide, armado en el build desde materia.json y la lista (ver planConAvance en contenido.ts). */
export interface ReglaEvaluacion {
  /** Si tiene verdadero o falso. */
  verdaderoFalso: boolean;
  /** Los pares de caso y variante. Vacío si no tiene casos. */
  pares: { caso: string; variante: string }[];
  /** Los criterios de la lista, con los números de sus casillas (ver estructuraDeLista en tools/casos.mjs). */
  criterios: { logrado: number[]; destacado: number[] }[];
  /** Los criterios esenciales, por su posición en criterios (desde 0). */
  esenciales: number[];
  /** Los números de sus desafíos escritos. Vacío si no tiene. */
  desafios: number[];
  /**
   * El tramo: los números de las clases que cubre la evaluación, en orden. Si falta, cubre la materia entera. Cumplir la
   * regla aprueba esas clases, no la materia.
   */
  clases?: number[];
  /**
   * Los criterios de la lista (por posición) que ninguna clase publicada enseña todavía (ver cobertura.ts). No cuentan en
   * la devolución de un intento ni en el repaso; para aprobar, sí.
   */
  fuera?: number[];
}

/** Que pasó las pruebas de un desafío: lo marca quien estudia en la página del desafío. */
export interface PruebaDesafio {
  /** El número del desafío en materia.json. */
  desafio: number;
  /** ISO 8601: cuándo lo marcó. */
  fecha: string;
  /** La salida de la prueba, si la pegó. Puede estar vacía. */
  salida: string;
}

/** Un intento de la lista: de qué caso, cuándo y qué casillas marcó, con la frase que las prueba. */
export interface IntentoLista {
  /** Un id que pone el navegador, así subirlo dos veces no lo duplica. */
  id: string;
  caso: string;
  /** ISO 8601. */
  fecha: string;
  /** Número de casilla → la frase propia copiada al lado. Solo las marcadas. */
  casillas: Record<string, string>;
  /** La confianza anotada antes de comparar, de 1 a 5, una por pregunta del caso (null si no la anotó). */
  confianza: (number | null)[];
}

export interface DatosEvaluacion {
  /** Si aprobó el verdadero o falso alguna vez. */
  verdaderoFalso: boolean;
  intentos: IntentoLista[];
  /** Los desafíos cuyas pruebas pasó. */
  desafios: PruebaDesafio[];
}

/** Sin nada hecho todavía. */
export const sinDatos = (): DatosEvaluacion => ({ verdaderoFalso: false, intentos: [], desafios: [] });

export type NivelCriterio = "todavia-no" | "logrado" | "destacado";
export type Falta = "verdadero-falso" | "casos" | "desafios";

/** La materia sigue esta regla si tiene verdadero o falso o casos; si no, la de terminar las clases (avance.ts). */
export const usaEvaluacion = (r: ReglaEvaluacion | undefined): r is ReglaEvaluacion => !!r && (r.verdaderoFalso || r.pares.length > 0);

/** Una casilla cuenta si está marcada y tiene una frase. */
const cuenta = (casillas: Record<string, string>, i: number) => typeof casillas[String(i)] === "string" && casillas[String(i)].trim().length > 0;

/** Logrado: todas las casillas de «logrado» con frase. Destacado: además, alguna de «destacado». */
export function nivelDeCriterio(c: { logrado: number[]; destacado: number[] }, casillas: Record<string, string>): NivelCriterio {
  if (!c.logrado.length || !c.logrado.every((i) => cuenta(casillas, i))) return "todavia-no";
  return c.destacado.some((i) => cuenta(casillas, i)) ? "destacado" : "logrado";
}

/** Si un intento tiene todos los criterios esenciales en logrado o destacado. */
export function intentoSuficiente(r: ReglaEvaluacion, i: IntentoLista): boolean {
  return r.esenciales.length > 0 && r.esenciales.every((n) => r.criterios[n] && nivelDeCriterio(r.criterios[n], i.casillas) !== "todavia-no");
}

/** Si un intento tiene en logrado o destacado todos los criterios esenciales que ya se enseñaron (los que no están en fuera). */
export function intentoSuficienteEnLoDado(r: ReglaEvaluacion, i: IntentoLista): boolean {
  const dados = r.esenciales.filter((n) => !r.fuera?.includes(n));
  return dados.length > 0 && dados.every((n) => r.criterios[n] && nivelDeCriterio(r.criterios[n], i.casillas) !== "todavia-no");
}

/** El día de una fecha en la zona horaria de quien la mira: 2026-12-15. */
export function diaLocal(fecha: string): string {
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** El par de caso y variante que ya cumple: los dos suficientes y en días distintos. null si ninguno. */
export function parLogrado(r: ReglaEvaluacion, intentos: IntentoLista[]): { caso: IntentoLista; variante: IntentoLista } | null {
  const buenos = intentos.filter((i) => intentoSuficiente(r, i));
  for (const p of r.pares) {
    for (const a of buenos.filter((i) => i.caso === p.caso))
      for (const b of buenos.filter((i) => i.caso === p.variante)) {
        const da = diaLocal(a.fecha), db = diaLocal(b.fecha);
        if (da && db && da !== db) return { caso: a, variante: b };
      }
  }
  return null;
}

/** Qué le falta para que la materia cuente como aprobada para vos. Vacío: aprobada. */
export function faltaParaAprobar(r: ReglaEvaluacion, d: DatosEvaluacion): Falta[] {
  const falta: Falta[] = [];
  if (r.verdaderoFalso && !d.verdaderoFalso) falta.push("verdadero-falso");
  if (r.pares.length && !parLogrado(r, d.intentos)) falta.push("casos");
  if (desafiosPasados(r, d) < r.desafios.length) falta.push("desafios");
  return falta;
}

/** Cuántos de los desafíos de la materia tienen las pruebas pasadas. */
export const desafiosPasados = (r: { desafios: number[] }, d: { desafios?: PruebaDesafio[] } | undefined) =>
  r.desafios.filter((n) => d?.desafios?.some((p) => p.desafio === n)).length;

/**
 * Cuánto de la regla cumple, de 0 a 1, para pintar el cuadrado de Mi avance: cada cosa que pide vale lo mismo, los casos
 * valen la mitad con un intento suficiente de un caso o variante, y los desafíos, la parte de los que tienen las pruebas
 * pasadas.
 */
export function fraccionEvaluacion(r: ReglaEvaluacion, d: DatosEvaluacion): number {
  const partes: number[] = [];
  if (r.verdaderoFalso) partes.push(d.verdaderoFalso ? 1 : 0);
  if (r.pares.length) {
    const ids = new Set(r.pares.flatMap((p) => [p.caso, p.variante]));
    partes.push(parLogrado(r, d.intentos) ? 1 : d.intentos.some((i) => ids.has(i.caso) && intentoSuficiente(r, i)) ? 0.5 : 0);
  }
  if (r.desafios.length) partes.push(desafiosPasados(r, d) / r.desafios.length);
  return partes.length ? partes.reduce((a, b) => a + b, 0) / partes.length : 0;
}

/** Si hizo algo de la evaluación: para mostrar la materia en curso aunque no haya hecho pasos de las clases. */
export const empezoEvaluacion = (d: DatosEvaluacion | undefined) => !!d && (d.verdaderoFalso || d.intentos.length > 0 || d.desafios.length > 0);

/** Lee un intento guardado, tolerando lo que no tenga forma. null si no sirve. */
export function leerIntento(x: unknown): IntentoLista | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id || typeof o.caso !== "string" || typeof o.fecha !== "string" || !diaLocal(o.fecha)) return null;
  const casillas: Record<string, string> = {};
  if (o.casillas && typeof o.casillas === "object" && !Array.isArray(o.casillas)) {
    for (const [k, v] of Object.entries(o.casillas as Record<string, unknown>)) if (/^\d+$/.test(k) && typeof v === "string") casillas[k] = v;
  }
  const confianza = Array.isArray(o.confianza) ? o.confianza.map((c) => (Number.isInteger(c) && (c as number) >= 1 && (c as number) <= 5 ? (c as number) : null)) : [];
  return { id: o.id, caso: o.caso, fecha: o.fecha, casillas, confianza };
}

/** Cuánto puede tener la salida pegada de una prueba. */
export const MAX_SALIDA = 20_000;

/** Lee una prueba de desafío guardada, tolerando lo que no tenga forma. null si no sirve. */
export function leerPruebaDesafio(x: unknown): PruebaDesafio | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (!Number.isInteger(o.desafio) || (o.desafio as number) < 1 || (o.desafio as number) > 99 || typeof o.fecha !== "string" || !diaLocal(o.fecha)) return null;
  return { desafio: o.desafio as number, fecha: o.fecha, salida: typeof o.salida === "string" ? o.salida.slice(0, MAX_SALIDA) : "" };
}

/** Los números de clase agrupados en rangos seguidos: [1, 2, 3, 5] → [[1, 3], [5, 5]]. */
export function rangosDeClases(clases: number[]): [number, number][] {
  const rangos: [number, number][] = [];
  for (const n of [...new Set(clases)].sort((a, b) => a - b)) {
    const ultimo = rangos.at(-1);
    if (ultimo && n === ultimo[1] + 1) ultimo[1] = n;
    else rangos.push([n, n]);
  }
  return rangos;
}

/**
 * Un texto con las clases del tramo en {clases}: «Clases 1 a 7: aprobadas para vos.», «la clase 4». La clave es un
 * plural, que se elige con cuántas clases son (evaluarte.tramo.aprobada, avance.largo.faltaTramo…).
 */
export function textoTramo(t: T, clave: string, clases: number[], vars: Record<string, string | number> = {}): string {
  const lista = enLista(
    t.idioma,
    // Dos seguidas van sueltas («1 y 2»); desde tres, como rango («1 a 7»).
    rangosDeClases(clases).flatMap(([desde, hasta]) => (hasta - desde < 2 ? [...new Set([desde, hasta])].map(String) : [t("evaluarte.tramo.rango", { desde, hasta })])),
  );
  return t(clave, { ...vars, n: new Set(clases).size, clases: lista });
}
