// Un tramo sin evaluación se aprueba al terminar sus clases esenciales, si el camino tiene los niveles prendidos (docs/formato.md).
// Apenas pasa, este navegador lo guarda en gufa:<camino>:<tramo>/terminado, así apagar los niveles o sumar una clase para
// profundizar no lo quita. Va por camino y no por base: las clases hechas se comparten, y la aprobación no, porque otro camino
// que usa el mismo tramo puede pedir más.
// Con «gufa:» y dos puntos, es parte del avance: viaja con «Llevar mi avance» y se borra con lo demás.
// Sin el sitio, así se prueba con node --test (tools/terminado.test.mjs).
import { usaEvaluacion, type ReglaEvaluacion } from "./aprobacion.ts";

/** Lo que hace falta de un tramo del plan (avance.ts). */
export interface TramoDelPlan {
  id: string;
  ambito?: string;
  clasesEnPrograma: number;
  clases: { id: string; numero: number; pasos: number }[];
  profundizar?: number[];
}

/** Una aprobación: cuándo, qué clases pedía y cuáles tenía el programa, con las de profundizar. */
export interface MarcaTerminado {
  fecha: string;
  clases: number[];
  programa: number[];
}

export const claveTerminado = (camino: string, tramo: string) => `gufa:${camino}:${tramo}/terminado`;

const numeros = (x: unknown): number[] | null => (Array.isArray(x) && x.length > 0 && x.every((n) => Number.isInteger(n)) ? [...new Set<number>(x)].sort((a, b) => a - b) : null);

/** Lo guardado ({ marcas: [{ fecha, clases, programa }] }), sin lo que no tenga forma. Una lista vacía no aprueba nada. */
export function leerTerminado(x: unknown): MarcaTerminado[] {
  const marcas = x && typeof x === "object" ? (x as { marcas?: unknown }).marcas : undefined;
  return (Array.isArray(marcas) ? marcas : []).flatMap((m): MarcaTerminado[] => {
    const clases = numeros(m?.clases), programa = numeros(m?.programa);
    if (!clases || !programa || typeof m.fecha !== "string" || !Number.isFinite(Date.parse(m.fecha))) return [];
    return [{ fecha: m.fecha, clases, programa }];
  });
}

/** Junta marcas: de las que dicen las mismas clases y el mismo programa, la fecha más vieja. */
export function juntarTerminado(...listas: MarcaTerminado[][]): MarcaTerminado[] {
  const por = new Map<string, MarcaTerminado>();
  for (const m of listas.flat()) {
    const k = `${m.clases.join()}|${m.programa.join()}`, ya = por.get(k);
    if (!ya || Date.parse(m.fecha) < Date.parse(ya.fecha)) por.set(k, m);
  }
  return [...por.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => m);
}

const profunda = (m: TramoDelPlan) => (c: { numero: number }) => !!m.profundizar?.includes(c.numero);

/**
 * La marca para guardar, si terminó todo lo que pide el tramo. Solo si tiene esenciales y también clases para profundizar: sin
 * esas, terminarlo vale igual con los niveles apagados y no hay nada que recordar.
 * fecha: cuándo completó el último paso, si se sabe.
 */
export function marcaDe(m: TramoDelPlan, hecha: (c: { id: string; pasos: number }) => boolean, fecha: string): MarcaTerminado | null {
  if (!m.profundizar?.length) return null;
  const piden = m.clases.filter((c) => !profunda(m)(c));
  if (!piden.length || piden.length < m.clasesEnPrograma - m.profundizar.length || !piden.every(hecha)) return null;
  const orden = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
  return { fecha, clases: orden(piden.map((c) => c.numero)), programa: orden([...m.clases.map((c) => c.numero), ...m.profundizar]) };
}

/**
 * La marca que aprueba hoy el tramo, la más vieja. Con clases para profundizar, una que ya pedía todas las esenciales de hoy. Sin
 * ellas (los niveles apagados), una de cuando el programa ya tenía todas las clases de hoy: una clase nueva vuelve a faltar.
 * De las clases sin publicar solo se sabe cuántas son, y alcanza porque se numeran de corrido.
 */
export function marcaQueAprueba(m: TramoDelPlan, marcas: MarcaTerminado[]): MarcaTerminado | undefined {
  const piden = m.clases.filter((c) => !profunda(m)(c));
  if (!piden.length) return undefined;
  const publicadas = piden.length >= m.clasesEnPrograma - (m.profundizar?.length ?? 0);
  const vale = (x: MarcaTerminado) =>
    m.profundizar?.length
      ? publicadas && piden.every((c) => x.clases.includes(c.numero))
      : m.clasesEnPrograma <= x.programa.length && piden.every((c) => x.programa.includes(c.numero));
  return marcas.filter(vale).sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha))[0];
}

const leerLocal = (clave: string): MarcaTerminado[] => {
  try {
    return leerTerminado(JSON.parse(localStorage.getItem(clave) ?? "null"));
  } catch {
    return [];
  }
};

/** Las marcas de un tramo en este navegador. */
export const terminadoLocal = (camino: string, tramo: string) => leerLocal(claveTerminado(camino, tramo));

/** Lo guardado de una clase en este navegador: cuántos pasos y cuándo completó el último (sin fecha, si no se sabe). */
export type Leer = (ambito: string, clase: string) => { pasos: number; fecha?: string } | undefined;

/**
 * Guarda que terminó un tramo sin evaluación (o que solo trae el examinador o la lista) en un camino, si es así y todavía no estaba. Una marca guardada no se toca.
 * Lo llaman la página de la clase al completar un paso, y el camino y Mi avance al abrirse, por si las clases se terminaron
 * entre dos dispositivos.
 */
export function guardarTerminado(camino: string, m: TramoDelPlan & { evaluacion?: ReglaEvaluacion }, leer: Leer): void {
  if (usaEvaluacion(m.evaluacion) || !m.ambito || !m.profundizar?.length) return;
  const lee = (c: { id: string }) => leer(m.ambito!, c.id);
  const fechas = m.clases.filter((c) => !profunda(m)(c)).map((c) => Date.parse(lee(c)?.fecha ?? ""));
  const ultima = Math.max(...fechas);
  const marca = marcaDe(m, (c) => c.pasos > 0 && (lee(c)?.pasos ?? 0) >= c.pasos, (Number.isFinite(ultima) ? new Date(ultima) : new Date()).toISOString());
  if (!marca) return;
  const ya = terminadoLocal(camino, m.id);
  if (ya.some((x) => x.clases.join() === marca.clases.join() && x.programa.join() === marca.programa.join())) return;
  try {
    localStorage.setItem(claveTerminado(camino, m.id), JSON.stringify({ marcas: juntarTerminado(ya, [marca]) }));
  } catch {
    // Sin localStorage la página anda igual, solo que no queda guardado.
  }
}
