// Quien cumplió lo que pedía un tramo con los niveles prendidos (docs/formato.md), y no tiene la marca que lo conserva al apagarlos: la escribe
// una página con los niveles prendidos, y si juntó dos dispositivos después no llegó a escribirse. Se recupera con lo guardado, si todo
// es de antes de que se armara el primer sitio con los niveles apagados (reversiones.json). Un tramo sin evaluación lo recupera terminado.ts
// con lo mismo; acá va el que tiene una evaluación de solo algunas clases, con la marca de combinada.ts.
// Sin el sitio, así se prueba con node --test (tools/reversion.test.mjs).
import { cubreDe, marcasNuevas, usaEvaluacion, type Intento, type IntentoLista, type MarcaAprobada, type ReglaEvaluacion } from "./aprobacion.ts";
import { enVersion, loQueCuenta, reglaDeVersion } from "./versiones.ts";
import { loEvaluado, type LeerClase, type MarcaCombinada, type TramoConEvaluacion } from "./combinada.ts";

/** Lo que pedía un tramo con evaluación hasta que su camino apagó los niveles. */
export interface Reversion {
  /** ISO 8601: cuándo se armó el primer sitio con los niveles apagados. Antes no podía estar publicado. */
  armado: string;
  /** Las demás clases que había que terminar: número → los ids de sus pasos. */
  clases: Record<string, string[]>;
  /** Las que eran para profundizar. */
  optativas: number[];
  /** Las clases que cubría la evaluación, y con qué versión. */
  evaluacion: { clases: number[]; version?: string };
}

/** Lo guardado de la evaluación de un tramo, sin recortar por la regla de hoy. */
export interface GuardadoDeEvaluacion {
  vf: Intento[];
  intentos: IntentoLista[];
  aprobadas: MarcaAprobada[];
}

const ms = (fecha: string | undefined) => Date.parse(fecha ?? "");
const orden = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

/**
 * Cuándo aprobó la evaluación que se pedía, si fue antes del corte: con los intentos de antes o con una aprobación guardada de antes. Lo que
 * haya hecho después no lo quita: ni un repaso, ni otro intento, ni una aprobación con fecha posterior. undefined si no consta: un intento sin
 * fecha, o que no dice qué cubría y no se puede saber por su versión, no alcanza.
 */
function aprobo(r: ReglaEvaluacion, { evaluacion: e, armado }: Reversion, g: GuardadoDeEvaluacion): number | undefined {
  const deAntes = (x: { fecha: string } | null) => !!x && ms(x.fecha) < ms(armado), cubre = (clases: number[] | undefined) => !!clases && e.clases.every((n) => clases.includes(n));
  const aprobadas = g.aprobadas.filter((m) => deAntes(m) && !m.sinCubre && !m.historica && cubre(m.clases)), fechas = aprobadas.map((m) => ms(m.fecha));
  const p = r.posiciones, n = p?.versiones.findIndex((v) => v.version === e.version) ?? -1, esLaDeHoy = p?.versiones.length ? n === p.versiones.length - 1 : true;
  const regla = esLaDeHoy ? r : n >= 0 ? reglaDeVersion(p!.versiones[n]) : undefined, suya = regla && cubreDe(regla);
  if (regla && Array.isArray(suya) && cubre(suya)) {
    const cuentan = loQueCuenta(r, g.vf.filter(deAntes), g.intentos.filter(deAntes), g.aprobadas, esLaDeHoy ? undefined : n);
    const marcas = marcasNuevas(regla, cuentan.vf, n >= 0 ? enVersion(regla, p!, p!.versiones[n], cuentan.intentos) : cuentan.intentos, [], [], false, true);
    if (marcas) fechas.push(...marcas.map((m) => ms(m.fecha)));
  }
  return fechas.length ? Math.min(...fechas) : undefined;
}

/**
 * Las marcas de quien cumplió, antes de cada vez que se apagaron los niveles, todo lo que se pedía entonces: esa evaluación y cada paso de las
 * demás clases esenciales. Justo en el corte ya no es de antes, y un paso sin fecha no alcanza: no se supone nada. La fecha es la de lo último
 * que hizo. No dicen que se haya evaluado ni terminado ninguna de las que eran para profundizar.
 */
export function marcasDeReversiones(m: TramoConEvaluacion, leer: LeerClase, guardado: GuardadoDeEvaluacion): MarcaCombinada[] {
  if (!m.ambito || !usaEvaluacion(m.evaluacion)) return [];
  const r = m.evaluacion;
  return (m.revertidas ?? []).flatMap((x): MarcaCombinada[] => {
    const evaluacion = aprobo(r, x, guardado);
    if (evaluacion === undefined) return [];
    const pasos = Object.entries(x.clases).flatMap(([n, ids]) => {
      const e = leer(m.ambito!, `${m.id}/${n.padStart(2, "0")}`);
      return ids.length ? ids.map((id) => (e?.completos.includes(id) ? ms(e.fechas[id]) : NaN)) : [NaN];
    });
    if (!pasos.every((f) => f < ms(x.armado))) return [];
    return [{ fecha: new Date(Math.max(evaluacion, ...pasos)).toISOString(), ...loEvaluado(m, x.evaluacion.clases, undefined, x.optativas), terminadas: orden(Object.keys(x.clases).map(Number)), optativas: orden(x.optativas) }];
  });
}
