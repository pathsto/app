// Un tramo sin evaluación se aprueba al terminar las clases que pide: todas o, con los niveles prendidos (docs/formato.md), las
// esenciales. Apenas pasa, este navegador lo guarda en gufa:<camino>:<tramo>/terminado, y desde ahí queda aprobado, también si
// el camino apaga los niveles, suma una clase o vuelve esencial una que no lo era, y si al tramo se le suma una evaluación.
// Va por camino y no por base: las clases hechas se comparten, y la aprobación no, porque otro camino que usa el mismo tramo
// puede pedir más.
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
  /** Si el camino tiene los niveles prendidos. */
  conNiveles?: true;
  /** Lo que pedía en este camino antes de cada cambio publicado que lo hizo pedir más (tramos-terminados.json). */
  terminados?: TerminadoHistorico[];
}

export interface TerminadoHistorico {
  /** ISO 8601: cuándo salió publicado el cambio. */
  hasta: string;
  /** Desde cuándo volvió a pedir lo de antes, si volvió. */
  vuelta?: string;
  /** Las clases que pedía: número → los ids de sus pasos. */
  clases: Record<string, string[]>;
  programa: number[];
  /** Si no vale una marca de esas clases guardada desde el cambio: es de una pestaña vieja. */
  tarde?: true;
}

/** Una aprobación: cuándo, qué clases pedía y cuáles tenía el programa, con las de profundizar. Así se sabe qué se sumó después. */
export interface MarcaTerminado {
  fecha: string;
  clases: number[];
  programa: number[];
}

/** Lo guardado de una clase: sus pasos completos y cuándo (EstadoLocal en avance.ts). */
type LeerClase = (ambito: string, clase: string) => { completos: string[]; fechas: Record<string, string> } | null | undefined;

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

/** Si todo su programa es para profundizar: no frena a los que lo piden, tampoco si tiene evaluación. */
export const soloProfundizar = (m: Pick<TramoDelPlan, "clasesEnPrograma" | "profundizar">) => m.clasesEnPrograma > 0 && (m.profundizar?.length ?? 0) >= m.clasesEnPrograma;

/**
 * Lo que pide hoy para aprobarlo: sus clases publicadas, sin las de profundizar, y si le falta publicar alguna. Si son todas
 * para profundizar, hay que terminarlas todas: nunca se aprueba por no tener nada que contar.
 */
export function loQuePide<C extends { numero: number }>(m: { clasesEnPrograma: number; clases: C[]; profundizar?: number[] }): { piden: C[]; sinPublicar: boolean } {
  const fuera = soloProfundizar(m) ? [] : (m.profundizar ?? []);
  const piden = m.clases.filter((c) => !fuera.includes(c.numero));
  return { piden, sinPublicar: piden.length < m.clasesEnPrograma - fuera.length };
}

/** La marca para guardar, si terminó todo lo que pide el tramo. fecha: cuándo completó el último paso, si se sabe. */
export function marcaDe(m: TramoDelPlan, hecha: (c: { id: string; pasos: number }) => boolean, fecha: string): MarcaTerminado | null {
  const { piden, sinPublicar } = loQuePide(m);
  if (!piden.length || sinPublicar || !piden.every(hecha)) return null;
  const orden = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
  return { fecha, clases: orden(piden.map((c) => c.numero)), programa: orden([...m.clases.map((c) => c.numero), ...(m.profundizar ?? [])]) };
}

/** Con una aprobación guardada: desde cuándo, qué clases publicadas, de las que pide hoy, le quedan por algo que cambió después y si se sumó una evaluación. */
export interface ProgramaAnterior<C = unknown> {
  /** La fecha de la aprobación más vieja. */
  fecha: string;
  /** Cuántas clases pedía ese día. */
  pedia: number;
  /** Cuántas publicadas le quedan sin hacer, de cualquier nivel y se vean o no. Una que ya se pedía y ahora tiene más pasos no cuenta: la hizo. */
  quedan: number;
  /** Ya estaban en el programa y pasaron a ser esenciales. Con los niveles apagados eso no se sabe, y no va ninguna. Una que ya se pedía
   *  y ahora tiene más pasos tampoco va. */
  esenciales: C[];
  /** No estaban en el programa. */
  nuevas: C[];
  /** Se sumó una evaluación y todavía no la pasó (lo agrega avance.ts). La marca se guarda solo mientras no hay. */
  evaluacion?: true;
}

export function programaAnterior<C extends { id: string; numero: number; pasos: number }>(m: TramoDelPlan & { clases: C[] }, marcas: MarcaTerminado[], hecha: (c: C) => boolean): ProgramaAnterior<C> | undefined {
  if (!marcas.length) return undefined;
  const conocidas = new Set(marcas.flatMap((x) => x.programa)), pedidas = new Set(marcas.flatMap((x) => x.clases));
  const quedan = loQuePide(m).piden.filter((c) => !m.profundizar?.includes(c.numero) && !hecha(c));
  const [{ fecha, clases }] = [...marcas].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
  return { fecha, pedia: clases.length, quedan: m.clases.filter((c) => !hecha(c) && !pedidas.has(c.numero)).length, esenciales: m.conNiveles ? quedan.filter((c) => conocidas.has(c.numero) && !pedidas.has(c.numero)) : [], nuevas: quedan.filter((c) => !conocidas.has(c.numero)) };
}

const leerLocal = (clave: string): MarcaTerminado[] => {
  try {
    return leerTerminado(JSON.parse(localStorage.getItem(clave) ?? "null"));
  } catch {
    return [];
  }
};

/** Las marcas de un tramo en este navegador, todas. Para saber si está aprobado, terminadoQueVale. */
export const terminadoLocal = (camino: string, tramo: string) => leerLocal(claveTerminado(camino, tramo));

const mismo = (x: MarcaTerminado, h: TerminadoHistorico) => x.clases.join() === Object.keys(h.clases).map(Number).sort((a, b) => a - b).join() && x.programa.join() === h.programa.join();

/**
 * Las marcas que aprueban: menos las de lo que el tramo pedía antes de un cambio, si son de cuando el cambio ya estaba publicado. Las guarda
 * una pestaña que quedó abierta con la página vieja. No se borran.
 */
export function terminadoQueVale(camino: string, m: Pick<TramoDelPlan, "id" | "terminados">): MarcaTerminado[] {
  const desde = (x: MarcaTerminado, fecha: string) => Date.parse(x.fecha) >= Date.parse(fecha);
  return terminadoLocal(camino, m.id).filter((x) => !(m.terminados ?? []).some((h) => h.tarde && mismo(x, h) && desde(x, h.hasta) && !(h.vuelta && desde(x, h.vuelta))));
}

/**
 * La marca de quien terminó lo que pedía antes de un cambio y no la tiene, por ejemplo porque lo hizo en dos dispositivos que se
 * juntaron después. Hace falta cada paso de los que se pedían, con su fecha, y que todas sean de antes de que el cambio saliera. Un paso sin
 * fecha no alcanza: no se supone nada. No dice nada de una evaluación que se haya sumado.
 */
export function recuperarTerminado(m: TramoDelPlan, leer: LeerClase): MarcaTerminado[] {
  return (m.terminados ?? []).flatMap((h): MarcaTerminado[] => {
    const pedidas = Object.keys(h.clases).map(Number).sort((a, b) => a - b);
    const fechas = pedidas.flatMap((n) => {
      const e = leer(m.ambito!, `${m.id}/${String(n).padStart(2, "0")}`), pasos = h.clases[n];
      return pasos.length ? pasos.map((p) => Date.parse(e?.completos.includes(p) ? (e.fechas[p] ?? "") : "")) : [NaN];
    });
    if (!m.ambito || !fechas.length || !fechas.every((f) => f < Date.parse(h.hasta))) return [];
    return [{ fecha: new Date(Math.max(...fechas)).toISOString(), clases: pedidas, programa: h.programa }];
  });
}

/** Guarda las que se pueden recuperar. Una guardada con fecha de antes no se toca. Lo llaman el camino, Mi avance y Evaluarte. */
export function guardarRecuperado(camino: string, m: TramoDelPlan, leer: LeerClase): void {
  if (!m.terminados?.length) return;
  const ya = terminadoLocal(camino, m.id), clave = (x: MarcaTerminado) => `${x.clases.join()}|${x.programa.join()}`;
  const nuevas = recuperarTerminado(m, leer).filter((x) => !ya.some((y) => clave(x) === clave(y) && Date.parse(y.fecha) <= Date.parse(x.fecha)));
  if (!nuevas.length) return;
  try {
    localStorage.setItem(claveTerminado(camino, m.id), JSON.stringify({ marcas: juntarTerminado(ya, nuevas) }));
  } catch {
    // Sin localStorage la página anda igual, solo que no queda guardado.
  }
}

/** Lo guardado de una clase en este navegador: cuántos pasos y cuándo completó el último (sin fecha, si no se sabe). */
export type Leer = (ambito: string, clase: string) => { pasos: number; fecha?: string } | undefined;

/**
 * Guarda que terminó un tramo sin evaluación (o que solo trae el examinador o la lista) en un camino, si es así y todavía no estaba. Una marca guardada no se toca.
 * Lo llaman la página de la clase al completar un paso, y el camino y Mi avance al abrirse, por si las clases se terminaron
 * entre dos dispositivos.
 */
export function guardarTerminado(camino: string, m: TramoDelPlan & { evaluacion?: ReglaEvaluacion }, leer: Leer): void {
  if (usaEvaluacion(m.evaluacion) || !m.ambito) return;
  const lee = (c: { id: string }) => leer(m.ambito!, c.id);
  const fechas = loQuePide(m).piden.map((c) => Date.parse(lee(c)?.fecha ?? ""));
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
