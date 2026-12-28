// Una clase terminada sigue terminada, aunque después se le sumen pasos (docs/formato.md, «Sumar pasos a una clase publicada»). Los pasos
// nuevos no se dan por hechos: se ven, y hacerlos es opcional. Vale para quien terminó todo lo que la clase pedía antes, si consta:
//   - cada paso de entonces tiene fecha estrictamente anterior al corte, que es cuando se armó el primer sitio con los pasos nuevos, o
//   - una página que todavía mostraba el plan de entonces vio completar el último paso, también si fue después del corte. Cada paso sin una
//     fecha de antes tiene que haberse completado en esa misma página: no cuenta el que llegó de otro dispositivo o de otra pestaña.
//   - o el sitio publicado todavía pedía los pasos de entonces cuando completó el último, y ya tenía hechos todos los demás, los haya hecho
//     donde los haya hecho. No depende del reloj del dispositivo: la página se lo pregunta al sitio en ese momento.
// Lo segundo lo dice una marca que la página de la clase guarda al terminarla, en gufa:<ámbito>:<clase>/terminada. No se escribe por
// abrirla, por sincronizar, por repasar ni por contar pasos. Va en una clave propia para que una versión vieja del sitio no la borre.
// Sin el sitio, así se prueba con node --test (tools/clase-terminada.test.mjs).
import { resumen } from "./resumen.ts";
import { enLista, type T } from "./traductor.ts";

export interface MarcaDeClase {
  /** ISO 8601: cuándo se completó el último paso. No decide nada: el reloj es el del dispositivo. */
  fecha: string;
  /** La versión de la clase que mostraba la página. */
  version: string;
  /** Qué pasos pedía (planDe). */
  plan: string;
  /** Los pasos que se completaron en esa página, desde que se abrió. */
  aca: string[];
  /** Al completar el último, el sitio publicado todavía pedía estos pasos (conPlanVigente). */
  vigente?: true;
}

/** Un cambio publicado que le sumó pasos a una clase (clases-ampliadas.json). */
export interface Ampliacion {
  /** ISO 8601: cuándo se armó el primer sitio con los pasos nuevos. Antes no podía estar publicado. */
  armado: string;
  /** Los pasos que pedía hasta ahí, y los que sumó. */
  pasos: string[];
  nuevos: string[];
  /** La prueba del tramo pregunta por lo que enseñan los nuevos. */
  prueba?: true;
}

/** Lo guardado de una clase (EstadoLocal en avance.ts). */
type Hecho = { completos: string[]; fechas: Record<string, string> } | null | undefined;
/** Lo mismo, con los cambios de la clase que ya encontró terminada (versionesTerminadas). */
export type HechoConVersiones = { completos: string[]; fechas: Record<string, string>; terminadas?: Ampliacion[] } | null | undefined;

export const claveClaseTerminada = (claveDeLaClase: string) => `${claveDeLaClase}/terminada`;

const ms = (x: unknown) => (typeof x === "string" ? Date.parse(x) : NaN);
const ids = (xs: Iterable<string>) => [...new Set(xs)].sort();

/** Qué pasos pide una clase, sin importar el orden. */
export const planDe = (pasos: string[]) => resumen(ids(pasos).join(" "));

/** Lo guardado ({ marcas: [...] }), sin lo que no tenga forma. */
export function leerClaseTerminada(x: unknown): MarcaDeClase[] {
  const marcas = x && typeof x === "object" ? (x as { marcas?: unknown }).marcas : undefined, texto = (v: unknown): v is string => typeof v === "string" && !!v;
  return (Array.isArray(marcas) ? marcas : []).flatMap((m): MarcaDeClase[] => (m && Number.isFinite(ms(m.fecha)) && texto(m.version) && texto(m.plan) && Array.isArray(m.aca) && m.aca.length > 0 && m.aca.every(texto) ? [{ fecha: m.fecha, version: m.version, plan: m.plan, aca: ids(m.aca), ...(m.vigente === true ? { vigente: true } : {}) }] : []));
}

/**
 * Junta marcas. Dos del mismo plan con distintos pasos hechos en la página son de dos páginas, y quedan las dos sin mezclarlos: entre dos
 * pestañas viejas no se termina una clase. De dos iguales, la más vieja; si en una consta que el plan era el vigente, queda.
 */
export function juntarClaseTerminada(...listas: MarcaDeClase[][]): MarcaDeClase[] {
  const por = new Map<string, MarcaDeClase>();
  for (const m of listas.flat()) {
    const k = `${m.plan} ${m.aca.join()}`, ya = por.get(k);
    const gana = !ya || ms(m.fecha) < ms(ya.fecha) || (ms(m.fecha) === ms(ya.fecha) && m.version < ya.version) ? m : ya;
    por.set(k, (m.vigente || ya?.vigente) && !gana.vigente ? { ...gana, vigente: true } : gana);
  }
  return [...por.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => m);
}

/**
 * La marca para guardar al completar un paso, si con ese quedaron todos los que muestra la página. completos: los de antes de este, según lo
 * guardado. aca: los que se completaron en esta página, con este.
 */
export function marcaAlCompletar(pasos: string[], version: string, paso: string, completos: string[], aca: Iterable<string>, fecha: string): MarcaDeClase | null {
  if (completos.includes(paso) || !pasos.includes(paso) || !pasos.every((x) => x === paso || completos.includes(x))) return null;
  return { fecha, version, plan: planDe(pasos), aca: ids(aca).filter((x) => pasos.includes(x)) };
}

/**
 * Las marcas, con esa confirmada, o null si no corresponde. planes: lo que contestó el sitio publicado, qué plan pide cada clase (planes.json).
 * Se confirma solo una marca que sigue guardada: si mientras tanto se borró el avance de este navegador, no vuelve.
 */
export function conPlanVigente(marcas: MarcaDeClase[], marca: MarcaDeClase, planes: unknown, clase: string): MarcaDeClase[] | null {
  const esta = (m: MarcaDeClase) => m.plan === marca.plan && m.aca.join() === marca.aca.join();
  return (planes as Record<string, unknown> | null | undefined)?.[clase] === marca.plan && marcas.some(esta) ? marcas.map((m) => (esta(m) ? { ...m, vigente: true } : m)) : null;
}

/**
 * La fecha de un paso que se completa ahora. Una página que trae cambios registrados se armó después del último: si el reloj dice antes, está
 * atrasado, y va la del último. Así un paso nuevo no hace dudar de las demás fechas, y uno de antes no parece hecho antes del cambio. piso: el de
 * una página con pasos que todavía no están en el registro (pisoSinRegistrar).
 */
export const fechaAlCompletar = (cambios: Ampliacion[], ahora: Date, piso?: string): string =>
  new Date(Math.max(ahora.getTime(), ...[...cambios.map((c) => c.armado), piso].map(ms).filter(Number.isFinite))).toISOString();

/**
 * El piso de la fecha en una página que muestra un cambio sin registrar, o undefined si están todos. El corte de ese cambio todavía no se sabe: es
 * la hora en que termina el armado que lo publica por primera vez, y la página se arma un rato antes. Se le suma media hora, más de lo que puede
 * durar un armado (docs/cloudflare.md): lo que se completa ahí no puede quedar con fecha de antes del corte. Vale también para los pasos de antes:
 * con el reloj atrasado y sin el piso, uno hecho en esa página parecería de antes del cambio. Un paso que un cambio registrado ya pedía no está
 * pendiente, aunque el suyo no se haya registrado nunca (--sin-el-anterior).
 */
export const pisoSinRegistrar = (pasos: { id: string; agregado?: string }[], cambios: Ampliacion[], armandose: Date): string | undefined =>
  pasos.some((p) => p.agregado && !cambios.some((c) => c.nuevos.includes(p.id) || c.pasos.includes(p.id))) ? new Date(armandose.getTime() + 30 * 60_000).toISOString() : undefined;

/** Los cambios que encontraron la clase terminada: hizo todo lo que pedía hasta ahí. */
export function versionesTerminadas(cambios: Ampliacion[], e: Hecho, marcas: MarcaDeClase[]): Ampliacion[] {
  if (!e) return [];
  const hecho = (id: string) => e.completos.includes(id), deAntes = (id: string, corte: string) => ms(e.fechas[id]) < ms(corte);
  // Un paso nuevo hecho antes de que existiera: ese reloj no sirve, y ninguna fecha prueba nada.
  const reloj = !cambios.some((c) => c.nuevos.some((id) => hecho(id) && deAntes(id, c.armado)));
  return cambios.filter((c) => {
    if (!c.pasos.length || !c.pasos.every(hecho)) return false;
    const consta = (id: string) => reloj && deAntes(id, c.armado), plan = planDe(c.pasos);
    return c.pasos.every(consta) || marcas.some((m) => m.plan === plan && (m.vigente || c.pasos.every((id) => consta(id) || m.aca.includes(id))));
  });
}

/** Si terminó lo que la clase pedía antes de alguno de los cambios. */
export const terminoAntes = (cambios: Ampliacion[], e: Hecho, marcas: MarcaDeClase[]): boolean => versionesTerminadas(cambios, e, marcas).length > 0;

/**
 * Cuándo hizo los pasos que un tramo pedía de una clase, para recuperar el tramo (terminado.ts, combinada.ts). Si el tramo ya pedía los que se le
 * sumaron a la clase y quien mira la conservaba terminada sin ellos, alcanza con los de entonces. De lo que sirva, lo que terminó primero.
 * [NaN] si falta alguno o no tiene fecha.
 */
export function fechasDeClase(e: HechoConVersiones, pasos: string[]): number[] {
  const suyas = (e?.terminadas ?? []).filter((c) => c.nuevos.every((id) => pasos.includes(id))).map((c) => c.pasos);
  const listas = [pasos, ...suyas].map((xs) => xs.map((id) => (e?.completos.includes(id) ? ms(e.fechas[id]) : NaN))).filter((xs) => xs.length > 0 && xs.every(Number.isFinite));
  return listas.sort((a, b) => Math.max(...a) - Math.max(...b))[0] ?? [NaN];
}

/** Los pasos que se sumaron y no hizo, en el orden de los cambios. Los de antes de lo que terminó los hizo: cada cambio pide también lo que sumó el anterior. */
export const nuevosSinHacer = (cambios: Ampliacion[], e: Hecho) => cambios.flatMap((c) => c.nuevos).filter((id) => !e?.completos.includes(id));

/**
 * Para quien empezó la clase antes de un cambio y no la terminó: los pasos que se sumaron desde entonces y no hizo, y si además le quedan otros.
 * Lo dice un paso con fecha de antes, o uno hecho que va después de uno nuevo sin hacer: la página que muestra el nuevo no deja saltearlo, así
 * que lo hizo en una que no lo tenía, aunque haya sido después del cambio. orden: los pasos de la clase de hoy, en orden. undefined si no hay
 * nada que avisar.
 */
export function sumadosAlEmpezada(cambios: Ampliacion[], e: Hecho, orden: string[]): { pasos: string[]; otros: boolean } | undefined {
  if (!e) return undefined;
  const hecho = (id: string) => e.completos.includes(id), ultimo = orden.findLastIndex(hecho);
  const desde = cambios.findIndex((c) => c.pasos.some((id) => hecho(id) && ms(e.fechas[id]) < ms(c.armado)) || c.nuevos.some((id) => !hecho(id) && orden.includes(id) && orden.indexOf(id) < ultimo));
  if (desde < 0) return undefined;
  const pasos = cambios.slice(desde).flatMap((c) => c.nuevos).filter((id) => !e.completos.includes(id));
  return pasos.length ? { pasos, otros: cambios[desde].pasos.some((id) => !e.completos.includes(id)) } : undefined;
}

/**
 * Una clase del plan con los pasos que cuentan para quien la mira: si la terminó antes de un cambio, los que hizo. Así está terminada, sin contar
 * como hechos los nuevos, en todos los lugares que comparan pasos hechos con pasos.
 */
export const conLoSuyo = <C extends { pasos: number }>(c: C, cambios: Ampliacion[] | undefined, e: Hecho, marcas: () => MarcaDeClase[]): C =>
  cambios && e && e.completos.length < c.pasos && terminoAntes(cambios, e, marcas()) ? { ...c, pasos: e.completos.length } : c;

/**
 * Lo que dice la página de una clase a la que se le sumaron pasos, o vacío. titulo: el de un paso. sinAprobar: todavía no aprobó la prueba del
 * tramo, y conviene avisarle si pregunta por lo que enseñan todos los nuevos que le quedan: si pregunta solo por algunos, el aviso no dice nada de
 * la prueba, porque habla de todos. orden: los pasos de la clase, en orden. No dice cuándo se terminó la clase: puede haber sido después del cambio.
 */
export function avisoDeClase(t: T, cambios: Ampliacion[], e: Hecho, marcas: MarcaDeClase[], titulo: (id: string) => string, sinAprobar: boolean, orden: string[]): string {
  if (terminoAntes(cambios, e, marcas)) {
    const nuevos = nuevosSinHacer(cambios, e), pregunta = sinAprobar && cambios.every((c) => c.prueba || !c.nuevos.some((id) => nuevos.includes(id)));
    return nuevos.length ? t(`clase.sumados.${pregunta ? "prueba" : "terminada"}`, { n: nuevos.length }) : "";
  }
  const x = sumadosAlEmpezada(cambios, e, orden);
  return x ? t(`clase.sumados.${x.otros ? "faltan" : "falta"}`, { n: x.pasos.length, pasos: enLista(t.idioma, x.pasos.map((id) => t("clase.sumados.paso", { t: titulo(id) }))) }) : "";
}
