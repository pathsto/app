// Las versiones de la evaluación de un tramo en el sitio (evaluacion.lista_posiciones; ver tools/versiones.mjs y
// docs/evaluacion.md). Un intento guarda las casillas por su número: acá se sabe qué casilla era cada una el día que se hizo,
// y qué medía la prueba que se aprobó. Sin versiones, todo queda igual.
// Solo depende de aprobacion.ts, así se prueba con node --test (tools/versiones-sitio.test.mjs).
import { textoTramo, conCriterios, juntarMarcas, marcasNuevas, nivelDeCriterio, type Intento, type IntentoLista, type MarcaAprobada, type Prueba, type ReglaEvaluacion } from "./aprobacion.ts";
import type { T } from "./traductor.ts";

/** Una entrada de lista_posiciones, como la escribe tools/versiones.mjs. Los esenciales van desde 1. */
export interface Version {
  version: string;
  /** El id de la casilla de cada posición. */
  ids: string[];
  criterios: { logrado: string[]; destacado: string[] }[];
  esenciales: number[];
  pares: { caso: string; variante: string }[];
  /** evaluacion.clases. Si falta, el tramo entero. */
  clases?: number[];
  /** Si clases nombraba todas las del plan de ese día. */
  entero?: true;
  /** criterios y clases: lo que miden sus preguntas esenciales. */
  prueba?: { total: number; aprueba: number; minimo_por_criterio: number; criterios: string[]; sorteados?: number; clases?: number[] };
}

export interface Posiciones {
  /** Con qué versión se lee un intento que no dice la suya. */
  sin_version: string;
  /** De la más vieja a la de hoy. */
  versiones: Version[];
}

/**
 * Las versiones como las lee el sitio: una que nombraba todas las clases cubría el tramo entero, y así lo dicen sus intentos (tramoDe
 * en contenido.ts). exige: el tramo las dice siempre, también cuando son todas (evaluaciones-historicas.json).
 */
export const posicionesPara = (p: Posiciones, exige: boolean): Posiciones => ({ ...p, versiones: p.versiones.map(({ entero, clases, ...v }) => ({ ...v, ...(clases && (exige || !entero) ? { clases } : {}) })) });

const enOrden = (p: Posiciones, version: string) => p.versiones.findIndex((v) => v.version === version);
export const versionDeHoy = (r: ReglaEvaluacion | undefined): string | undefined => r?.posiciones?.versiones.at(-1)?.version;

// La versión de un intento de la lista va al final de su id: una versión vieja del sitio descarta los campos que no conoce,
// pero el id lo conserva.
const EN_EL_ID = /~v([1-9]\d*)$/;
export const idConVersion = (id: string, r: ReglaEvaluacion | undefined) => (versionDeHoy(r) ? `${id}~v${versionDeHoy(r)}` : id);
export const versionDeIntento = (i: { id: string }, p: Posiciones) => EN_EL_ID.exec(i.id)?.[1] ?? p.sin_version;

/**
 * De qué versión anterior sale el primer borrador de la de hoy: la última que tenga uno guardado, aunque esté vacío. Uno más viejo
 * ya pasó por ese, y volver a mostrarlo traería frases que ya se guardaron en un intento.
 */
export const versionDelBorrador = (p: Posiciones, hay: (v: Version) => boolean) => p.versiones.slice(0, -1).reverse().find(hay);

/** Lo que se marcó en una versión, con las posiciones de otra. sueltas: las posiciones cuya casilla no está en esa otra. */
export function pasarCasillas<T>(casillas: Record<string, T>, de: Version, a: Version): { casillas: Record<string, T>; sueltas: string[] } {
  const donde = new Map(a.ids.map((id, i) => [id, String(i)]));
  const r: { casillas: Record<string, T>; sueltas: string[] } = { casillas: {}, sueltas: [] };
  for (const [k, v] of Object.entries(casillas)) {
    const i = donde.get(de.ids[Number(k)]);
    if (i === undefined) r.sueltas.push(k);
    else r.casillas[i] = v;
  }
  return r;
}

/**
 * Los intentos con las posiciones de una versión. cambiados: los criterios que ese día no pedían lo mismo y no se pueden dar
 * por logrados ni por flojos, porque lo que falta es solo lo que se sumó después. Va con cuántas casillas se le sumaron.
 * Un intento de una versión que esta página no conoce (es una pestaña vieja) no dice nada: queda sin casillas.
 */
export function enVersion(r: ReglaEvaluacion, p: Posiciones, a: Version, intentos: IntentoLista[]): IntentoLista[] {
  return intentos.map((i) => {
    const de = p.versiones[enOrden(p, versionDeIntento(i, p))];
    if (de === a) return i;
    const casillas = de ? pasarCasillas(i.casillas, de, a).casillas : {};
    const cambiados = Object.fromEntries(r.criterios.flatMap((c, n): [number, number | "nuevo"][] => {
      if (nivelDeCriterio(c, casillas) !== "todavia-no") return [];
      const pedia = parecido(c.logrado.map((k) => a.ids[k]), de);
      const quedan = c.logrado.filter((k) => pedia.has(a.ids[k]));
      if (quedan.length === c.logrado.length) return [];
      const cambio = !quedan.length || nivelDeCriterio({ logrado: quedan, destacado: [] }, casillas) !== "todavia-no";
      if (!cambio) return [];
      // Ninguna de sus casillas estaba ese día, ni en otro criterio: se sumó entero.
      const nuevo = de && ![...c.logrado, ...c.destacado].some((k) => de.ids.includes(a.ids[k]));
      return [[n, !de ? 0 : nuevo ? "nuevo" : c.logrado.length - quedan.length]];
    }));
    return { ...i, casillas, ...(Object.keys(cambiados).length ? { cambiados } : {}) };
  });
}

/** Lo que pedía para «logrado», en otra versión, el criterio que más casillas comparte con estas. */
function parecido(ids: string[], de: Version | undefined): Set<string> {
  const comparte = (x: string[]) => x.filter((id) => ids.includes(id)).length;
  return new Set((de?.criterios ?? []).map((c) => c.logrado).reduce((a, b) => (comparte(b) > comparte(a) ? b : a), []));
}

/** Los intentos como los lee la regla de hoy. */
export function intentosDeHoy(r: ReglaEvaluacion | undefined, intentos: IntentoLista[]): IntentoLista[] {
  const p = r?.posiciones;
  return r && p?.versiones.length ? enVersion(r, p, p.versiones.at(-1)!, intentos) : intentos;
}

/** Lo que pedía una versión, como la regla de hoy. */
export function reglaDeVersion(v: Version): ReglaEvaluacion {
  const donde = new Map(v.ids.map((id, i) => [id, i]));
  const posiciones = (ids: string[]) => ids.map((id) => donde.get(id)!);
  return {
    verdaderoFalso: !!v.prueba,
    pares: v.pares,
    criterios: v.criterios.map((c) => ({ logrado: posiciones(c.logrado), destacado: posiciones(c.destacado) })),
    esenciales: v.esenciales.map((n) => n - 1),
    ...(v.clases?.length ? { clases: v.clases } : {}),
  };
}

type Registros = Parameters<typeof conCriterios>[1];

/**
 * Las aprobaciones para guardar (marcasNuevas), con la regla de hoy y con la de cada versión anterior. Una versión anterior mira
 * solo los intentos de esa versión o de antes: no se junta algo de una con algo de una posterior para dar por cumplida una regla
 * que nadie pidió así. La de hoy es la misma cuenta de siempre. soloComprobadas: sin las sinCubre (evaluaciones-historicas.json).
 */
export function marcasConVersiones(r: ReglaEvaluacion, vf: Intento[], intentos: IntentoLista[], aprobadas: MarcaAprobada[], registros: Registros = [], soloComprobadas = false): MarcaAprobada[] | null {
  let nuevas = marcasNuevas(r, vf, intentosDeHoy(r, intentos), aprobadas, registros, false, soloComprobadas);
  const p = r.posiciones;
  if (!p) return nuevas;
  p.versiones.slice(0, -1).forEach((v, n) => {
    const regla = reglaDeVersion(v);
    const suyos = enVersion(regla, p, v, intentos.filter((i) => { const de = enOrden(p, versionDeIntento(i, p)); return de >= 0 && de <= n; }));
    const suyas = vf.filter((i) => i && pudoSer(p, i, n));
    const marcas = marcasNuevas(regla, suyas, suyos, aprobadas, registros, true, soloComprobadas);
    if (marcas) nuevas = juntarMarcas(nuevas ?? aprobadas, marcas);
  });
  return nuevas;
}

/** Lo que mide la prueba de una versión, para comparar. */
const mide = (v: Version) => JSON.stringify([[...(v.prueba?.criterios ?? [])].sort(), [...(v.prueba?.clases ?? [])].sort((a, b) => a - b)]);

/**
 * De qué versiones puede ser una prueba rendida: la que dice o, si no la dice, las que tenían su total y su puntaje para
 * aprobar, sin contradecir cuántos criterios tenía ni qué cubría la evaluación, si también lo dice. Si miden cosas distintas y la
 * prueba dice el mínimo por criterio, las de ese mínimo.
 */
export function versionesDePrueba(p: Posiciones, prueba: Partial<Prueba>): Version[] {
  const con = p.versiones.filter((v) => v.prueba);
  if (prueba.version !== undefined) return con.filter((v) => v.version === prueba.version);
  const cubria = (v: Version) => prueba.cubre === undefined || JSON.stringify(prueba.cubre) === JSON.stringify(v.clases ?? "todo");
  const iguales = con.filter((v) => v.prueba!.total === prueba.total && v.prueba!.aprueba === prueba.aprueba && [undefined, v.prueba!.sorteados ?? v.prueba!.criterios.length].includes(prueba.criterios) && cubria(v));
  if (new Set(iguales.map(mide)).size < 2 || prueba.minimo === undefined) return iguales;
  return iguales.filter((v) => v.prueba!.minimo_por_criterio === prueba.minimo);
}

/**
 * Si una prueba rendida pudo ser de la versión n (por posición) o de antes. En la duda, sí: no se le quita un aprobado a nadie. Una
 * que no coincide con ninguna se lee como los intentos que no dicen su versión.
 */
function pudoSer(p: Posiciones, prueba: Partial<Prueba>, n: number): boolean {
  const posibles = versionesDePrueba(p, prueba).map((v) => v.version);
  if (!posibles.length && prueba.version === undefined) posibles.push(p.sin_version);
  return posibles.some((v) => enOrden(p, v) <= n);
}

/**
 * Qué avisar de una prueba aprobada con otra versión. anterior: hoy mide algo más, y qué clases medía (vacío si no se sabe). mas: ya
 * medía todo lo de hoy, y algo que se sacó. desconocida: no se sabe cuál era.
 */
export type AvisoPrueba = { tipo: "anterior"; clases: number[] } | { tipo: "mas" } | { tipo: "desconocida" };

/**
 * El aviso, si aprobó la prueba y ninguna de las que aprobó mide lo mismo que la de hoy. Aprobar la de hoy lo saca. Si las
 * versiones posibles miden lo mismo y solo cambia el mínimo, no hay duda.
 */
export function avisoDePrueba(r: ReglaEvaluacion | undefined, vf: Intento[], aprobadas: MarcaAprobada[]): AvisoPrueba | undefined {
  const p = r?.posiciones, hoy = p?.versiones.at(-1);
  if (!p || !hoy?.prueba) return undefined;
  const pruebas: Partial<Prueba>[] = [...vf.filter((i) => i?.aprobado), ...aprobadas.flatMap((m) => (m.prueba ? [m.prueba] : []))];
  if (!pruebas.length) return undefined;
  const alcanza = (v: Version) => hoy.prueba!.criterios.every((c) => v.prueba!.criterios.includes(c)) && (hoy.prueba!.clases ?? []).every((n) => (v.prueba!.clases ?? []).includes(n));
  let anterior: Version | undefined, duda = false, mas = false;
  for (const x of pruebas) {
    const posibles = versionesDePrueba(p, x);
    if (!posibles.length || new Set(posibles.map(mide)).size > 1) duda = true;
    else if (mide(posibles[0]) === mide(hoy)) return undefined;
    else if (alcanza(posibles[0])) mas = true;
    else if (!anterior || enOrden(p, posibles[0].version) > enOrden(p, anterior.version)) anterior = posibles[0];
  }
  if (mas) return { tipo: "mas" };
  return duda || !anterior ? { tipo: "desconocida" } : { tipo: "anterior", clases: anterior.prueba!.clases ?? [] };
}

/** El aviso y la invitación a hacer la prueba de hoy, si suma algo. */
export const avisoConInvitacion = (t: T, a: AvisoPrueba): string => `${textoAvisoPrueba(t, a)}${a.tipo === "mas" ? "" : ` ${t("evaluarte.vf.version.actual")}`}`;

/** El aviso en palabras, sin la invitación. */
export const textoAvisoPrueba = (t: T, a: AvisoPrueba): string =>
  a.tipo === "desconocida" ? t("evaluarte.vf.version.desconocida") : a.tipo === "mas" ? t("evaluarte.vf.version.mas") : a.clases.length ? textoTramo(t, "evaluarte.vf.version.anterior", a.clases) : t("evaluarte.vf.version.sinClases");
