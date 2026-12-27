// La cola de repaso de Mi avance: lo que quien estudia respondió mal o con «No sé» en el verdadero o falso, y los criterios
// de la lista que quedaron en «todavía no» en un caso, vuelven otro día con una afirmación o un caso distinto del mismo
// criterio. Si lo acierta el día que tocaba, el repaso se espacia; si no, vuelve al primer intervalo.
// También arma lo demostrado por criterio (qué respondió, en qué casos y cuándo), separado de los pasos de las clases.
// Sin estado guardado aparte: la cola se calcula cada vez a partir de las respuestas y los intentos, así lo de este
// navegador y lo de la cuenta se juntan sin pisarse (cada respuesta e intento tiene su id).
// Sin dependencias del navegador, así se prueba con node --test (tools/repaso.test.mjs).
import { nivelDeCriterio, type IntentoLista, type ReglaEvaluacion } from "./aprobacion.ts";
import { criterioDe, evaluar } from "../../../tools/verdadero-falso.mjs";

/**
 * A cuántos días vuelve cada repaso. El primero, a 1 día del error; si lo acierta ese día o después, el siguiente, a 7; y
 * después a 21. Acertar el último lo saca de la cola. Equivocarse en cualquier momento lo vuelve al primero.
 * Son valores iniciales para probar, no intervalos óptimos: se cambian acá.
 */
export const INTERVALOS_REPASO: readonly number[] = [1, 7, 21];

/** Cuántas afirmaciones del criterio trae cada repaso del verdadero o falso. */
export const AFIRMACIONES_POR_REPASO = 2;

export type TipoRepaso = "vf" | "casos";
export type RespuestaVf = "bien" | "mal" | "no-se";

/** Las respuestas de un intento o un repaso del verdadero o falso, como las guarda el navegador y la cuenta. */
export interface RespuestasVf {
  /** Un id que pone el navegador, así subirlas dos veces no las duplica. */
  id: string;
  /** ISO 8601. */
  fecha: string;
  /** Si fue un repaso (no cuenta para aprobar el verdadero o falso). */
  repaso: boolean;
  /** Id de la afirmación → cómo le fue. */
  respuestas: Record<string, RespuestaVf>;
}

/** Cómo le fue en un criterio una vez: en un intento o repaso del verdadero o falso, o en un intento de la lista. */
export interface Resultado {
  tipo: TipoRepaso;
  /** El prefijo del criterio en el verdadero o falso (vf-rec) o su posición en la lista, desde 0 ("2"). */
  criterio: string;
  /** ISO 8601. */
  fecha: string;
  /** Lo que respondió: ids de las afirmaciones o el caso. */
  vistos: string[];
  /** Lo que tuvo mal o con «No sé» (las afirmaciones), o el caso donde el criterio quedó en «todavía no». */
  fallados: string[];
  /** En un intento completo del verdadero o falso: si el criterio quedó flojo (debajo del mínimo por criterio). */
  flojo?: boolean;
}

/** Un criterio en la cola de repaso. */
export interface Repaso {
  tipo: TipoRepaso;
  criterio: string;
  /** Cuántas veces seguidas lo acertó en su día: el próximo intervalo es INTERVALOS_REPASO[fase]. */
  fase: number;
  /** Desde qué día toca: "2026-12-16". */
  proxima: string;
  /** El día del error que lo puso en la cola esta vez. */
  desde: string;
  /** Todo lo que respondió de este criterio (para proponer algo distinto) y lo que tuvo mal. */
  vistos: string[];
  fallados: string[];
  /** Si el error que lo puso en la cola fue en un intento donde el criterio quedó flojo. */
  flojo: boolean;
}

const dosCifras = (n: number) => String(n).padStart(2, "0");

/** El día de una fecha ISO en la zona horaria de quien mira: "2026-12-15". Vacío si no se puede leer. */
export function dia(fecha: string | Date): string {
  const d = typeof fecha === "string" ? new Date(fecha) : fecha;
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;
}

/** Un día más n días: "2026-12-15" + 7 → "2026-12-22". */
export function sumarDias(diaIso: string, n: number): string {
  const [a, m, d] = diaIso.split("-").map(Number);
  return dia(new Date(a, m - 1, d + n));
}

/** Días de un día a otro: "2026-12-15" → "2026-12-22" es 7. */
export function diasEntre(desde: string, hasta: string): number {
  const ms = (x: string) => {
    const [a, m, d] = x.split("-").map(Number);
    return Date.UTC(a, m - 1, d);
  };
  return Math.round((ms(hasta) - ms(desde)) / 86_400_000);
}

/**
 * La cola de repaso: un Repaso por cada criterio que tuvo algún error y todavía no lo acertó en todos los intervalos.
 * Va por los resultados de cada criterio en orden de fecha:
 * - con algo mal o «No sé»: entra en la cola (o vuelve al primer intervalo), para dentro de intervalos[0] días;
 * - todo bien, el día que tocaba o después, con algo que no había tenido mal (otra afirmación, otro caso): pasa al
 *   intervalo siguiente; si era el último, sale de la cola;
 * - todo bien antes de que toque, o repitiendo solo lo que ya tuvo mal: no cambia nada.
 */
export function colaDeRepaso(resultados: Resultado[], intervalos: readonly number[] = INTERVALOS_REPASO): Repaso[] {
  const porCriterio = new Map<string, Resultado[]>();
  for (const r of resultados) {
    if (!dia(r.fecha)) continue;
    const clave = `${r.tipo} ${r.criterio}`;
    porCriterio.set(clave, [...(porCriterio.get(clave) ?? []), r]);
  }
  const cola: Repaso[] = [];
  for (const lista of porCriterio.values()) {
    lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
    const vistos = new Set<string>();
    const fallados = new Set<string>();
    let actual = null as Omit<Repaso, "vistos" | "fallados"> | null;
    for (const r of lista) {
      const d = dia(r.fecha);
      for (const v of r.vistos) vistos.add(v);
      if (r.fallados.length) {
        for (const f of r.fallados) fallados.add(f);
        actual = { tipo: r.tipo, criterio: r.criterio, fase: 0, proxima: sumarDias(d, intervalos[0]), desde: actual?.desde ?? d, flojo: !!r.flojo || (!!actual?.flojo && r.flojo === undefined) };
      } else if (actual && d >= actual.proxima && r.vistos.some((v) => !fallados.has(v))) {
        const fase: number = actual.fase + 1;
        if (fase >= intervalos.length) {
          actual = null;
          fallados.clear();
        } else actual = { ...actual, fase, proxima: sumarDias(d, intervalos[fase]) };
      }
    }
    if (actual) cola.push({ ...actual, vistos: [...vistos], fallados: [...fallados] });
  }
  return cola.sort((a, b) => a.proxima.localeCompare(b.proxima) || a.tipo.localeCompare(b.tipo) || a.criterio.localeCompare(b.criterio));
}

/** Los repasos que tocan hoy (o ya tocaban), y los que vienen. */
export function repartir(cola: Repaso[], hoy: Date = new Date()): { hoy: Repaso[]; despues: Repaso[] } {
  const d = dia(hoy);
  return { hoy: cola.filter((r) => r.proxima <= d), despues: cola.filter((r) => r.proxima > d) };
}

/** Mezcla una lista (Fisher-Yates). azar devuelve un número en [0, 1), como Math.random. */
function mezclar<T>(lista: T[], azar: () => number): T[] {
  const out = [...lista];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Qué proponer para repasar un criterio: n de las opciones (afirmaciones del criterio o casos), primero las que nunca
 * respondió, después las que respondió bien y, solo si no queda otra, las que tuvo mal.
 */
export function proponer(opciones: string[], ya: { vistos: string[]; fallados: string[] } | undefined, n: number, azar: () => number = Math.random): string[] {
  const vistos = new Set(ya?.vistos ?? []);
  const fallados = new Set(ya?.fallados ?? []);
  const nuevas = opciones.filter((o) => !vistos.has(o));
  const bien = opciones.filter((o) => vistos.has(o) && !fallados.has(o));
  const mal = opciones.filter((o) => fallados.has(o));
  return [...mezclar(nuevas, azar), ...mezclar(bien, azar), ...mezclar(mal, azar)].slice(0, n);
}

/**
 * Los resultados por criterio de las respuestas del verdadero o falso: uno por criterio en cada intento o repaso. Con el
 * mínimo por criterio de la materia, cada intento completo dice además qué criterios quedaron flojos, con la misma regla
 * que la corrección (evaluar en tools/verdadero-falso.mjs).
 */
export function resultadosVf(registros: RespuestasVf[], minimoPorCriterio?: number): Resultado[] {
  const out: Resultado[] = [];
  for (const r of registros) {
    const porCriterio = new Map<string, Resultado>();
    for (const [id, como] of Object.entries(r.respuestas)) {
      const criterio = criterioDe(id);
      if (!porCriterio.has(criterio)) porCriterio.set(criterio, { tipo: "vf", criterio, fecha: r.fecha, vistos: [], fallados: [] });
      const x = porCriterio.get(criterio)!;
      x.vistos.push(id);
      if (como !== "bien") x.fallados.push(id);
    }
    if (minimoPorCriterio !== undefined && !r.repaso) {
      const criterios = [...porCriterio.keys()].map((prefijo) => ({ prefijo }));
      const puntos = Object.fromEntries([...porCriterio].map(([c, x]) => [c, x.vistos.length - 2 * x.fallados.filter((id) => r.respuestas[id] === "mal").length - x.fallados.filter((id) => r.respuestas[id] === "no-se").length]));
      const { flojos } = evaluar({ aprueba: 0, minimoPorCriterio, criterios }, { puntaje: 0, porCriterio: puntos });
      for (const [c, x] of porCriterio) x.flojo = flojos.includes(c);
    }
    out.push(...porCriterio.values());
  }
  return out;
}

/** Los criterios de la lista que cuentan para repasar: los esenciales o, si la materia no los marca, todos; sin los que todavía no tienen clases. */
const criteriosDeRepaso = (r: ReglaEvaluacion) =>
  (r.esenciales.length ? r.esenciales : r.criterios.map((_, n) => n)).filter((n) => r.criterios[n] && !r.fuera?.includes(n));

/**
 * Los resultados por criterio de los intentos de la lista, solo de los casos de la materia (la práctica no cuenta): uno
 * por criterio en cada intento, fallado si quedó en «todavía no».
 */
export function resultadosCasos(r: ReglaEvaluacion, intentos: IntentoLista[]): Resultado[] {
  const casos = new Set(r.pares.flatMap((p) => [p.caso, p.variante]));
  const out: Resultado[] = [];
  for (const i of intentos) {
    if (!casos.has(i.caso)) continue;
    for (const n of criteriosDeRepaso(r)) {
      if (i.cambiados && n in i.cambiados) continue; // lo que falta se sumó después: ni flojo ni logrado
      const mal = nivelDeCriterio(r.criterios[n], i.casillas) === "todavia-no";
      out.push({ tipo: "casos", criterio: String(n), fecha: i.fecha, vistos: [i.caso], fallados: mal ? [i.caso] : [] });
    }
  }
  return out;
}

/** Lee respuestas del verdadero o falso guardadas, tolerando lo que no tenga forma. null si no sirven. */
export function leerRespuestasVf(x: unknown): RespuestasVf | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id || typeof o.fecha !== "string" || !dia(o.fecha)) return null;
  if (!o.respuestas || typeof o.respuestas !== "object" || Array.isArray(o.respuestas)) return null;
  const respuestas: Record<string, RespuestaVf> = {};
  for (const [k, v] of Object.entries(o.respuestas as Record<string, unknown>)) if (v === "bien" || v === "mal" || v === "no-se") respuestas[k] = v;
  if (!Object.keys(respuestas).length) return null;
  return { id: o.id, fecha: o.fecha, repaso: o.repaso === true, respuestas };
}

/** Junta respuestas de varios lados (este navegador y la cuenta) sin repetir ids, en orden de fecha. */
export function juntarRespuestas(...listas: RespuestasVf[][]): RespuestasVf[] {
  const todas = new Map<string, RespuestasVf>();
  for (const l of listas) for (const r of l) if (!todas.has(r.id)) todas.set(r.id, r);
  return [...todas.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// --- Lo demostrado por criterio (Mi avance)

/** Lo que respondió de un criterio del verdadero o falso. */
export interface EvidenciaVf {
  criterio: string;
  /** La última vez que le tocó: cuándo y cómo le fue. */
  ultima: { fecha: string; bien: number; mal: number; noSe: number } | null;
  /** En cuántos días distintos respondió todo bien en este criterio. */
  diasSinError: number;
}

export function evidenciaVf(criterios: string[], registros: RespuestasVf[]): EvidenciaVf[] {
  return criterios.map((criterio) => {
    let ultima: EvidenciaVf["ultima"] = null;
    const dias = new Set<string>();
    for (const r of [...registros].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
      const de = Object.entries(r.respuestas).filter(([id]) => criterioDe(id) === criterio);
      if (!de.length) continue;
      const n = (como: RespuestaVf) => de.filter(([, v]) => v === como).length;
      ultima = { fecha: r.fecha, bien: n("bien"), mal: n("mal"), noSe: n("no-se") };
      if (ultima.mal === 0 && ultima.noSe === 0) dias.add(dia(r.fecha));
    }
    return { criterio, ultima, diasSinError: dias.size };
  });
}

/** Lo que mostró de un criterio de la lista en los casos. */
export interface EvidenciaCaso {
  /** Su posición en la lista, desde 0. */
  criterio: number;
  /** Los casos distintos donde quedó en «logrado» o «destacado», con la primera fecha. */
  logrado: { caso: string; fecha: string }[];
  /** El último intento de un caso: cuál, cuándo y en qué nivel quedó. */
  ultimo: { caso: string; fecha: string; nivel: ReturnType<typeof nivelDeCriterio> } | null;
}

export function evidenciaCasos(r: ReglaEvaluacion, intentos: IntentoLista[]): EvidenciaCaso[] {
  const casos = new Set(r.pares.flatMap((p) => [p.caso, p.variante]));
  const enOrden = intentos.filter((i) => casos.has(i.caso)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  return r.criterios.map((c, criterio) => {
    const logrado = new Map<string, string>();
    let ultimo: EvidenciaCaso["ultimo"] = null;
    for (const i of enOrden) {
      if (i.cambiados && criterio in i.cambiados) continue;
      const nivel = nivelDeCriterio(c, i.casillas);
      if (nivel !== "todavia-no" && !logrado.has(i.caso)) logrado.set(i.caso, i.fecha);
      ultimo = { caso: i.caso, fecha: i.fecha, nivel };
    }
    return { criterio, logrado: [...logrado].map(([caso, fecha]) => ({ caso, fecha })), ultimo };
  });
}
