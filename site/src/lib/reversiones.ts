// Quien cumplió lo que pedía un tramo con los niveles prendidos (docs/formato.md), y no tiene la marca que lo conserva al apagarlos: la escribe
// una página con los niveles prendidos, y si juntó dos dispositivos después no llegó a escribirse. Se recupera con lo guardado, si todo
// es de antes de que se armara el primer sitio con los niveles apagados (reversiones.json). Un tramo sin evaluación lo recupera terminado.ts
// con lo mismo; acá va el que tiene una evaluación de solo algunas clases, con la marca de combinada.ts.
// Sin el sitio, así se prueba con node --test (tools/reversion.test.mjs).
import { conAlcance, cubreDe, juntarMarcas, marcasNuevas, usaEvaluacion, type AlcanceHistorico, type Intento, type IntentoLista, type MarcaAprobada, type ReglaEvaluacion } from "./aprobacion.ts";
import { aprobacionesAcotadas, enVersion, loQueCuenta, marcasConVersiones, reglaDeVersion } from "./versiones.ts";
import { fechasDeClase } from "./clase-terminada.ts";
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

/**
 * Lo guardado, con las aprobaciones que cumplen sus intentos: las mismas que guarda Mi avance (evaluacionLocal). Así recupera lo mismo una página
 * que no las guarda. historico: si la evaluación dijo cubrir más clases de las que cubría, y entonces todo va con lo que cubría de verdad.
 */
export function conSusAprobaciones(r: ReglaEvaluacion | undefined, g: GuardadoDeEvaluacion, historico: AlcanceHistorico | undefined, registros?: Parameters<typeof marcasConVersiones>[4]): GuardadoDeEvaluacion {
  const con = (aprobadas: MarcaAprobada[]) => ({ ...g, aprobadas });
  if (!historico) return con((r && marcasConVersiones(r, g.vf, g.intentos, g.aprobadas, registros)) ?? g.aprobadas);
  return conAlcance(historico, con(r ? juntarMarcas(g.aprobadas, aprobacionesAcotadas(r, g, conAlcance(historico, g), registros)) : g.aprobadas));
}

const ms = (fecha: string | undefined) => Date.parse(fecha ?? "");
const orden = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

/**
 * La primera vez que aprobó la evaluación que se pedía, si fue antes del corte: con los intentos de antes o con una aprobación guardada de antes. Lo que
 * haya hecho después no lo quita: ni un repaso, ni otro intento, ni una aprobación con fecha posterior. undefined si no consta: un intento sin
 * fecha, o que no dice qué cubría y no se puede saber por su versión, no alcanza.
 */
function aprobo(r: ReglaEvaluacion, { evaluacion: e, armado }: Reversion, g: GuardadoDeEvaluacion): MarcaAprobada | undefined {
  const deAntes = (x: { fecha: string } | null) => !!x && ms(x.fecha) < ms(armado), cubre = (clases: number[] | undefined) => !!clases && e.clases.every((n) => clases.includes(n));
  const aprobadas = g.aprobadas.filter((m) => deAntes(m) && !m.sinCubre && !m.historica && cubre(m.clases));
  const p = r.posiciones, n = p?.versiones.findIndex((v) => v.version === e.version) ?? -1, esLaDeHoy = p?.versiones.length ? n === p.versiones.length - 1 : true;
  const regla = esLaDeHoy ? r : n >= 0 ? reglaDeVersion(p!.versiones[n]) : undefined, suya = regla && cubreDe(regla);
  if (regla && Array.isArray(suya) && cubre(suya)) {
    const cuentan = loQueCuenta(r, g.vf.filter(deAntes), g.intentos.filter(deAntes), g.aprobadas, esLaDeHoy ? undefined : n);
    const marcas = marcasNuevas(regla, cuentan.vf, n >= 0 ? enVersion(regla, p!, p!.versiones[n], cuentan.intentos) : cuentan.intentos, [], [], false, true);
    if (marcas) aprobadas.push(...marcas);
  }
  // De dos con la misma fecha, la que dice qué preguntó su prueba.
  return aprobadas.sort((a, b) => ms(a.fecha) - ms(b.fecha) || Number(!a.prueba?.midio) - Number(!b.prueba?.midio))[0];
}

/**
 * Las marcas de quien cumplió, antes de cada vez que se apagaron los niveles, todo lo que se pedía entonces: esa evaluación y cada paso de las
 * demás clases esenciales. Justo en el corte ya no es de antes, y un paso sin fecha no alcanza: no se supone nada. La fecha es la de lo último
 * que hizo. De una clase a la que se le sumaron pasos y conservaba terminada, alcanza con los de antes (fechasDeClase). Se evaluó lo que dice la prueba con la que aprobó: el nivel de una clase pudo cambiar entre que rindió y que se apagaron. Si no lo
 * dice, no se da por evaluada ninguna de las que eran para profundizar.
 */
export function marcasDeReversiones(m: TramoConEvaluacion, leer: LeerClase, guardado: GuardadoDeEvaluacion): MarcaCombinada[] {
  if (!m.ambito || !usaEvaluacion(m.evaluacion)) return [];
  const r = m.evaluacion;
  return (m.revertidas ?? []).flatMap((x): MarcaCombinada[] => {
    const aprobada = aprobo(r, x, guardado);
    if (!aprobada) return [];
    const pasos = Object.entries(x.clases).flatMap(([n, ids]) => fechasDeClase(leer(m.ambito!, `${m.id}/${n.padStart(2, "0")}`), ids));
    if (!pasos.every((f) => f < ms(x.armado))) return [];
    const lo = loEvaluado(m, x.evaluacion.clases, aprobada, x.optativas), optativas = orden(x.optativas.filter((n) => !lo.evaluadas.includes(n)));
    // La prueba preguntó todas las que eran para profundizar: con lo demás terminado está todo el programa, y no hay nada que recuperar.
    if (!optativas.length && !lo.cubria) return [];
    return [{ fecha: new Date(Math.max(ms(aprobada.fecha), ...pasos)).toISOString(), ...lo, terminadas: orden(Object.keys(x.clases).map(Number)), optativas }];
  });
}
