// El aprobado combinado: en un tramo cuya evaluación cubre solo algunas clases, aprobar esas y terminar las demás que pide. Apenas
// pasa, este navegador lo guarda en gufa:<camino>:<tramo>/combinada, y desde ahí el tramo queda aprobado en ese camino aunque después
// la evaluación se amplíe. No da por aprobada la ampliada: dice qué se evaluó y qué se terminó.
// Va en una clave propia, y no en la de terminado.ts, porque una versión vieja del sitio borra los campos que no conoce.
// Quien no tiene la marca la recupera con lo guardado, si todo es de antes del cambio (programas-historicos.json).
// Es parte del avance: viaja con «Llevar mi avance» y se borra con lo demás.
// Sin el sitio, así se prueba con node --test (tools/combinada.test.mjs).
import { aprobacionQueVale, faltaParaAprobar, textoTramo, usaEvaluacion, type DatosEvaluacion, type ReglaEvaluacion } from "./aprobacion.ts";
import { loQuePide, type TramoDelPlan } from "./terminado.ts";
import type { T } from "./traductor.ts";

export interface MarcaCombinada {
  /** ISO 8601: cuándo se cumplió lo último que faltaba. */
  fecha: string;
  /** Las clases que cubría la evaluación que aprobó. */
  evaluadas: number[];
  /** Las demás que pedía el tramo, y terminó. Nunca las de profundizar. */
  terminadas: number[];
}

/** Lo que pedía un tramo en un camino hasta que se amplió su evaluación (programas-historicos.json). */
export interface ProgramaHistorico {
  /** ISO 8601: cuándo salió publicado el cambio. */
  hasta: string;
  /** Las clases que cubría la evaluación. */
  evaluadas: number[];
  /** Las demás que pedía: número de clase → los ids de sus pasos. */
  clases: Record<string, string[]>;
}

/** Un tramo del plan, con lo que hace falta para esto. */
export type TramoConEvaluacion = TramoDelPlan & { evaluacion?: ReglaEvaluacion; anteriores?: ProgramaHistorico[] };

/** Lo guardado de una clase: sus pasos completos y cuándo (EstadoLocal en avance.ts). */
export type LeerClase = (ambito: string, clase: string) => { completos: string[]; fechas: Record<string, string> } | null | undefined;

export const claveCombinada = (camino: string, tramo: string) => `gufa:${camino}:${tramo}/combinada`;

const ordenados = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
const numeros = (x: unknown): number[] | null => (Array.isArray(x) && x.length > 0 && x.every((n) => Number.isInteger(n)) ? ordenados(x) : null);
const mismas = (a: number[], b: number[]) => a.join() === b.join();
const ms = (fecha: string | undefined) => Date.parse(fecha ?? "");

/** Lo guardado ({ marcas: [{ fecha, evaluadas, terminadas }] }), sin lo que no tenga forma. */
export function leerCombinada(x: unknown): MarcaCombinada[] {
  const marcas = x && typeof x === "object" ? (x as { marcas?: unknown }).marcas : undefined;
  return (Array.isArray(marcas) ? marcas : []).flatMap((m): MarcaCombinada[] => {
    const evaluadas = numeros(m?.evaluadas), terminadas = numeros(m?.terminadas);
    return evaluadas && terminadas && typeof m.fecha === "string" && Number.isFinite(ms(m.fecha)) ? [{ fecha: m.fecha, evaluadas, terminadas }] : [];
  });
}

/** Junta marcas: de las que dicen las mismas clases, la fecha más vieja. */
export function juntarCombinada(...listas: MarcaCombinada[][]): MarcaCombinada[] {
  const por = new Map<string, MarcaCombinada>();
  for (const m of listas.flat()) {
    const k = `${m.evaluadas.join()}|${m.terminadas.join()}`, ya = por.get(k);
    if (!ya || ms(m.fecha) < ms(ya.fecha)) por.set(k, m);
  }
  return [...por.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => m);
}

/** La marca para guardar, si hoy aprobó la evaluación de una parte y terminó las demás clases que pide el tramo. */
export function marcaDeHoy(m: TramoConEvaluacion, leer: LeerClase, datos: DatosEvaluacion | undefined, ahora = new Date()): MarcaCombinada | null {
  const cubre = m.evaluacion?.clases;
  if (!m.ambito || !usaEvaluacion(m.evaluacion) || !cubre?.length || !datos || faltaParaAprobar(m.evaluacion, datos).length) return null;
  const { piden, sinPublicar } = loQuePide(m);
  const resto = piden.filter((c) => !cubre.includes(c.numero) && !m.profundizar?.includes(c.numero));
  // sinPublicar cuenta también las que cubre la evaluación, que no hace falta terminar.
  const faltaPublicar = sinPublicar && m.clasesEnPrograma - new Set([...cubre, ...(m.profundizar ?? [])]).size > resto.length;
  if (!resto.length || faltaPublicar) return null;
  const hechas = resto.map((c) => ({ c, e: leer(m.ambito!, c.id) }));
  if (!hechas.every(({ c, e }) => c.pasos > 0 && (e?.completos.length ?? 0) >= c.pasos)) return null;
  const fechas = [aprobacionQueVale(m.evaluacion, datos)?.fecha, ...hechas.map(({ e }) => Object.values(e!.fechas).sort().at(-1))].map(ms);
  return { fecha: (fechas.every(Number.isFinite) ? new Date(Math.max(...fechas)) : ahora).toISOString(), evaluadas: ordenados(cubre), terminadas: ordenados(resto.map((c) => c.numero)) };
}

/**
 * Las marcas que se pueden recuperar: había aprobado esa evaluación y hecho cada paso que se pedía, todo con fecha de antes del
 * cambio. Un paso sin fecha, o una aprobación que no dice qué cubría, no alcanza: no se supone nada.
 */
export function marcasRecuperadas(m: TramoConEvaluacion, leer: LeerClase, datos: DatosEvaluacion | undefined): MarcaCombinada[] {
  return (m.anteriores ?? []).flatMap((p): MarcaCombinada[] => {
    const antes = (fecha: string | undefined) => ms(fecha) < ms(p.hasta), numerosDe = Object.keys(p.clases).map(Number);
    const aprobada = (datos?.aprobadas ?? []).filter((x) => !x.historica && !x.sinCubre && p.evaluadas.every((n) => x.clases?.includes(n)) && antes(x.fecha)).sort((a, b) => ms(a.fecha) - ms(b.fecha))[0];
    if (!m.ambito || !aprobada || !numerosDe.length) return [];
    const fechas = numerosDe.flatMap((n) => {
      const e = leer(m.ambito!, `${m.id}/${String(n).padStart(2, "0")}`), pasos = p.clases[n];
      return pasos.length ? pasos.map((paso) => (e?.completos.includes(paso) ? e.fechas[paso] : undefined)) : [undefined];
    });
    if (!fechas.every(antes)) return [];
    return [{ fecha: new Date(Math.max(ms(aprobada.fecha), ...fechas.map(ms))).toISOString(), evaluadas: ordenados(p.evaluadas), terminadas: ordenados(numerosDe) }];
  });
}

/** Lo que se muestra: qué se evaluó, qué se terminó y qué cubre la evaluación de hoy. */
export interface Combinada {
  evaluadas: number[];
  terminadas: number[];
  ahora: number[];
}

/**
 * La marca que conserva el tramo, si la evaluación de hoy cubre más que la que aprobó. Una de después de que ese cambio saliera
 * publicado es de una pestaña vieja, y no vale. Si el cambio todavía no está en programas-historicos.json, no se sabe y vale.
 */
export function combinadaQueVale(m: TramoConEvaluacion, marcas: MarcaCombinada[]): Combinada | undefined {
  if (!usaEvaluacion(m.evaluacion)) return undefined;
  const ahora = ordenados(m.evaluacion.clases?.length ? m.evaluacion.clases : [...m.clases.map((c) => c.numero), ...(m.profundizar ?? [])]);
  const vale = marcas.filter((x) => {
    const suyos = (m.anteriores ?? []).filter((p) => mismas(ordenados(p.evaluadas), x.evaluadas) && mismas(ordenados(Object.keys(p.clases).map(Number)), x.terminadas)).map((p) => ms(p.hasta));
    return ahora.some((n) => !x.evaluadas.includes(n)) && (!suyos.length || ms(x.fecha) < Math.max(...suyos));
  });
  const una = vale.sort((a, b) => b.evaluadas.length - a.evaluadas.length || ms(a.fecha) - ms(b.fecha))[0];
  return una && { evaluadas: una.evaluadas, terminadas: una.terminadas, ahora };
}

/** «Terminaste las clases 8 a 15, que esa evaluación no incluía. Después se amplió…». Va después de qué se evaluó (evaluarte.tramo.historica). */
export const textoCombinada = (t: T, c: Combinada): string => `${textoTramo(t, "evaluarte.tramo.terminadas", c.terminadas)} ${textoTramo(t, "evaluarte.tramo.ampliada", c.ahora)}`;

/** Las marcas de un tramo en este navegador. */
export function combinadaLocal(camino: string, tramo: string): MarcaCombinada[] {
  try {
    return leerCombinada(JSON.parse(localStorage.getItem(claveCombinada(camino, tramo)) ?? "null"));
  } catch {
    return [];
  }
}

/**
 * Guarda el aprobado combinado de un tramo en un camino, si se cumplió hoy o si se puede recuperar. Una marca guardada no se toca.
 * Lo llaman la página de la clase, las dos de la evaluación, el camino y Mi avance.
 */
export function guardarCombinada(camino: string, m: TramoConEvaluacion, leer: LeerClase, datos: DatosEvaluacion | undefined): void {
  const hoy = marcaDeHoy(m, leer, datos), ya = combinadaLocal(camino, m.id);
  const nuevas = [...(hoy ? [hoy] : []), ...marcasRecuperadas(m, leer, datos)].filter((x) => !ya.some((y) => mismas(x.evaluadas, y.evaluadas) && mismas(x.terminadas, y.terminadas)));
  if (!nuevas.length) return;
  try {
    localStorage.setItem(claveCombinada(camino, m.id), JSON.stringify({ marcas: juntarCombinada(ya, nuevas) }));
  } catch {
    // Sin localStorage la página anda igual, solo que no queda guardado.
  }
}
