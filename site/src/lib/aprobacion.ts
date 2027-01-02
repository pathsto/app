// Cuándo una materia con evaluación cuenta como «aprobada para vos» (DESAFIOS.md de la guía, sección 10): las dos cosas
// a la vez, sin promediar:
// - el verdadero o falso aprobado, si la materia tiene;
// - un intento de un caso y otro de su variante, en días distintos, cada uno con todos los criterios esenciales en
//   «logrado» o «destacado», y con evidencia: una casilla cuenta solo con la frase propia copiada al lado.
// Los desafíos son para practicar: que pasó sus pruebas se guarda y se muestra, pero no cuenta acá.
// Es para quien estudia, sin supervisión: no es un título.
// Una materia puede tener una evaluación que cubre solo algunas clases (evaluacion.clases en materia.json, un tramo):
// entonces la regla aprueba esas clases y no la materia entera (ver avance.ts).
// Solo depende de tools/verdadero-falso.mjs y traductor.ts, así se prueba con node --test (tools/avance.test.mjs).
import { criterioDe } from "../../../tools/verdadero-falso.mjs";
import { enLista, type T } from "./traductor.ts";
import { leerMedida, type Medida } from "./medida.ts";
import type { AvisoPrueba, Posiciones } from "./versiones.ts";

/** Lo que la materia pide, armado en el build desde materia.json y la lista (ver planConAvance en contenido.ts). */
export interface ReglaEvaluacion {
  /** Si tiene verdadero o falso. */
  verdaderoFalso: boolean;
  /** Los pares de caso y variante. Vacío si no tiene casos. */
  pares: { caso: string; variante: string; consigna_incierta?: string[] }[];
  /** La huella de hoy de cada caso con consigna_incierta, para saber si un intento es de otra versión (versiones.ts). Falta si no hay ninguno. */
  consignas?: Record<string, string>;
  /** Los criterios de la lista, con los números de sus casillas (ver estructuraDeLista en tools/casos.mjs). */
  criterios: { logrado: number[]; destacado: number[] }[];
  /** Los criterios esenciales, por su posición en criterios (desde 0). */
  esenciales: number[];
  /**
   * El tramo: los números de las clases que cubre la evaluación, en orden. Si falta, cubre la materia entera. Cumplir la
   * regla aprueba esas clases, no la materia.
   */
  clases?: number[];
  /** Si cubre la materia entera, cuáles son hoy sus clases: haber aprobado una evaluación que las nombraba es lo mismo. */
  todas?: number[];
  /**
   * Los criterios de la lista (por posición) que ninguna clase publicada enseña todavía (ver cobertura.ts). No cuentan en
   * la devolución de un intento ni en el repaso; para aprobar, sí.
   */
  fuera?: number[];
  /** Qué pedía en cada versión, para leer los intentos guardados (versiones.ts). Falta si el tramo no las tiene. */
  posiciones?: Posiciones;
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
  /** Qué cubría la evaluación al guardarlo. Falta en los de antes. */
  cubre?: Cubre;
  /**
   * Los criterios, por posición, a los que después se les sumaron casillas que ese día no se pedían, y cuántas: «nuevo» si el criterio
   * entero no estaba, 0 si no se sabe. No se guarda: sale de leerlo con la lista de hoy (versiones.ts).
   */
  cambiados?: Record<number, number | "nuevo">;
}

/** Lo que cubre una evaluación: los números de sus clases, o el tramo entero. */
export type Cubre = number[] | "todo";

/**
 * Que se cumplió la regla alguna vez: se guarda la primera vez y queda, aunque después se recorten los intentos o cambie lo
 * que pide la evaluación. clases: el tramo que cubría la evaluación (ReglaEvaluacion.clases); si falta, la materia entera.
 */
export interface MarcaAprobada {
  /** ISO 8601: cuándo se cumplió, según los intentos. */
  fecha: string;
  clases?: number[];
  /** El intento del verdadero o falso con el que se aprobó, para saber más adelante qué prueba era aunque se recorten los intentos. */
  prueba?: Prueba;
  /**
   * Salió de intentos que no dicen qué cubría la evaluación (o, en las guardadas antes, de alguno de cuando cubría menos): el tramo sigue
   * aprobado, pero no está comprobado que se haya evaluado todo lo que nombra la marca.
   */
  sinCubre?: true;
  /**
   * Solo en memoria, nunca se guarda: es de cuando la evaluación decía cubrir el tramo entero y cubría estas clases
   * (evaluaciones-historicas.json). El tramo sigue aprobado; la evaluación cuenta solo para esas. Sin clases (vacío), no se sabe cuáles.
   */
  historica?: true;
}

/** Lo que dice de su prueba un intento aprobado del verdadero o falso. Lo que un intento viejo no dice, falta: no se supone. */
export type Prueba = Pick<Intento, "fecha" | "puntaje" | "total" | "aprueba" | "criterios" | "minimo" | "cubre" | "version" | "midio">;

export interface DatosEvaluacion {
  /** Si aprobó el verdadero o falso alguna vez. */
  verdaderoFalso: boolean;
  /** Cuándo aprobó el verdadero o falso por primera vez, si se sabe. */
  verdaderoFalsoFecha?: string;
  /** Las aprobaciones ya guardadas. */
  aprobadas?: MarcaAprobada[];
  /** Si además hay intentos que no cuentan para lo que hoy cubre la evaluación (conAlcance): empezó, aunque no se note en lo demás. */
  deAntes?: true;
  intentos: IntentoLista[];
  /** Los desafíos cuyas pruebas pasó. */
  desafios: PruebaDesafio[];
  /** Si aprobó la prueba con una versión que no mide todo lo de hoy, o no se sabe con cuál (versiones.ts). */
  avisoPrueba?: AvisoPrueba;
}

/** Lo que mira la regla: los desafíos se guardan y se muestran, pero no cuentan para aprobar. */
type LoQueCuenta = Pick<DatosEvaluacion, "verdaderoFalso" | "verdaderoFalsoFecha" | "aprobadas" | "intentos">;

/** Sin nada hecho todavía. */
export const sinDatos = (): DatosEvaluacion => ({ verdaderoFalso: false, intentos: [], desafios: [] });

export type NivelCriterio = "todavia-no" | "logrado" | "destacado";
export type Falta = "verdadero-falso" | "casos";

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

/** Qué le falta para cumplir hoy la regla, con los intentos guardados. */
function faltaHoy(r: ReglaEvaluacion, d: LoQueCuenta): Falta[] {
  const falta: Falta[] = [];
  if (r.verdaderoFalso && !d.verdaderoFalso) falta.push("verdadero-falso");
  if (r.pares.length && !parLogrado(r, d.intentos)) falta.push("casos");
  return falta;
}

/** Qué le falta para que la materia cuente como aprobada para vos. Vacío: aprobada, hoy o antes (ver MarcaAprobada). */
export function faltaParaAprobar(r: ReglaEvaluacion, d: LoQueCuenta): Falta[] {
  const falta = faltaHoy(r, d);
  return falta.length && aprobacionQueVale(r, d) ? [] : falta;
}

/** Qué cubre la evaluación, para anotarlo en cada intento. */
export const cubreDe = (r: ReglaEvaluacion): Cubre => (r.clases?.length ? r.clases : "todo");

/** Si lo que cubría alcanza para lo que cubre hoy la regla: las mismas clases o más. */
export const alcanza = (r: ReglaEvaluacion, c: Cubre) => {
  const pide = r.clases?.length ? r.clases : r.todas;
  return c === "todo" || (!!pide?.length && pide.every((n) => c.includes(n)));
};

const leerCubre = (x: unknown): Cubre | undefined => (x === "todo" || (Array.isArray(x) && x.length > 0 && x.every((n) => Number.isInteger(n))) ? (x as Cubre) : undefined);

/** Si un intento dice que la evaluación ya cubría lo de hoy: true o false; undefined si es de antes y no lo dice. */
export const cubriaLoDeHoy = (r: ReglaEvaluacion, i: { cubre?: unknown }): boolean | undefined => {
  const c = leerCubre(i.cubre);
  return c && alcanza(r, c);
};

/** La aprobación guardada que cubre lo que cubre la regla (las mismas clases o más): una comprobada antes que una sinCubre, y la más vieja. */
export function aprobacionQueVale(r: ReglaEvaluacion, d: LoQueCuenta): MarcaAprobada | undefined {
  return (d.aprobadas ?? []).filter((m) => alcanza(r, m.clases ?? "todo")).sort((a, b) => Number(!!a.sinCubre) - Number(!!b.sinCubre) || Date.parse(a.fecha) - Date.parse(b.fecha))[0];
}

/**
 * Si de una aprobación no se sabe qué clases cubría la evaluación (sinCubre), y tampoco lo dice el aviso de su prueba: si ese aviso
 * nombra qué se evaluó, no se puede decir además que no quedó registrado.
 */
export const sinAlcance = (m: Pick<MarcaAprobada, "sinCubre"> | undefined, aviso: AvisoPrueba | undefined): boolean => !!m?.sinCubre && (!aviso || aviso.tipo === "desconocida" || aviso.tipo === "sinRegistro");

/**
 * La aprobación guardada, si lo que se aprobó puede no ser lo que se pide hoy: con los intentos de este navegador hoy no
 * cumpliría la regla (cambió, o los intentos ya no están), o la cumple con intentos de cuando la evaluación cubría menos o que
 * no dicen qué cubría. Las páginas dicen la fecha, para no dar por evaluado lo que se haya sumado después.
 */
export function aprobadaAntes(r: ReglaEvaluacion, d: LoQueCuenta): MarcaAprobada | undefined {
  const vale = aprobacionQueVale(r, d);
  if (faltaHoy(r, d).length) return vale;
  if (vale) return vale.sinCubre ? vale : undefined;
  return [...(d.aprobadas ?? [])].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))[0];
}

/** La aprobación del tramo entero, si la evaluación ahora cubre solo algunas clases: el tramo sigue aprobado. Una comprobada antes que una sinCubre. */
export const aprobadaEntera = (r: ReglaEvaluacion, d: LoQueCuenta | undefined): MarcaAprobada | undefined => {
  const enteras = r.clases?.length ? (d?.aprobadas ?? []).filter((m) => !m.clases) : [];
  return enteras.find((m) => !m.sinCubre) ?? enteras[0];
};

/** La aprobación del tramo de cuando la evaluación decía cubrirlo entero y no era así (MarcaAprobada.historica). */
export const aprobadaHistorica = (d: Pick<LoQueCuenta, "aprobadas"> | undefined): MarcaAprobada | undefined => d?.aprobadas?.find((m) => m.historica);

/**
 * Con una aprobación histórica, qué clases se evaluaron: las de la aprobación comprobada que más cubre, si suma alguna, o las que
 * dice la histórica (vacío si no se sabe). corregida: son las de la histórica, y va la explicación de qué se corrigió.
 */
export function evaluadasConHistorica(d: Pick<LoQueCuenta, "aprobadas"> | undefined): { clases: number[]; corregida: boolean } | undefined {
  const historica = aprobadaHistorica(d);
  if (!historica) return undefined;
  const suyas = historica.clases ?? [];
  const mas = d!.aprobadas!.flatMap((m) => (!m.historica && !m.sinCubre && m.clases?.some((n) => !suyas.includes(n)) ? [m.clases] : [])).sort((a, b) => b.length - a.length)[0];
  return { clases: mas ?? suyas, corregida: !mas && suyas.length > 0 };
}

/** Si aprobó la evaluación de hoy con una aprobación que no es histórica y que cubre más que ella: lo que se muestra es esa. */
export const superaLaHistorica = (r: ReglaEvaluacion, d: Pick<LoQueCuenta, "aprobadas"> | undefined): boolean =>
  !!d?.aprobadas?.some((m) => !m.historica && !m.sinCubre && !!m.clases && alcanza(r, m.clases) && m.clases.some((n) => !aprobadaHistorica(d)?.clases?.includes(n)));

/** Cuándo se cumplió la regla por primera vez, según los intentos. null si no se cumple o si no se puede saber cuándo. */
export function fechaDeAprobacion(r: ReglaEvaluacion, d: LoQueCuenta): string | null {
  if (!usaEvaluacion(r) || faltaHoy(r, d).length) return null;
  const ms: number[] = [];
  if (r.verdaderoFalso) ms.push(Date.parse(d.verdaderoFalsoFecha ?? ""));
  if (r.pares.length) {
    // El primer día en que hubo un par: se suman los intentos de a uno, del más viejo al último.
    const enOrden = [...d.intentos].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
    const n = enOrden.findIndex((_, i) => parLogrado(r, enOrden.slice(0, i + 1)));
    ms.push(Date.parse(enOrden[n]?.fecha ?? ""));
  }
  const ultima = Math.max(...ms);
  return Number.isFinite(ultima) ? new Date(ultima).toISOString() : null;
}

/** Las aprobaciones guardadas ({ marcas: [{ fecha, clases? }] }), tolerando lo que no tenga forma. */
export function leerMarcas(x: unknown): MarcaAprobada[] {
  const marcas = x && typeof x === "object" ? (x as { marcas?: unknown }).marcas : undefined;
  return (Array.isArray(marcas) ? marcas : []).flatMap((m): MarcaAprobada[] => {
    if (!m || typeof m !== "object" || typeof m.fecha !== "string" || !Number.isFinite(Date.parse(m.fecha))) return [];
    const prueba = pruebaDe(m.prueba), con = { ...(prueba ? { prueba } : {}), ...(m.sinCubre === true ? { sinCubre: true as const } : {}) };
    if (m.clases === undefined) return [{ fecha: m.fecha, ...con }];
    // Con unas clases que no se entienden no se sabe qué cubría: no se toma como la materia entera.
    if (!Array.isArray(m.clases) || !m.clases.length || !m.clases.every((n: unknown) => Number.isInteger(n))) return [];
    return [{ fecha: m.fecha, clases: [...new Set<number>(m.clases)].sort((a, b) => a - b), ...con }];
  });
}

/** Junta aprobaciones: de las que cubren lo mismo, la fecha más vieja (las sinCubre, aparte); con la misma fecha, la que dice más de su prueba (y si dicen lo mismo, siempre la misma, en cualquier dispositivo). */
export function juntarMarcas(...listas: MarcaAprobada[][]): MarcaAprobada[] {
  const porClases = new Map<string, MarcaAprobada>();
  for (const m of listas.flat()) {
    const k = (m.clases?.join() ?? "") + (m.sinCubre ? "?" : "");
    const ya = porClases.get(k);
    const antes = ya ? Date.parse(m.fecha) - Date.parse(ya.fecha) : -1, dice = (x: MarcaAprobada) => Object.keys(x.prueba ?? {}).length;
    const mas = ya ? dice(m) - dice(ya) || (JSON.stringify(m.prueba ?? 0) < JSON.stringify(ya.prueba ?? 0) ? 1 : 0) : 1;
    if (!ya || antes < 0 || (antes === 0 && mas > 0)) porClases.set(k, m);
  }
  return [...porClases.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => m);
}

/** Un intento del verdadero o falso, como lo guarda el navegador. */
export interface Intento {
  fecha: string;
  puntaje: number;
  total: number;
  aprueba: number;
  aprobado: boolean;
  /** Si fue una prueba de lo enseñado hasta ahora, sin todos los criterios: no aprueba. */
  parcial?: boolean;
  /** Qué cubría la evaluación al rendirlo. Falta en los de antes. */
  cubre?: Cubre;
  /** Cuántos criterios tenía la prueba y cuánto había que sumar en cada uno. Faltan en los de antes. */
  criterios?: number;
  minimo?: number;
  /** La versión de la evaluación al rendirlo (versiones.ts). Falta en los de antes. */
  version?: string;
  /** Si fue con niveles, qué clases evaluó y qué revisión de cada criterio (medida.ts). Falta en los de antes: no se sabe. */
  midio?: Medida;
}

const CAMPOS_PRUEBA = ["puntaje", "total", "aprueba", "criterios", "minimo"] as const;

/** Lo que se guarda en la marca de un intento aprobado: solo lo que el intento dice. */
function pruebaDe(x: unknown): Prueba | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  if (typeof o.fecha !== "string" || !Number.isFinite(Date.parse(o.fecha))) return undefined;
  const cubre = leerCubre(o.cubre), midio = leerMedida(o.midio);
  return { fecha: o.fecha, ...Object.fromEntries(CAMPOS_PRUEBA.flatMap((c) => (Number.isFinite(o[c]) ? [[c, o[c]]] : []))), ...(cubre ? { cubre } : {}), ...(typeof o.version === "string" ? { version: o.version } : {}), ...(midio ? { midio } : {}) } as Prueba;
}

/**
 * Un intento viejo no dice cuántos criterios tenía la prueba. Si están guardadas sus respuestas (las del mismo momento, con
 * la misma cantidad y el mismo puntaje), se cuentan de ahí. Si no hay exactamente unas así, queda sin decir.
 */
export function conCriterios(p: Prueba, registros: { fecha: string; repaso: boolean; respuestas: Record<string, string> }[]): Prueba {
  if (p.criterios !== undefined) return p;
  const suyas = registros.filter((r) => {
    const dio = Object.values(r.respuestas), n = (x: string) => dio.filter((y) => y === x).length;
    return !r.repaso && Math.abs(Date.parse(r.fecha) - Date.parse(p.fecha)) < 5000 && dio.length === p.total && n("bien") - n("mal") === p.puntaje;
  });
  return suyas.length === 1 ? { ...p, criterios: new Set(Object.keys(suyas[0].respuestas).map(criterioDe)).size } : p;
}

/** Cuántos intentos del verdadero o falso guarda el navegador por materia, además de los primeros aprobados (recortarIntentos). */
export const INTENTOS_VF = 20;

/** El primer intento aprobado, por fecha. Uno sin una fecha que se pueda leer cuenta, pero va último. */
export const primerAprobado = (intentos: Intento[]): Intento | undefined => {
  const ms = (i: Intento) => Date.parse(i.fecha) || Infinity;
  return intentos.filter((i) => i?.aprobado).reduce<Intento | undefined>((a, b) => (a && ms(a) <= ms(b) ? a : b), undefined);
};

/** Los últimos intentos y, si quedó más atrás, el primero aprobado de cada prueba distinta: recortar no puede borrar una aprobación. */
export function recortarIntentos(intentos: Intento[], n = INTENTOS_VF): Intento[] {
  const prueba = (i: Intento) => [leerCubre(i?.cubre), i?.total, i?.aprueba, i?.criterios, i?.minimo, i?.version, JSON.stringify(i?.midio)].join("|");
  const quedan = new Set([...new Set(intentos.map(prueba))].map((c) => primerAprobado(intentos.filter((i) => prueba(i) === c))));
  return intentos.filter((i, k) => k >= intentos.length - n || quedan.has(i));
}

/** Lo que mira la regla, con los intentos guardados del verdadero o falso y de la lista. */
export function datosDe(vf: Intento[], intentos: IntentoLista[], aprobadas: MarcaAprobada[]): Omit<DatosEvaluacion, "desafios"> {
  const aprobado = primerAprobado(vf);
  return { verdaderoFalso: !!aprobado, ...(aprobado ? { verdaderoFalsoFecha: aprobado.fecha } : {}), intentos, aprobadas };
}

/**
 * Las aprobaciones para guardar, si con estos intentos se cumple la regla y todavía no hay una que valga. Si no, null.
 * Cuentan los intentos que dicen que la evaluación ya cubría lo de hoy. Si no alcanzan y no hay ninguna aprobación guardada, cuentan
 * también los que no dicen qué cubría: esa queda como sinCubre, hasta que se cumpla con intentos que sí lo dicen. Los que
 * dicen que cubría menos no cuentan nunca. registros: las respuestas
 * guardadas de cada intento (repaso.ts). anterior: es la regla de una versión que ya no es la de hoy (versiones.ts). Entonces la
 * sinCubre se guarda aunque haya otra aprobación, si ninguna vale para esa regla: es la última vez que se puede saber.
 */
export function marcasNuevas(r: ReglaEvaluacion, vf: Intento[], intentos: IntentoLista[], aprobadas: MarcaAprobada[], registros: Parameters<typeof conCriterios>[1] = [], anterior = false, soloComprobadas = false): MarcaAprobada[] | null {
  // Una aprobación que nombra clases no dice que aprobó una versión anterior que cubría el tramo entero: lo dicen los intentos.
  const ya = aprobacionQueVale(r, datosDe(vf, intentos, anterior && !r.clases?.length ? aprobadas.filter((m) => !m.clases) : aprobadas));
  // Aprobó todas las clases de una materia que hoy no tiene más: aprobó la materia, también si después se le suma alguna. Con la regla
  // de una versión anterior no pasa: ahí ya no se miran las que nombran clases.
  const entera = () => {
    if (!ya?.clases || r.clases?.length || aprobadas.some((m) => !m.clases && (ya.sinCubre || !m.sinCubre))) return null;
    const { clases: _, ...resto } = ya;
    return juntarMarcas(aprobadas, [resto]);
  };
  if (ya && !ya.sinCubre) return entera();
  for (const sinCubre of soloComprobadas || (anterior ? ya : aprobadas.length) ? [false] : [false, true]) {
    const sirve = (i: Intento | IntentoLista) => !!i && (cubriaLoDeHoy(r, i) ?? sinCubre);
    const pruebas = vf.filter(sirve);
    const fecha = fechaDeAprobacion(r, datosDe(pruebas, intentos.filter(sirve), aprobadas));
    if (!fecha) continue;
    const prueba = r.verdaderoFalso ? pruebaDe(primerAprobado(pruebas)) : undefined;
    return juntarMarcas(aprobadas, [{ fecha, ...(r.clases?.length ? { clases: r.clases } : {}), ...(prueba ? { prueba: conCriterios(prueba, registros) } : {}), ...(sinCubre ? { sinCubre: true as const } : {}) }]);
  }
  return soloComprobadas ? null : entera();
}

/** Lo que se sabe de una evaluación que decía cubrir más clases de las que cubría (evaluaciones-historicas.json). */
export interface AlcanceHistorico {
  clases: number[];
  prueba: { total: number; criterios: number; aprueba: number };
}

/**
 * Lo guardado de una evaluación que decía cubrir el tramo entero, leído con lo que cubría de verdad. No depende de la fecha ni de
 * lo que cubra hoy: un intento que dice «todo», o que no dice nada, es de esa lista aunque llegue tarde. Los que nombran
 * sus clases quedan igual. Una aprobación del tramo entero lo sigue siendo, y dice qué se evaluó si su prueba es la
 * de entonces; si no, o si salió de intentos que no cubrían lo mismo (sinCubre), no se sabe. Devuelve copias: lo guardado no cambia.
 */
export function conAlcance<D extends { vf: Intento[]; intentos: IntentoLista[]; aprobadas: MarcaAprobada[] }>(h: AlcanceHistorico, d: D): Pick<D, "vf" | "intentos" | "aprobadas"> {
  const nombra = (x: { cubre?: unknown }) => Array.isArray(leerCubre(x?.cubre));
  const acotar = <X extends { cubre?: Cubre }>(xs: X[]) => xs.map((x) => (!x || nombra(x) ? x : { ...x, cubre: h.clases }));
  const deEntonces = (p: Prueba | undefined) => !!p && !nombra(p) && p.total === h.prueba.total && p.criterios === h.prueba.criterios && p.aprueba === h.prueba.aprueba;
  return {
    vf: acotar(d.vf),
    intentos: acotar(d.intentos),
    aprobadas: d.aprobadas.map((m) => (m.clases ? m : { ...m, clases: !m.sinCubre && deEntonces(m.prueba) ? h.clases : [], historica: true as const })),
  };
}

/** Cuántos de los desafíos de la materia tienen las pruebas pasadas. */
export const desafiosPasados = (r: { desafios: number[] }, d: { desafios?: PruebaDesafio[] } | undefined) =>
  r.desafios.filter((n) => d?.desafios?.some((p) => p.desafio === n)).length;

/**
 * Cuánto de la regla cumple, de 0 a 1, para pintar el cuadrado de Mi avance: cada cosa que pide vale lo mismo, y los
 * casos valen la mitad con un intento suficiente de un caso o variante.
 */
export function fraccionEvaluacion(r: ReglaEvaluacion, d: LoQueCuenta): number {
  const partes: number[] = [];
  if (r.verdaderoFalso) partes.push(d.verdaderoFalso ? 1 : 0);
  if (r.pares.length) {
    const ids = new Set(r.pares.flatMap((p) => [p.caso, p.variante]));
    partes.push(parLogrado(r, d.intentos) ? 1 : d.intentos.some((i) => ids.has(i.caso) && intentoSuficiente(r, i)) ? 0.5 : 0);
  }
  return partes.length ? partes.reduce((a, b) => a + b, 0) / partes.length : 0;
}

/** Si hizo algo de la evaluación: para mostrar la materia en curso aunque no haya hecho pasos de las clases. */
export const empezoEvaluacion = (d: DatosEvaluacion | undefined) => !!d && (d.verdaderoFalso || !!d.deAntes || d.intentos.length > 0 || d.desafios.length > 0 || !!d.aprobadas?.length);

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
  const cubre = leerCubre(o.cubre);
  return { id: o.id, caso: o.caso, fecha: o.fecha, casillas, confianza, ...(cubre ? { cubre } : {}) };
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
