// El aprobado combinado: en un tramo cuya evaluación cubre solo algunas clases, aprobar esas y terminar las demás que pide. Apenas
// pasa, este navegador lo guarda en gufa:<camino>:<tramo>/combinada, y desde ahí el tramo queda aprobado en ese camino aunque después
// la evaluación se amplíe. No da por aprobada la ampliada: dice qué se evaluó y qué se terminó.
// Va en una clave propia, y no en la de terminado.ts, porque una versión vieja del sitio borra los campos que no conoce.
// Quien no tiene la marca la recupera con lo guardado, si todo es de antes del cambio (programas-historicos.json).
// Es parte del avance: viaja con «Llevar mi avance» y se borra con lo demás.
// Sin el sitio, así se prueba con node --test (tools/combinada.test.mjs).
import { aprobadaEntera, aprobacionQueVale, aprobadaHistorica, faltaParaAprobar, fechaDeAprobacion, textoTramo, usaEvaluacion, type DatosEvaluacion, type MarcaAprobada, type ReglaEvaluacion } from "./aprobacion.ts";
import { loQuePide, soloProfundizar, type TramoDelPlan } from "./terminado.ts";
import type { Reversion } from "./reversiones.ts";
import type { T } from "./traductor.ts";

export interface MarcaCombinada {
  /** ISO 8601: cuándo se cumplió lo último que faltaba. */
  fecha: string;
  /**
   * Las clases que se evaluaron: las que cubría la evaluación que aprobó, sin las de profundizar si el camino tenía los niveles prendidos.
   * Vacío solo si todas las que cubría eran de esas y el tramo pedía otras: entonces cubria dice cuáles.
   */
  evaluadas: number[];
  /** Las demás que pedía el tramo, y terminó. Nunca las de profundizar. Vacío si no pedía ninguna más. */
  terminadas: number[];
  /**
   * Las que no pedía porque eran para profundizar, con los niveles prendidos: ni se evaluaron ni hacía falta terminarlas. Solo en las
   * marcas de claveEsencial, que conservan el tramo si los niveles se apagan. Una que el tramo sí pedía no va, aunque la prueba no
   * preguntara por ella: eso lo dice cubria.
   */
  optativas?: number[];
  /** Todas las que cubría la evaluación, si la prueba que aprobó no preguntó por alguna porque era para profundizar: dice cuál era. */
  cubria?: number[];
  /** No está comprobado que se hayan evaluado esas clases: el tramo sigue aprobado, sin decir cuáles (MarcaAprobada.sinCubre). */
  sinCubre?: true;
}

/** Lo que pedía un tramo en un camino hasta que se amplió su evaluación (programas-historicos.json). */
export interface ProgramaHistorico {
  /** Las versiones de la evaluación entre las que está el cambio. */
  de?: string;
  a?: string;
  /** ISO 8601: cuándo salió publicado el cambio. */
  hasta: string;
  /** Todavía no se sabe cuándo salió: hasta es una fecha segura de antes. Lo de después queda en suspenso (enSuspenso). */
  provisoria?: true;
  /** Las clases que cubría la evaluación. */
  evaluadas: number[];
  /** Las demás que pedía, si pedía: número de clase → los ids de sus pasos. */
  clases: Record<string, string[]>;
}

/** Un tramo del plan, con lo que hace falta para esto. */
export type TramoConEvaluacion = TramoDelPlan & { evaluacion?: ReglaEvaluacion; anteriores?: ProgramaHistorico[]; revertidas?: Reversion[] };

/** Lo guardado de una clase: sus pasos completos y cuándo (EstadoLocal en avance.ts). */
export type LeerClase = (ambito: string, clase: string) => { completos: string[]; fechas: Record<string, string> } | null | undefined;

export const claveCombinada = (camino: string, tramo: string) => `gufa:${camino}:${tramo}/combinada`;
/** Las que dicen qué era para profundizar. Van aparte: en la otra, una pestaña de antes de que existieran borraría las optativas al juntar. */
export const claveEsencial = (camino: string, tramo: string) => `gufa:${camino}:${tramo}/esencial`;

const ordenados = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
const numeros = (x: unknown): number[] | null => (Array.isArray(x) && x.length > 0 && x.every((n) => Number.isInteger(n)) ? ordenados(x) : null);
const mismas = (a: number[], b: number[]) => a.join() === b.join();
/** De qué es una marca: dos con lo mismo son la misma, y queda la más vieja. */
const de = (m: MarcaCombinada) => `${m.evaluadas.join()}|${m.terminadas.join()}|${m.sinCubre ?? ""}${m.optativas || m.cubria ? `|${m.optativas?.join() ?? ""}|${m.cubria?.join() ?? ""}` : ""}`;
const ms = (fecha: string | undefined) => Date.parse(fecha ?? "");

/** Lo guardado ({ marcas: [{ fecha, evaluadas, terminadas }] }), sin lo que no tenga forma. */
export function leerCombinada(x: unknown): MarcaCombinada[] {
  const marcas = x && typeof x === "object" ? (x as { marcas?: unknown }).marcas : undefined;
  return (Array.isArray(marcas) ? marcas : []).flatMap((m): MarcaCombinada[] => {
    const vacio = (x: unknown) => Array.isArray(x) && !x.length, optativas = numeros(m?.optativas), todas = numeros(m?.cubria);
    const evaluadas = todas && vacio(m.evaluadas) ? [] : numeros(m?.evaluadas), cubria = todas && evaluadas?.every((n) => todas.includes(n)) && evaluadas.length < todas.length ? todas : null, terminadas = vacio(m?.terminadas) ? [] : numeros(m?.terminadas);
    return evaluadas && terminadas && typeof m.fecha === "string" && Number.isFinite(ms(m.fecha)) ? [{ fecha: m.fecha, evaluadas, terminadas, ...(optativas ? { optativas } : {}), ...(cubria ? { cubria } : {}), ...(m.sinCubre === true ? { sinCubre: true as const } : {}) }] : [];
  });
}

/** Junta marcas: de las que dicen las mismas clases, la fecha más vieja. */
export function juntarCombinada(...listas: MarcaCombinada[][]): MarcaCombinada[] {
  const por = new Map<string, MarcaCombinada>();
  for (const m of listas.flat()) {
    const k = de(m), ya = por.get(k);
    if (!ya || ms(m.fecha) < ms(ya.fecha)) por.set(k, m);
  }
  return [...por.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => m);
}

/** Las que no se preguntan hoy: las de profundizar, salvo que lo sean todas las del tramo (clasesQueCuentan en tools/niveles.mjs). */
const sinPreguntarHoy = (m: TramoConEvaluacion) => (soloProfundizar(m) ? [] : (m.profundizar ?? []));

/**
 * Qué se evaluó de lo que cubría una evaluación, si las de profundizar no se preguntaron. Lo dice la prueba que aprobó: el nivel de una
 * clase puede haber cambiado después. Si no lo dice, no se preguntaron las de sinDato. Son optativas solo las que hoy el tramo no pide:
 * si las pide, haber aprobado sin que se pregunten no lo conserva cuando se le suma algo.
 */
export const loEvaluado = (m: TramoConEvaluacion, cubria: number[], aprobada: MarcaAprobada | undefined, sinDato: number[]): Pick<MarcaCombinada, "evaluadas" | "optativas" | "cubria"> => {
  const midio = aprobada?.prueba?.midio, sin = ordenados(cubria.filter((n) => (midio && !midio.niveles ? false : midio?.clases ? !midio.clases.includes(n) : sinDato.includes(n))));
  const optativas = sin.filter((n) => m.profundizar?.includes(n));
  return { evaluadas: ordenados(cubria.filter((n) => !sin.includes(n))), ...(optativas.length ? { optativas } : {}), ...(sin.length ? { cubria: ordenados(cubria) } : {}) };
};

/**
 * La marca para guardar, si hoy aprobó la evaluación de una parte y terminó las demás clases que pide el tramo. Quien tiene una
 * aprobación histórica o del tramo entero no la necesita: esa ya conserva el tramo, y no dice que se hayan evaluado esas clases.
 */
export function marcaDeHoy(m: TramoConEvaluacion, leer: LeerClase, datos: DatosEvaluacion | undefined, ahora = new Date()): MarcaCombinada | null {
  const cubre = m.evaluacion?.clases;
  if (!m.ambito || !usaEvaluacion(m.evaluacion) || !cubre?.length || !datos || aprobadaHistorica(datos) || aprobadaEntera(m.evaluacion, datos) || faltaParaAprobar(m.evaluacion, datos).length) return null;
  const { piden, sinPublicar } = loQuePide(m);
  const resto = piden.filter((c) => !cubre.includes(c.numero) && !m.profundizar?.includes(c.numero));
  // sinPublicar cuenta también las que cubre la evaluación, que no hace falta terminar.
  const faltaPublicar = sinPublicar && m.clasesEnPrograma - new Set([...cubre, ...(m.profundizar ?? [])]).size > resto.length;
  if (faltaPublicar) return null;
  const hechas = resto.map((c) => ({ c, e: leer(m.ambito!, c.id) }));
  if (!hechas.every(({ c, e }) => c.pasos > 0 && (e?.completos.length ?? 0) >= c.pasos)) return null;
  // Sin una aprobación comprobada de esas clases, aprobó con intentos que cubrían menos o que no dicen qué cubrían.
  const suya = aprobacionQueVale(m.evaluacion, datos), sinCubre = !suya || !!suya.sinCubre;
  const fechas = [suya?.fecha ?? fechaDeAprobacion(m.evaluacion, datos) ?? undefined, ...hechas.map(({ e }) => Object.values(e!.fechas).sort().at(-1))].map(ms);
  return { fecha: (fechas.every(Number.isFinite) ? new Date(Math.max(...fechas)) : ahora).toISOString(), ...loEvaluado(m, cubre, suya, sinPreguntarHoy(m)), terminadas: ordenados(resto.map((c) => c.numero)), ...(sinCubre ? { sinCubre: true as const } : {}) };
}

/** La misma marca, con las clases que el tramo no pidió por ser para profundizar. null si no las hay. */
function conOptativas(m: TramoConEvaluacion, x: MarcaCombinada): MarcaCombinada | null {
  const optativas = ordenados((m.profundizar ?? []).filter((n) => !x.evaluadas.includes(n) && !x.terminadas.includes(n)));
  return optativas.length ? { ...x, optativas } : null;
}

/**
 * Si el tramo está aprobado, y no solo las clases que cubre la evaluación: igual que en Mi avance (avance.ts). conserva: si ya lo
 * aprobó por terminar sus clases (terminado.ts) o con una marca combinada que vale, también si después cumplió la evaluación de hoy.
 */
export function tramoAprobado(r: ReglaEvaluacion, m: TramoConEvaluacion | undefined, leer: LeerClase, datos: DatosEvaluacion, conserva: boolean): boolean {
  if (conserva || aprobadaHistorica(datos) || aprobadaEntera(r, datos)) return true;
  if (faltaParaAprobar(r, datos).length) return false;
  return !r.clases?.length || (!!m && !!marcaDeHoy(m, leer, datos));
}

/**
 * Lo que consta de quien cumplió lo que pedía un programa: aprobó esa evaluación e hizo cada paso, con la fecha de lo último. Un paso
 * sin fecha, o una aprobación que no dice qué cubría, no alcanza: no se supone nada.
 */
function cumplio(m: TramoConEvaluacion, p: ProgramaHistorico, leer: LeerClase, datos: DatosEvaluacion | undefined): MarcaCombinada | null {
  const numerosDe = Object.keys(p.clases).map(Number);
  const aprobada = (datos?.aprobadas ?? []).filter((x) => !x.historica && !x.sinCubre && p.evaluadas.every((n) => x.clases?.includes(n)) && Number.isFinite(ms(x.fecha))).sort((a, b) => ms(a.fecha) - ms(b.fecha))[0];
  if (!m.ambito || !aprobada) return null;
  const fechas = numerosDe.flatMap((n) => {
    const e = leer(m.ambito!, `${m.id}/${String(n).padStart(2, "0")}`), pasos = p.clases[n];
    return pasos.length ? pasos.map((paso) => ms(e?.completos.includes(paso) ? e.fechas[paso] : undefined)) : [NaN];
  });
  if (!fechas.every(Number.isFinite)) return null;
  // Si su prueba dice que fue con niveles, pero no de qué clases, no se da por evaluada ninguna que hoy es para profundizar.
  return { fecha: new Date(Math.max(ms(aprobada.fecha), ...fechas)).toISOString(), ...loEvaluado(m, p.evaluadas, aprobada, aprobada.prueba?.midio ? sinPreguntarHoy(m) : []), terminadas: ordenados(numerosDe) };
}

/** Si la evaluación de una marca es la de un programa. */
const suEvaluacion = (x: MarcaCombinada, p: ProgramaHistorico) => mismas(ordenados(p.evaluadas), x.cubria ?? x.evaluadas);
/** Si una marca es de lo que pedía un programa: esa evaluación, y por lo menos esas clases, terminadas o para profundizar. */
const esDe = (x: MarcaCombinada, p: ProgramaHistorico) => suEvaluacion(x, p) && Object.keys(p.clases).every((n) => x.terminadas.includes(Number(n)) || !!x.optativas?.includes(Number(n)));
const esDeAntes = (x: MarcaCombinada, p: ProgramaHistorico) => ms(x.fecha) < ms(p.hasta);

/** Las marcas que se pueden recuperar: cumplió lo que se pedía, todo con fecha de antes del cambio. */
export function marcasRecuperadas(m: TramoConEvaluacion, leer: LeerClase, datos: DatosEvaluacion | undefined): MarcaCombinada[] {
  return (m.anteriores ?? []).flatMap((p): MarcaCombinada[] => {
    const x = cumplio(m, p, leer, datos);
    return x && esDeAntes(x, p) ? [x] : [];
  });
}

/** Lo que se muestra: qué se evaluó, qué se terminó y qué cubre la evaluación de hoy. */
export interface Combinada {
  /** Vacío si no se sabe, o si no se evaluó ninguna: entonces va cubria. */
  evaluadas: number[];
  /** Las que cubría, si todas eran para profundizar y no se evaluó ninguna. */
  cubria?: number[];
  terminadas: number[];
  ahora: number[];
  /** Cuándo cumplió lo que se pedía entonces. */
  fecha: string;
  /** La evaluación es la de hoy, y entonces no preguntó por todas sus clases (MarcaCombinada.cubria): lo que se evaluó es lo que dice acá. */
  deHoy?: true;
}

/** Las clases que cubre la evaluación de hoy. */
const cubreHoy = (m: TramoConEvaluacion, r: ReglaEvaluacion) => ordenados(r.clases?.length ? r.clases : [...m.clases.map((c) => c.numero), ...(m.profundizar ?? [])]);

/**
 * Si cumplió lo que se pedía antes de ampliar la evaluación, pero no se sabe si fue antes o después del cambio: la fecha del cambio
 * es provisoria y lo último que hizo es de esa fecha o posterior. Es para quien no tiene el tramo aprobado de otra forma, y lo mira
 * quien llama. No depende de nada que tenga que hacer: con la fecha efectiva, la próxima página que abra dice si vale.
 */
export function enSuspenso(m: TramoConEvaluacion, marcas: MarcaCombinada[], leer: LeerClase, datos: DatosEvaluacion | undefined): boolean {
  if (!usaEvaluacion(m.evaluacion) || !datos || !faltaParaAprobar(m.evaluacion, datos).length || combinadaQueVale(m, marcas)) return false;
  const ahora = cubreHoy(m, m.evaluacion);
  return (m.anteriores ?? []).some((p) => {
    if (!p.provisoria || !ahora.some((n) => !p.evaluadas.includes(n))) return false;
    const suya = cumplio(m, p, leer, datos);
    return [...marcas.filter((x) => esDe(x, p)), ...(suya ? [suya] : [])].some((x) => !esDeAntes(x, p));
  });
}

/**
 * Si aprobó el tramo con los niveles prendidos y hoy pide alguna de las clases que entonces eran para profundizar, porque el camino los
 * apagó o porque esa pasó a ser esencial. No dice que esas clases se hayan evaluado ni terminado. Si además pide una clase que entonces
 * no estaba en el programa, y que la evaluación de hoy no cubre, esa falta y la marca no vale. De las que no están publicadas se sabe
 * solo cuántas son.
 */
function pideLoOptativo(m: TramoConEvaluacion, x: MarcaCombinada, ahora: number[]): boolean {
  const { piden, sinPublicar } = loQuePide(m), publicadas = new Set(m.clases.map((c) => c.numero)), pedidas = new Set(piden.map((c) => c.numero));
  if (!x.optativas?.some((n) => !m.profundizar?.includes(n) && (publicadas.has(n) ? pedidas.has(n) : sinPublicar))) return false;
  if (!m.evaluacion?.clases?.length) return true;
  const conocidas = new Set([...(x.cubria ?? x.evaluadas), ...x.terminadas, ...x.optativas, ...ahora, ...(m.profundizar ?? [])]);
  return piden.every((c) => conocidas.has(c.numero)) && m.clasesEnPrograma <= conocidas.size;
}

/**
 * La marca que conserva el tramo, si la evaluación de hoy cubre más que la que aprobó, o si hoy pide lo que era para profundizar. Si
 * cubre más, tiene que ser de antes de que ese cambio saliera publicado, y tener terminadas todas las clases que se pedían entonces: una
 * de después es de una pestaña vieja, y a una de antes le puede faltar una clase que se sumó. Si el cambio todavía no está en
 * programas-historicos.json, no se sabe y vale.
 */
export function combinadaQueVale(m: TramoConEvaluacion, marcas: MarcaCombinada[]): Combinada | undefined {
  if (!usaEvaluacion(m.evaluacion)) return undefined;
  const ahora = cubreHoy(m, m.evaluacion);
  const vale = marcas.filter((x) => {
    const cubreMas = ahora.some((n) => !(x.cubria ?? x.evaluadas).includes(n)), suyos = (m.anteriores ?? []).filter((p) => suEvaluacion(x, p));
    if (cubreMas && suyos.length && !suyos.some((p) => esDeAntes(x, p) && esDe(x, p))) return false;
    return cubreMas || pideLoOptativo(m, x, ahora);
  });
  const una = vale.sort((a, b) => Number(!!a.sinCubre) - Number(!!b.sinCubre) || b.evaluadas.length - a.evaluadas.length || ms(a.fecha) - ms(b.fecha))[0];
  return una && { evaluadas: una.sinCubre ? [] : una.evaluadas, ...(!una.evaluadas.length && !una.sinCubre ? { cubria: una.cubria } : {}), terminadas: una.terminadas, ahora, fecha: una.fecha, ...(una.cubria && mismas(una.cubria, ahora) ? { deHoy: true as const } : {}) };
}

/**
 * Si aprobó la evaluación de hoy con intentos que cubrían todo lo de hoy. Quien la aprobó con otros sigue con lo que dice su
 * marca: no se nombran clases que no se evaluaron.
 */
export const evaluoLoDeHoy = (r: ReglaEvaluacion, d: DatosEvaluacion): boolean => {
  const suya = aprobacionQueVale(r, d);
  return !!suya && !suya.sinCubre && !faltaParaAprobar(r, d).length;
};

/**
 * Lo que va después de qué se evaluó (evaluarte.tramo.historica): «Terminaste las clases 8 a 15, que esa evaluación no incluía. Después se amplió…».
 * Si no se evaluó ninguna, empieza por las que cubría.
 */
export const textoCombinada = (t: T, c: Combinada): string => `${c.cubria ? `${textoTramo(t, "evaluarte.tramo.sinEvaluar", c.cubria)} ` : ""}${c.terminadas.length ? `${textoTramo(t, "evaluarte.tramo.terminadas", c.terminadas)} ` : ""}${c.ahora.some((n) => !c.evaluadas.includes(n)) ? textoTramo(t, "evaluarte.tramo.ampliada", c.ahora) : ""}`.trim();

const leerLocal = (clave: string): MarcaCombinada[] => {
  try {
    return leerCombinada(JSON.parse(localStorage.getItem(clave) ?? "null"));
  } catch {
    return [];
  }
};

/** Las marcas de un tramo en este navegador, también las que dicen qué era para profundizar. */
export const combinadaLocal = (camino: string, tramo: string): MarcaCombinada[] => [...leerLocal(claveCombinada(camino, tramo)), ...leerLocal(claveEsencial(camino, tramo)).filter((x) => x.optativas || x.cubria)];

/**
 * Guarda el aprobado combinado de un tramo en un camino, si se cumplió hoy o si se puede recuperar. De una guardada solo cambia la
 * fecha, si lo que llegó de otro dispositivo dice que se cumplió antes.
 * Lo llaman la página de la clase, las dos de la evaluación, el camino y Mi avance.
 */
export function guardarCombinada(camino: string, m: TramoConEvaluacion, leer: LeerClase, datos: DatosEvaluacion | undefined): void {
  const hoy = marcaDeHoy(m, leer, datos), deEsencial = hoy && (conOptativas(m, hoy) ?? (hoy.cubria && hoy));
  const marcas = [...(hoy ? [hoy] : []), ...marcasRecuperadas(m, leer, datos)];
  guardarEn(claveCombinada(camino, m.id), marcas.filter((x) => !x.cubria));
  guardarEsenciales(camino, m.id, [...(deEsencial ? [deEsencial] : []), ...marcas.filter((x) => x.cubria && x !== hoy)]);
}

/** Guarda marcas que dicen qué era para profundizar: las de hoy o las recuperadas (reversiones.ts). Las guardadas no se retiran. */
export const guardarEsenciales = (camino: string, tramo: string, marcas: MarcaCombinada[]): void => guardarEn(claveEsencial(camino, tramo), marcas);

function guardarEn(clave: string, marcas: MarcaCombinada[]): void {
  const ya = leerLocal(clave), nuevas = marcas.filter((x) => !ya.some((y) => de(x) === de(y) && ms(y.fecha) <= ms(x.fecha)));
  if (!nuevas.length) return;
  try {
    localStorage.setItem(clave, JSON.stringify({ marcas: juntarCombinada(ya, nuevas) }));
  } catch {
    // Sin localStorage la página anda igual, solo que no queda guardado.
  }
}
