// El avance de una persona en una carrera, materia por materia: aprobada, en curso, para cursar ya o bloqueada.
// Lo usa la página Mi avance en el navegador, con los pasos que guardó la cuenta o este navegador.
// Sin dependencias, así se prueba con node --test (tools/avance.test.mjs).
//
// El avance de una clase se guarda con el ámbito de su materia: la carrera o, si la materia es común, su base. Por eso
// una materia común aprobada en una carrera aparece aprobada en todas las que la usan: las dos piden el mismo ámbito.
//
// Una materia con evaluación (verdadero o falso o casos en materia.json) no se aprueba terminando las clases: cuenta como
// «aprobada para vos» con la regla de aprobacion.ts. Las demás siguen con la de terminar todas las clases.
// Si la evaluación cubre solo un tramo de clases (evaluacion.clases), la regla aprueba ese tramo; la materia cuenta como
// aprobada cuando además terminó las demás clases del programa (publicadas y con todos sus pasos).
//
// Las clases para profundizar no cuentan para aprobar ni para habilitar, se vean o no (docs/formato.md). Un tramo que solo
// tiene de esas no frena a los que lo piden: les pasa lo que él pide, también en cadena. Se aprueba al terminarlas todas o, si
// tiene evaluación, con su regla.
import { loQuePide, programaAnterior, soloProfundizar, type MarcaTerminado, type ProgramaAnterior, type TerminadoHistorico } from "./terminado.ts";
export { soloProfundizar };
import { aprobadaAntes, aprobadaEntera, aprobadaHistorica, desafiosPasados, empezoEvaluacion, evaluadasConHistorica, faltaParaAprobar, sinAlcance, sinDatos, usaEvaluacion, type DatosEvaluacion, type Falta, type ReglaEvaluacion } from "./aprobacion.ts";
import type { Reversion } from "./reversiones.ts";
import { combinadaQueVale, evaluoLoDeHoy, type Combinada, type MarcaCombinada, type ProgramaHistorico } from "./combinada.ts";
import type { AvisoPrueba } from "./versiones.ts";

export interface MateriaDelPlan {
  id: string;
  titulo: string;
  paso: number;
  /** Las correlativas dentro de la carrera. */
  requiere: string[];
  /** A dónde lleva su cuadrado: la materia o, si todavía no tiene material, su lugar en las correlatividades. */
  href: string;
  /** Con qué id se guarda su avance (carrera o base). Sin material, no hay. */
  ambito?: string;
  /** Cuántas clases tiene su programa, publicadas o no. */
  clasesEnPrograma: number;
  /** Las clases publicadas, con su número en el plan y cuántos pasos tiene cada una. El título, para avisar que se sumó (programa-anterior.ts). */
  clases: ClaseDelPlan[];
  /** Los números de sus clases para profundizar, publicadas o no, si tiene (lib/niveles.ts). */
  profundizar?: number[];
  /** Si el camino tiene los niveles prendidos. */
  conNiveles?: true;
  /** Con los niveles prendidos, optativo o recomendado: ningún otro tramo lo exige (con_niveles, docs/formato.md). Su propio aprobado no cambia. */
  noFrena?: true;
  /** Si tiene evaluación: lo que pide para darla por aprobada para vos (ver aprobacion.ts). */
  evaluacion?: ReglaEvaluacion;
  /** Los números de sus desafíos escritos, si tiene: Mi avance muestra cuántos tienen las pruebas pasadas. */
  desafios?: number[];
  /** Lo que pedía en este camino antes de que se ampliara su evaluación (combinada.ts). */
  anteriores?: ProgramaHistorico[];
  /** Lo que pedía en este camino antes de cada cambio publicado (terminado.ts). */
  terminados?: TerminadoHistorico[];
  /** Lo que pedía, con una evaluación de solo algunas clases, cada vez que el camino apagó los niveles (reversiones.ts). */
  revertidas?: Reversion[];
}

export interface ClaseDelPlan {
  id: string;
  numero: number;
  pasos: number;
  titulo?: string;
}

export type Estado = "aprobada" | "en-curso" | "disponible" | "sin-clases" | "bloqueada";

export interface AvanceMateria {
  estado: Estado;
  /** Cuánto recorrió, de 0 (nada) a 4 (completa), sobre los pasos de las clases publicadas (ver nivel()). No mide lo demostrado. */
  nivel: Nivel;
  /** Pasos completos y pasos en total, de las clases publicadas. */
  pasosHechos: number;
  pasosPublicados: number;
  /** Clases con todos sus pasos completos. */
  clasesHechas: number;
  /** Clases del programa (publicadas o no). */
  clasesTotal: number;
  clasesPublicadas: number;
  /** Correlativas que todavía no aprobó, en el orden del plan. En lugar de una que no frena, las que pide ella. */
  faltan: string[];
  /** No le falta ninguna, pero alguna de las que pide ella misma está sin aprobar y no frena: es todo para profundizar o el camino la declara así. */
  sinOptativas?: true;
  /**
   * Sin aprobar, pero con todas las clases publicadas que cuentan terminadas: si le quedan clases sin publicar y si le falta la
   * evaluación. quedanProfundizar: además le queda sin terminar alguna para profundizar, que no cuenta (se vea o no).
   */
  alDia?: { sinPublicar: boolean; evaluacion: boolean; quedanProfundizar?: true };
  /**
   * Sin aprobar y con alguna clase publicada sin terminar que no es para profundizar: es donde se puede decir «Seguí por acá».
   * No depende de si las de profundizar se ven.
   */
  quedanClases?: true;
  /** Tiene clases publicadas, pero todas son para profundizar y están ocultas. */
  todoOculto?: true;
  /** En una materia con evaluación: qué le falta para que cuente como aprobada para vos (vacío si ya cuenta). */
  faltaEvaluacion?: Falta[];
  /** Si la evaluación cuenta como aprobada solo por la aprobación guardada: cuándo (ver aprobadaAntes en aprobacion.ts). */
  aprobadaAntes?: string;
  /** Si de esa aprobación no se sabe qué clases cubría la evaluación. */
  sinAlcance?: true;
  /** Aprobada cuando la evaluación decía cubrir el tramo entero: qué clases se evaluaron (evaluadasConHistorica en aprobacion.ts). El resto no está evaluado. */
  evaluadas?: { clases: number[]; corregida: boolean };
  /** Aprobada con una evaluación que cubría menos y las demás clases terminadas, antes de que se ampliara (combinada.ts). */
  combinada?: Combinada;
  /** Cumplió lo que se pedía mientras cambiaba la evaluación, y no se sabe si fue antes (combinada.ts). Sigue sin aprobar. */
  enSuspenso?: true;
  /** Si aprobó la prueba con una versión que no mide todo lo de hoy, o no se sabe con cuál (versiones.ts). */
  avisoPrueba?: AvisoPrueba;
  /** Si sigue aprobada porque terminó las clases que pedía el camino en ese momento: cuándo y qué se sumó, también una evaluación (terminado.ts). */
  programaAnterior?: ProgramaAnterior<ClaseDelPlan>;
  /** Terminó todas las clases del programa, también las de profundizar. */
  todoHecho?: true;
  /** Si tiene desafíos escritos: de cuántos marcó que pasó las pruebas. */
  desafios?: { pasados: number; total: number };
  /**
   * Si la evaluación cubre solo un tramo de clases: cuáles, si cumplió la regla (aprobado) y si terminó las demás clases
   * del programa, sin las de profundizar (sinResto: no queda ninguna). La materia está aprobada con las dos cosas.
   */
  tramo?: { clases: number[]; aprobado: boolean; restoTerminado: boolean; sinResto?: true };
  /**
   * Si aprobó la evaluación de ese tramo de clases y la materia sigue en curso: cuántas de las demás clases que cuentan para aprobar
   * le falta terminar y cuántas de esas ya están publicadas. cuentaEvaluada: todas las clases que se cuentan (clasesPublicadas)
   * entran en la evaluación, así que no hace falta terminarlas. Es para decirlo (estado-tramo.ts): no decide nada.
   */
  restan?: { clases: number; publicadas: number; cuentaEvaluada?: true };
}

/** Pasos completos de una clase según dónde esté guardado el avance (la cuenta o el navegador). */
export type Hechos = (ambito: string, clase: string) => number;

/**
 * Lo que hizo de la evaluación de una materia (el verdadero o falso, los intentos de la lista y las pruebas de los
 * desafíos), según su ámbito.
 */
export type Evaluaciones = (ambito: string, materia: string) => DatosEvaluacion | undefined;

/**
 * Aprobada: terminó todas las clases del programa que no son para profundizar (todas publicadas y con todos sus pasos), o todas,
 * si son todas para profundizar. No hay notas: aprobar es terminar.
 * En una materia con evaluación, en cambio, aprobada es cumplir la regla de aprobacion.ts («aprobada para vos»). Si la
 * evaluación cubre un tramo, la regla aprueba esas clases y las demás tienen que estar terminadas.
 * En curso: completó algún paso (o hizo algo de la evaluación, o pasó las pruebas de un desafío) y todavía no la aprobó.
 * Disponible: no empezó, tiene aprobadas sus correlativas y alguna clase publicada.
 * Sin clases: como disponible, pero todavía no tiene ninguna clase publicada.
 * Bloqueada: no empezó y le falta alguna correlativa.
 *
 * Con sinProfundizar, las clases para profundizar no entran en lo que se cuenta (clases, pasos y nivel). El estado no depende
 * de eso: ocultar clases no aprueba, desaprueba, habilita ni frena nada.
 *
 * terminados: las aprobaciones guardadas por terminar las clases, en este camino (terminado.ts). Una aprobación queda, también si
 * después se le suma una evaluación: esa no se da por hecha.
 * combinadas: lo mismo, de haber aprobado una evaluación que cubría una parte y terminado el resto, si después se amplió (combinada.ts).
 */
export function avanceDeCarrera(plan: MateriaDelPlan[], hechos: Hechos, evaluaciones: Evaluaciones = () => undefined, sinProfundizar = false, terminados: (materia: string) => MarcaTerminado[] = () => [], combinadas: (materia: string) => MarcaCombinada[] = () => []): Map<string, AvanceMateria> {
  const propio = new Map(
    plan.map((m) => {
      const pasos = (c: { id: string; pasos: number }) => (m.ambito ? Math.min(hechos(m.ambito, c.id), c.pasos) : 0);
      const hecha = (c: { id: string; pasos: number }) => c.pasos > 0 && pasos(c) >= c.pasos;
      const profunda = (c: { numero: number }) => !!m.profundizar?.includes(c.numero);
      const cuentan = sinProfundizar ? m.clases.filter((c) => !profunda(c)) : m.clases;
      const clasesHechas = cuentan.filter(hecha).length;
      const pasosHechos = cuentan.reduce((n, c) => n + pasos(c), 0);
      const pasosPublicados = cuentan.reduce((n, c) => n + c.pasos, 0);
      // Las que cuentan para aprobar. Nunca por no tener nada que contar: si son todas para profundizar, hay que terminarlas.
      const { piden, sinPublicar } = loQuePide(m);
      const publicadasHechas = piden.length > 0 && piden.every(hecha);
      const quedanProfundizar = !soloProfundizar(m) && !!m.profundizar?.some((n) => !m.clases.some((c) => c.numero === n && hecha(c)));
      const quedanClases = m.clases.some((c) => !profunda(c) && !hecha(c));
      const todoHecho = m.clases.length > 0 && m.clases.length >= m.clasesEnPrograma && m.clases.every(hecha);
      const avisoPrueba = m.evaluacion && m.ambito ? evaluaciones(m.ambito, m.id)?.avisoPrueba : undefined;
      const cuentas = { avisoPrueba, todoHecho, publicadasHechas, sinPublicar, quedanProfundizar, quedanClases, clasesHechas, pasosHechos, pasosPublicados, clasesPublicadas: cuentan.length };
      const datos = m.ambito ? evaluaciones(m.ambito, m.id) : undefined;
      const escritos = m.desafios ?? [];
      const desafios = escritos.length ? { pasados: desafiosPasados({ desafios: escritos }, datos), total: escritos.length } : undefined;
      if (usaEvaluacion(m.evaluacion) && m.ambito) {
        // Aprobó cuando la evaluación decía cubrir el tramo entero y no era así (conAlcance en aprobacion.ts).
        const historica = aprobadaHistorica(datos), evaluadas = evaluadasConHistorica(datos);
        const faltaEvaluacion = faltaParaAprobar(m.evaluacion, datos ?? sinDatos());
        // Aprobó el tramo entero cuando la evaluación lo cubría: queda, aunque ahora cubra solo algunas clases.
        const entera = aprobadaEntera(m.evaluacion, datos);
        const guardada = entera ?? aprobadaAntes(m.evaluacion, datos ?? sinDatos()), antes = guardada?.fecha, sinSaber = sinAlcance(guardada, avisoPrueba);
        const algo = m.clases.some((c) => pasos(c) > 0) || empezoEvaluacion(datos);
        const enTramo = m.evaluacion.clases;
        // Aprobó por terminar las clases, antes de que tuviera evaluación: sigue aprobada. Dice lo que cambió y todavía no hizo.
        const marca = programaAnterior(m, terminados(m.id), hecha);
        const anteriorSi = (aprobada: boolean) => (marca && faltaEvaluacion.length ? { ...marca, evaluacion: true as const } : marca && (!aprobada || marca.esenciales.length || marca.nuevas.length) ? marca : undefined);
        const conserva = !historica && !marca && !entera ? combinadaQueVale(m, combinadas(m.id)) : undefined;
        const combinada = evaluoLoDeHoy(m.evaluacion, datos ?? sinDatos()) ? undefined : conserva;
        if (combinada) return [m.id, { aprobada: true, algo, ...cuentas, avisoPrueba: undefined, faltaEvaluacion: [], antes: combinada.evaluadas.length ? undefined : combinada.fecha, sinSaber: !combinada.evaluadas.length && !combinada.cubria, anterior: undefined, desafios, tramo: undefined, evaluadas: { clases: combinada.evaluadas, corregida: false }, combinada }];
        if (enTramo?.length && !entera) {
          // Las clases fuera del tramo se aprueban como siempre: todas publicadas y terminadas, sin las de profundizar.
          const resto = m.clases.filter((c) => !enTramo.includes(c.numero) && !profunda(c));
          const restoEnPrograma = m.clasesEnPrograma - new Set([...enTramo, ...(m.profundizar ?? [])]).size;
          const tramo = { clases: enTramo, aprobado: faltaEvaluacion.length === 0, restoTerminado: resto.length >= restoEnPrograma && resto.every(hecha), ...(restoEnPrograma > 0 ? {} : { sinResto: true as const }) };
          const aprobada = tramo.aprobado && tramo.restoTerminado;
          const terminadas = resto.filter(hecha).length;
          const restan = tramo.aprobado && !aprobada && !marca ? { clases: Math.max(resto.length, restoEnPrograma) - terminadas, publicadas: resto.length - terminadas, ...(cuentan.length && cuentan.every((c) => enTramo.includes(c.numero)) ? { cuentaEvaluada: true as const } : {}) } : undefined;
          // Ya lo conservaba y además aprobó la de hoy: aunque después se haya sumado una clase, no lo pierde por eso.
          if (conserva && !aprobada) return [m.id, { aprobada: true, algo, ...cuentas, faltaEvaluacion: [], antes: undefined, anterior: undefined, desafios, tramo: undefined, evaluadas: conserva.deHoy && !conserva.evaluadas.length ? undefined : { clases: conserva.deHoy ? conserva.evaluadas : enTramo, corregida: false } }];
          if (!historica || (aprobada && tramo.sinResto)) return [m.id, { aprobada: aprobada || !!marca, algo, ...cuentas, faltaEvaluacion, antes, sinSaber, anterior: anteriorSi(aprobada), desafios, tramo, restan }];
        }
        // Lo que habilita y lo que se ve no cambian, pero la evaluación cuenta solo para las clases que cubría de verdad.
        if (historica) return [m.id, { aprobada: true, algo, ...cuentas, faltaEvaluacion: [], antes: evaluadas?.clases.length ? undefined : historica.fecha, sinSaber: !evaluadas?.clases.length && sinAlcance({ sinCubre: true }, avisoPrueba), anterior: undefined, desafios, tramo: undefined, evaluadas }];
        const aprobada = faltaEvaluacion.length === 0;
        return [m.id, { aprobada: aprobada || !!marca, algo, ...cuentas, faltaEvaluacion, antes, sinSaber, anterior: anteriorSi(aprobada), desafios, tramo: undefined }];
      }
      const algo = m.clases.some((c) => pasos(c) > 0) || !!desafios?.pasados;
      const terminada = publicadasHechas && !sinPublicar;
      const anterior = terminada ? undefined : programaAnterior(m, terminados(m.id), hecha);
      return [m.id, { aprobada: terminada || !!anterior, algo, ...cuentas, faltaEvaluacion: undefined as Falta[] | undefined, antes: undefined as string | undefined, anterior, desafios, tramo: undefined }];
    }),
  );
  // Lo que pide cada una, con lo que pide una que no frena en su lugar: así tampoco frena por medio de otra. Aprobar esa tampoco cambia lo habilitado.
  const noFrena = (m: MateriaDelPlan) => soloProfundizar(m) || !!m.noFrena;
  const porId = new Map(plan.map((m) => [m.id, m]));
  const orden = new Map(plan.map((m, i) => [m.id, i]));
  const pide = (m: MateriaDelPlan, vistas = new Set<string>()): Set<string> => {
    for (const r of m.requiere) {
      if (vistas.has(r)) continue;
      vistas.add(r);
      const otra = porId.get(r);
      if (otra && noFrena(otra)) pide(otra, vistas);
    }
    return vistas;
  };
  const resultado = new Map<string, AvanceMateria>();
  for (const m of plan) {
    const p = propio.get(m.id)!;
    const sinAprobar = [...pide(m)].filter((r) => r !== m.id && !propio.get(r)?.aprobada);
    const optativa = (r: string) => porId.has(r) && noFrena(porId.get(r)!);
    const faltan = sinAprobar.filter((r) => !optativa(r)).sort((a, b) => (orden.get(a) ?? 0) - (orden.get(b) ?? 0));
    // Una materia sin clases publicadas no se cuenta como para cursar: todavía no hay nada que cursar.
    const estado: Estado = p.aprobada ? "aprobada" : p.algo ? "en-curso" : faltan.length > 0 ? "bloqueada" : m.clases.length ? "disponible" : "sin-clases";
    // El cuadrado mide lo recorrido: los pasos de las clases publicadas. Lo demostrado (el verdadero o falso, los casos y
    // los desafíos) se muestra aparte, por criterio (ver repaso.ts). Aprobada se pinta completa.
    const nivelMateria = p.aprobada ? 4 : nivel(p.pasosPublicados ? p.pasosHechos / p.pasosPublicados : 0);
    resultado.set(m.id, {
      estado,
      nivel: nivelMateria,
      pasosHechos: p.pasosHechos,
      pasosPublicados: p.pasosPublicados,
      clasesHechas: p.clasesHechas,
      clasesTotal: m.clasesEnPrograma - (sinProfundizar ? (m.profundizar?.length ?? 0) : 0),
      clasesPublicadas: p.clasesPublicadas,
      faltan,
      ...(!faltan.length && m.requiere.some((r) => sinAprobar.includes(r)) ? { sinOptativas: true as const } : {}),
      ...(!p.aprobada && p.publicadasHechas ? { alDia: { sinPublicar: p.sinPublicar, evaluacion: !!p.faltaEvaluacion?.length, ...(p.quedanProfundizar ? { quedanProfundizar: true as const } : {}) } } : {}),
      ...(!p.aprobada && p.quedanClases ? { quedanClases: true as const } : {}),
      ...(m.clases.length && !p.clasesPublicadas ? { todoOculto: true as const } : {}),
      ...(p.faltaEvaluacion ? { faltaEvaluacion: p.faltaEvaluacion } : {}),
      ...(p.antes ? { aprobadaAntes: p.antes } : {}),
      ...(p.antes && "sinSaber" in p && p.sinSaber ? { sinAlcance: true as const } : {}),
      ...(p.avisoPrueba ? { avisoPrueba: p.avisoPrueba } : {}),
      ...("evaluadas" in p && p.evaluadas ? { evaluadas: p.evaluadas } : {}),
      ...("combinada" in p && p.combinada ? { combinada: p.combinada } : {}),
      ...(p.anterior ? { programaAnterior: p.anterior } : {}),
      ...(p.todoHecho ? { todoHecho: true as const } : {}),
      ...(p.desafios ? { desafios: p.desafios } : {}),
      ...(p.tramo ? { tramo: p.tramo } : {}),
      ...("restan" in p && p.restan ? { restan: p.restan } : {}),
    });
  }
  return resultado;
}

/** Los cinco niveles de intensidad de un cuadrado: 0 nada, 1 poco, 2 la mitad, 3 casi, 4 completa. */
export type Nivel = 0 | 1 | 2 | 3 | 4;

/** Desde qué fracción empieza cada nivel: la mitad desde el 40 %, casi desde el 70 %, completa solo con el 100 %. */
export const CORTES = { mitad: 0.4, casi: 0.7 } as const;

/**
 * El nivel de una fracción entre 0 y 1. Nada es 0 justo y completa es 1 justo: el primer paso ya pinta el cuadrado y el
 * último paso que falta todavía se nota. En una materia, la fracción es pasos completos sobre pasos de las clases
 * publicadas (aprobada es siempre 4); en la tira de actividad, los pasos de ese día sobre los del día con más pasos.
 */
export function nivel(fraccion: number): Nivel {
  if (!(fraccion > 0)) return 0;
  if (fraccion >= 1) return 4;
  if (fraccion >= CORTES.casi) return 3;
  if (fraccion >= CORTES.mitad) return 2;
  return 1;
}

/** Qué texto dice por qué se puede cursar uno que está «disponible». Si le queda sin aprobar alguno que no frena, no dice que ya los aprobó. */
export const textoDisponible = (a: Pick<AvanceMateria, "sinOptativas">, m: Pick<MateriaDelPlan, "requiere">) =>
  a.sinOptativas ? "avance.largo.disponibleSinOptativas" : m.requiere.length ? "avance.largo.disponible" : "avance.largo.disponibleSin";

/** Cuántas materias hay en cada estado. */
export function contar(avance: Map<string, AvanceMateria>): Record<Estado, number> {
  const n: Record<Estado, number> = { aprobada: 0, "en-curso": 0, disponible: 0, "sin-clases": 0, bloqueada: 0 };
  for (const a of avance.values()) n[a.estado]++;
  return n;
}

/** Lo que este navegador guardó de una clase (ver clase.ts): pasos completos, entregas y respuestas. */
export interface EstadoLocal {
  completos: string[];
  /** Cuándo completó cada paso (ISO 8601). Solo de los pasos completados desde que el navegador guarda la fecha. */
  fechas: Record<string, string>;
  entregas: Record<string, string>;
  autoev: Record<string, { respuesta: string; correcta: boolean | null }>;
}

/** Lee lo guardado de una clase, tolerando lo que no tenga forma. null si no hay nada. */
export function leerEstadoLocal(texto: string | null): EstadoLocal | null {
  if (!texto) return null;
  try {
    const e = JSON.parse(texto);
    if (!e || typeof e !== "object") return null;
    const completos = Array.isArray(e.completos) ? e.completos.filter((x: unknown) => typeof x === "string") : [];
    const entregas = e.entregas && typeof e.entregas === "object" ? e.entregas : {};
    const autoev = e.autoev && typeof e.autoev === "object" ? e.autoev : {};
    if (!completos.length && !Object.keys(entregas).length && !Object.keys(autoev).length) return null;
    const fechas: Record<string, string> = {};
    if (e.fechas && typeof e.fechas === "object") {
      for (const paso of completos) {
        const f = e.fechas[paso];
        if (typeof f === "string" && Number.isFinite(Date.parse(f))) fechas[paso] = f;
      }
    }
    return { completos: [...new Set<string>(completos)], fechas, entregas, autoev };
  } catch {
    return null;
  }
}

// --- Actividad por día (la tira de arriba de Mi avance)

/** El día de una fecha en la zona horaria de quien mira (la del navegador): "2026-12-15". */
export function diaLocal(fecha: Date): string {
  const d = (n: number) => String(n).padStart(2, "0");
  return `${fecha.getFullYear()}-${d(fecha.getMonth() + 1)}-${d(fecha.getDate())}`;
}

/** Un día de la tira. */
export interface DiaActividad {
  /** "2026-12-15". */
  dia: string;
  fecha: Date;
  pasos: number;
  nivel: Nivel;
}

export interface Actividad {
  /** Una columna por semana, de lunes a domingo. Los días antes del primero o después de hoy son null. */
  semanas: (DiaActividad | null)[][];
  /** En qué semana (columna) está el día 1 de cada mes; la primera columna lleva el mes del primer día si hay lugar. */
  meses: { semana: number; fecha: Date }[];
  total: number;
  diasActivos: number;
  /** Días seguidos con algún paso hasta hoy (o hasta ayer, si hoy todavía no hizo ninguno). */
  rachaActual: number;
  rachaMayor: number;
  /** El día con más pasos. */
  maximo: number;
}

/** Cuántos días tiene la tira: el último año, hoy incluido. */
export const DIAS_ACTIVIDAD = 365;

const sumarDias = (f: Date, n: number) => new Date(f.getFullYear(), f.getMonth(), f.getDate() + n);

/**
 * La tira de actividad del último año: los pasos completados de cada día, en la zona horaria del navegador. Las fechas
 * que no se pueden leer, las de antes del primer día y las de después de hoy no cuentan.
 */
export function actividad(fechas: Iterable<string>, hoy: Date = new Date()): Actividad {
  const ultimo = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const primero = sumarDias(ultimo, -(DIAS_ACTIVIDAD - 1));
  const porDia = new Map<string, number>();
  for (const f of fechas) {
    const ms = Date.parse(f);
    if (!Number.isFinite(ms)) continue;
    const fecha = new Date(ms);
    if (fecha < primero || fecha >= sumarDias(ultimo, 1)) continue;
    const dia = diaLocal(fecha);
    porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
  }
  const maximo = Math.max(0, ...porDia.values());
  // La primera columna empieza el lunes de la semana del primer día.
  const lunes = sumarDias(primero, -((primero.getDay() + 6) % 7));
  const semanas: (DiaActividad | null)[][] = [];
  const meses: { semana: number; fecha: Date }[] = [];
  let racha = 0, rachaMayor = 0, total = 0, diasActivos = 0;
  for (let inicio = lunes, s = 0; inicio <= ultimo; inicio = sumarDias(inicio, 7), s++) {
    const semana: (DiaActividad | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const fecha = sumarDias(inicio, i);
      if (fecha < primero || fecha > ultimo) {
        semana.push(null);
        continue;
      }
      const dia = diaLocal(fecha);
      const pasos = porDia.get(dia) ?? 0;
      semana.push({ dia, fecha, pasos, nivel: nivel(maximo ? pasos / maximo : 0) });
      if (fecha.getDate() === 1) meses.push({ semana: s, fecha });
      total += pasos;
      if (pasos) {
        diasActivos++;
        racha++;
        rachaMayor = Math.max(rachaMayor, racha);
      } else if (fecha < ultimo) racha = 0;
    }
    semanas.push(semana);
  }
  // El mes del primer día también lleva su nombre, si queda lugar antes del mes siguiente.
  if (!meses.length || meses[0].semana >= 3) meses.unshift({ semana: 0, fecha: primero });
  // Si hoy no hizo nada todavía, la racha que venía de ayer sigue en pie (racha no se cortó en hoy).
  return { semanas, meses, total, diasActivos, rachaActual: racha, rachaMayor, maximo };
}

/** Las fechas de los pasos guardados en este navegador, una por paso, y cuántos pasos no tienen fecha. */
export function fechasDeEstados(estados: Iterable<EstadoLocal>): { fechas: string[]; sinFecha: number } {
  const fechas: string[] = [];
  let sinFecha = 0;
  for (const e of estados) {
    for (const paso of e.completos) {
      if (e.fechas[paso]) fechas.push(e.fechas[paso]);
      else sinFecha++;
    }
  }
  return { fechas, sinFecha };
}
