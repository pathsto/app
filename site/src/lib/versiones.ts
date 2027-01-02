// Las versiones de la evaluación de un tramo en el sitio (evaluacion.lista_posiciones; ver tools/versiones.mjs y
// docs/evaluacion.md). Un intento guarda las casillas por su número: acá se sabe qué casilla era cada una el día que se hizo,
// y qué medía la prueba que se aprobó. Sin versiones, todo queda igual.
// Solo depende de aprobacion.ts, así se prueba con node --test (tools/versiones-sitio.test.mjs).
import { alcanza, cubreDe, cubriaLoDeHoy, datosDe, diaLocal, faltaParaAprobar, intentoSuficiente, textoTramo, conCriterios, juntarMarcas, marcasNuevas, nivelDeCriterio, type DatosEvaluacion, type Falta, type Intento, type IntentoLista, type MarcaAprobada, type Prueba, type ReglaEvaluacion } from "./aprobacion.ts";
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
  /** En el sitio, esas clases, si cubría el tramo entero y se sabe cuáles eran (posicionesPara). */
  cubria?: number[];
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
 * en contenido.ts). Cuáles eran queda en cubria: el plan pudo crecer después. exige: el tramo las dice siempre, también cuando son todas (evaluaciones-historicas.json).
 */
export const posicionesPara = (p: Posiciones, exige: boolean): Posiciones => ({ ...p, versiones: p.versiones.map(({ entero, clases, ...v }) => ({ ...v, ...(!clases ? {} : exige || !entero ? { clases } : { cubria: clases }) })) });

const enOrden = (p: Posiciones, version: string) => p.versiones.findIndex((v) => v.version === version);
export const versionDeHoy = (r: ReglaEvaluacion | undefined): string | undefined => r?.posiciones?.versiones.at(-1)?.version;

// La versión de un intento de la lista va al final de su id: una versión vieja del sitio descarta los campos que no conoce,
// pero el id lo conserva.
const EN_EL_ID = /~v([1-9]\d*)$/;
export const idConVersion = (id: string, r: ReglaEvaluacion | undefined) => (versionDeHoy(r) ? `${id}~v${versionDeHoy(r)}` : id);
// Antes de la versión va la huella del texto del caso que se resolvió (huellaDeCaso, en tools/idiomas.mjs), por lo mismo.
const CONSIGNA_EN_EL_ID = /~c([0-9a-f]{8})(?:~v[1-9]\d*)?$/;
export const idConConsigna = (id: string, consigna: string | undefined) => (consigna ? `${id}~c${consigna}` : id);
const casoMarcado = (r: ReglaEvaluacion | undefined, caso: string) => !!r?.pares.some((p) => p.consigna_incierta?.includes(caso));
/** Si el texto de ese caso se cambió por otro con el mismo id y el intento no dice cuál se resolvió. No se deduce de la fecha ni de la versión. */
export const consignaIncierta = (r: ReglaEvaluacion | undefined, i: { id: string; caso: string }): boolean => casoMarcado(r, i.caso) && !CONSIGNA_EN_EL_ID.test(i.id);
/** Si el texto de ese caso se cambió por otro y el intento dice que es de uno que no es el de hoy. Si la huella no está entera, no se sabe: es consignaIncierta. */
export const consignaDistinta = (r: ReglaEvaluacion | undefined, i: { id: string; caso: string }): boolean => {
  const suya = CONSIGNA_EN_EL_ID.exec(i.id)?.[1], hoy = r?.consignas?.[i.caso];
  return casoMarcado(r, i.caso) && !!suya && !!hoy && suya !== hoy;
};
/** Qué avisar de la versión del caso de un intento: la clave de su texto en evaluarte.lista. Es solo un aviso: no cambia nada de lo evaluado. */
export const avisoDeConsigna = (r: ReglaEvaluacion | undefined, i: { id: string; caso: string }) => (consignaIncierta(r, i) ? "consignaIncierta" : consignaDistinta(r, i) ? "consignaDistinta" : undefined);
const versionDicha = (i: { id: string }) => EN_EL_ID.exec(i.id)?.[1];
export const versionDeIntento = (i: { id: string }, p: Posiciones) => versionDicha(i) ?? p.sin_version;
/** Lo que no dice su versión es de sin_version o de una anterior: desde que el tramo tiene versiones, el sitio la anota siempre. */
const sinDecir = (p: Posiciones) => p.versiones.slice(0, enOrden(p, p.sin_version) + 1);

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
    ...(v.clases?.length ? { clases: v.clases } : v.cubria ? { todas: v.cubria } : {}),
  };
}

type Registros = Parameters<typeof conCriterios>[1];

/**
 * De qué versiones puede ser un intento de la lista: la que dice o, si no la dice, las que tenían esas casillas y ese caso, sin contradecir
 * qué cubría. Como en versionesDePrueba, primero las de cuando el sitio no anotaba la versión. Si no coincide con ninguna, pudo ser cualquiera.
 */
function versionesDeCaso(p: Posiciones, i: IntentoLista): Version[] {
  const dicha = versionDicha(i);
  if (dicha) return p.versiones.filter((v) => v.version === dicha);
  const pudo = p.versiones.filter((v) => Object.keys(i.casillas).every((k) => Number(k) < v.ids.length) && v.pares.some((x) => x.caso === i.caso || x.variante === i.caso) && (i.cubre === undefined || JSON.stringify(i.cubre) === JSON.stringify(v.clases ?? "todo")));
  const deAntes = pudo.filter((v) => sinDecir(p).includes(v));
  return deAntes.length ? deAntes : pudo.length ? pudo : p.versiones;
}

/**
 * Los últimos n intentos de la lista y, si quedaron más atrás, los que prueban que se resolvió bien: recortar no puede borrar lo que hace
 * falta para saber cuándo se cumplió, aunque la otra parte esté en otro dispositivo. De cada caso, por lo que dice el id (qué midió, la
 * consigna y la versión) y lo que cubría, el primero suficiente y el primero de otro día: el caso y su variante cuentan en días distintos.
 * Es suficiente si lo es con la regla de hoy o con la de una versión de la que pudo ser.
 */
export function recortarLista(r: ReglaEvaluacion | undefined, intentos: IntentoLista[], n: number): IntentoLista[] {
  if (!r || intentos.length <= n) return intentos.slice(-n);
  const p = r.posiciones, viejos = intentos.slice(0, -n), firma = (i: IntentoLista) => JSON.stringify([i.caso, i.id.replace(/^[^~]*/, ""), i.cubre]);
  const bien = (i: IntentoLista) => intentoSuficiente(r, intentosDeHoy(r, [i])[0]) || (!!p?.versiones.length && versionesDeCaso(p, i).some((v) => { const suya = reglaDeVersion(v); return intentoSuficiente(suya, enVersion(suya, p, v, [i])[0]); }));
  const dias = new Map<string, Set<string>>();
  const quedan = viejos.filter((i) => {
    const suyos = dias.get(firma(i)) ?? new Set<string>(), dia = diaLocal(i.fecha);
    if (suyos.size === 2 || suyos.has(dia) || !bien(i)) return false;
    return dias.set(firma(i), suyos.add(dia)), true;
  });
  return [...quedan, ...intentos.slice(-n)];
}

/**
 * Si una versión cubría lo que cubre una regla. Una que cubría el tramo entero vale para la que lo cubre entero, aunque el plan haya crecido;
 * para una que cubre algunas clases, tiene que haber cubierto esas. Si no nombra las suyas, son las que medía su prueba. Si tampoco se
 * sabe, no vale para una que cubre algunas: haber cubierto «el tramo entero» no dice que esas clases estuvieran.
 */
const clasesDe = (v: Version) => v.clases ?? v.cubria ?? v.prueba?.clases;
const cubriaLoDe = (r: ReglaEvaluacion, v: Version) => (!r.clases?.length && !v.clases?.length) || (!!clasesDe(v) && alcanza(r, clasesDe(v)!));

/**
 * Los intentos que cuentan para lo que pide una regla: la de hoy o, con n, la de una versión anterior, por su posición. Uno cuenta si
 * cubría todas las clases que la regla cubre: se comparan las clases, no cuántas son. Lo dice el intento (cubre) o su versión. Si
 * no dice la versión, tiene que valer con todas las que pudo ser: no se elige ninguna, ni por la fecha ni la que más conviene. Sin
 * versiones, uno que no dice qué cubría cuenta como siempre, salvo que otro o una aprobación muestren que la evaluación cambió. A uno que
 * no dice qué cubría, si todas las que pudo ser lo dicen y alcanza, se le agrega en la copia.
 */
export function loQueCuenta(r: ReglaEvaluacion, vf: Intento[], intentos: IntentoLista[], aprobadas: MarcaAprobada[], n?: number): { vf: Intento[]; intentos: IntentoLista[] } {
  const p = r.posiciones, todos = [...vf, ...intentos].filter(Boolean);
  if (!p?.versiones.length) {
    // Uno del tramo entero tampoco dice qué clases eran: si la de hoy cubre algunas, muestra que cambió y no cuenta para ella.
    const dice = (i: Intento | IntentoLista) => (r.clases?.length && i.cubre === "todo" ? false : cubriaLoDeHoy(r, i));
    const cambio = todos.some((i) => dice(i) === false) || aprobadas.some((m) => !alcanza(r, m.clases ?? "todo"));
    const cuenta = (i: Intento | IntentoLista) => !!i && (dice(i) ?? !cambio);
    return { vf: vf.filter(cuenta), intentos: intentos.filter(cuenta) };
  }
  const ultima = n ?? p.versiones.length - 1, a = p.versiones[ultima], regla = n === undefined ? r : reglaDeVersion(a);
  // Dice que cubría el tramo entero y no su versión, y pudo ser una que cubría algunas clases o de cuando el sitio ya la anotaba: no es
  // ninguna de las que se conocen, y no se sabe qué cubría.
  const deNinguna = (posibles: Version[], i: Intento | IntentoLista) => i.cubre === "todo" && ("caso" in i ? versionDicha(i) : i.version) === undefined && posibles.some((v) => v.clases?.length || !sinDecir(p).includes(v));
  const sirve = (posibles: Version[], i: Intento | IntentoLista) => posibles.length > 0 && !deNinguna(posibles, i) && cubriaLoDeHoy(regla, i) !== false && posibles.every((v) => enOrden(p, v.version) <= ultima && cubriaLoDe(regla, v));
  const seSabe = (posibles: Version[]) => posibles.every((v) => !!clasesDe(v) && alcanza(regla, clasesDe(v)!));
  const conLoSuyo = <X extends Intento | IntentoLista>(i: X, sabe: boolean): X => (i.cubre === undefined && sabe ? { ...i, cubre: cubreDe(regla) } : i);
  // Una que no coincide con ninguna no cuenta: no se sabe qué criterios tenía.
  const pruebas = (i: Intento) => versionesDePrueba(p, i);
  // Si de una de las dos no se sabe qué clases medía: todas las que pudo ser cubrían el tramo entero, como la regla, con los mismos criterios.
  const deEnteroAEntero = (posibles: Version[]) => !regla.clases?.length && posibles.every((v) => !v.clases?.length && criteriosIdenticos(v, a) && (mideLoDe(v, a) || sinComparar(v, a)));
  return {
    vf: vf.filter((i) => i && a.prueba && sirve(pruebas(i), i) && (pruebas(i).every((v) => mideLoDe(v, a)) || deEnteroAEntero(pruebas(i)))).map((i) => conLoSuyo(i, seSabe(pruebas(i)) && pruebas(i).every((v) => mideLoDe(v, a)))),
    intentos: intentos.filter((i) => {
      const posibles = versionesDeCaso(p, i), leido = (x: IntentoLista) => intentoSuficiente(regla, enVersion(regla, p, a, [x])[0]);
      return sirve(posibles, i) && (!leido(i) || posibles.every((v) => leido({ ...i, id: `x~v${v.version}` })));
    }).map((i) => conLoSuyo(i, seSabe(versionesDeCaso(p, i)))),
  };
}

/**
 * Las aprobaciones para guardar (marcasNuevas), con la regla de hoy y con la de cada versión anterior, cada una con los intentos que
 * cuentan para ella (loQueCuenta). Una versión anterior mira solo los de esa versión o de antes: no se junta algo de una con algo de
 * una posterior para dar por cumplida una regla que nadie pidió así. soloComprobadas: sin las sinCubre (evaluaciones-historicas.json).
 */
export function marcasConVersiones(r: ReglaEvaluacion, vf: Intento[], intentos: IntentoLista[], aprobadas: MarcaAprobada[], registros: Registros = [], soloComprobadas = false): MarcaAprobada[] | null {
  const hoy = loQueCuenta(r, vf, intentos, aprobadas);
  let nuevas = marcasNuevas(r, hoy.vf, intentosDeHoy(r, hoy.intentos), aprobadas, registros, false, soloComprobadas);
  const p = r.posiciones;
  if (!p) return nuevas;
  p.versiones.slice(0, -1).forEach((v, n) => {
    const regla = reglaDeVersion(v), suyos = loQueCuenta(r, vf, intentos, aprobadas, n);
    const marcas = marcasNuevas(regla, suyos.vf, enVersion(regla, p, v, suyos.intentos), aprobadas, registros, true, soloComprobadas);
    if (marcas) nuevas = juntarMarcas(nuevas ?? aprobadas, marcas);
  });
  // Lo que se acaba de guardar de una versión anterior puede cubrir todo lo de hoy: así no espera a la próxima vez que entre.
  nuevas = (nuevas && marcasNuevas(r, hoy.vf, intentosDeHoy(r, hoy.intentos), nuevas, registros, false, soloComprobadas)) ?? nuevas;
  // La prueba de una aprobación se guarda como la dice su intento, sin lo que se le agregó para leerlo.
  return nuevas && nuevas.map((m) => {
    if (aprobadas.includes(m) || !m.prueba?.cubre || !vf.some((i) => i?.aprobado && i.fecha === m.prueba!.fecha && i.cubre === undefined)) return m;
    const { cubre: _, ...prueba } = m.prueba;
    return { ...m, prueba };
  });
}

/**
 * Las que se suman en un tramo cuya evaluación dijo cubrir más clases de las que cubría (evaluaciones-historicas.json), con los datos de su prueba
 * tal como están guardados. leido: lo guardado, con lo que cubría de verdad (conAlcance).
 */
export function aprobacionesAcotadas(r: ReglaEvaluacion, guardado: { vf: Intento[] }, leido: { vf: Intento[]; intentos: IntentoLista[]; aprobadas: MarcaAprobada[] }, registros: Registros = []): MarcaAprobada[] {
  const nuevas = (marcasConVersiones(r, leido.vf, leido.intentos, leido.aprobadas, registros, true) ?? []).filter((m) => !leido.aprobadas.includes(m));
  for (const nueva of nuevas) {
    const suya = guardado.vf.find((i) => i?.aprobado && i.fecha === nueva.prueba?.fecha);
    if (nueva.prueba && suya && !Array.isArray(suya.cubre)) {
      delete nueva.prueba.cubre;
      if (suya.cubre === "todo") nueva.prueba.cubre = "todo";
    }
  }
  return nuevas;
}

/** Qué clases medía la prueba de una versión: las que dicen sus criterios o, si no las dicen, las de su evaluación. */
const clasesDePrueba = (v: Version) => v.prueba?.clases ?? v.clases ?? v.cubria;
/** Lo que mide la prueba de una versión, para comparar. */
const mide = (v: Version) => JSON.stringify([[...(v.prueba?.criterios ?? [])].sort(), [...(clasesDePrueba(v) ?? [])].sort((a, b) => a - b)]);
/** Si de una de las dos pruebas no se sabe qué clases medía: no se puede decir que midan lo mismo ni que no. */
const sinComparar = (v: Version, otra: Version) => !clasesDePrueba(v) !== !clasesDePrueba(otra);
const tieneSusCriterios = (v: Version, otra: Version) => !!v.prueba && !!otra.prueba && otra.prueba.criterios.every((c) => v.prueba!.criterios.includes(c));
/** Los mismos ids, sin ninguno de más de un lado ni del otro. */
const criteriosIdenticos = (v: Version, otra: Version) => tieneSusCriterios(v, otra) && tieneSusCriterios(otra, v);
/** Si la prueba de una versión medía todo lo que mide la de otra: sus criterios y sus clases. Si ninguna de las dos dice qué clases, tienen que ser los mismos criterios: no se sabe qué medía uno de más. */
const mideLoDe = (v: Version, otra: Version) => { const suyas = clasesDePrueba(v), pide = clasesDePrueba(otra); return tieneSusCriterios(v, otra) && (!!suyas || criteriosIdenticos(v, otra)) && !suyas === !pide && (pide ?? []).every((n) => suyas!.includes(n)); };

/**
 * Si se sabe que una versión sumó algo que la prueba de otra no medía: un criterio, una clase o, de cubrir algunas clases, pasó a cubrir
 * el tramo entero (todas: las del plan de hoy) y hay alguna más. Si de una de las dos no se sabe qué clases medía, con los mismos criterios o con menos no se puede afirmar.
 */
const sumo = (hoy: Version, v: Version, todas?: number[]) => { const suyas = clasesDePrueba(v), pide = clasesDePrueba(hoy); return !tieneSusCriterios(v, hoy) || (!!suyas && !!pide && pide.some((n) => !suyas.includes(n))) || (!!v.clases?.length && !pide && !!todas?.some((n) => !v.clases!.includes(n))); };

/**
 * De qué versiones puede ser una prueba rendida: la que dice o, si no la dice, las que tenían su total y su puntaje para
 * aprobar, sin contradecir cuántos criterios tenía ni qué cubría la evaluación, si también lo dice. Entre esas, las que había
 * cuando el sitio todavía no anotaba la versión. Si miden cosas distintas y la prueba dice el mínimo por criterio, las de ese mínimo.
 */
export function versionesDePrueba(p: Posiciones, prueba: Partial<Prueba>): Version[] {
  const con = p.versiones.filter((v) => v.prueba);
  if (prueba.version !== undefined) return con.filter((v) => v.version === prueba.version);
  const cubria = (v: Version) => prueba.cubre === undefined || JSON.stringify(prueba.cubre) === JSON.stringify(v.clases ?? "todo");
  const todas = con.filter((v) => v.prueba!.total === prueba.total && v.prueba!.aprueba === prueba.aprueba && [undefined, v.prueba!.sorteados ?? v.prueba!.criterios.length].includes(prueba.criterios) && cubria(v));
  const deAntes = todas.filter((v) => sinDecir(p).includes(v)), iguales = deAntes.length ? deAntes : todas;
  if (new Set(iguales.map(mide)).size < 2 || prueba.minimo === undefined) return iguales;
  return iguales.filter((v) => v.prueba!.minimo_por_criterio === prueba.minimo);
}

/**
 * Qué avisar de una prueba aprobada con otra versión. anterior: se sabe que hoy mide algo más (sumo, con todas las que pudo ser), y qué clases medía (vacío si no se sabe). mas: ya
 * medía todo lo de hoy, y algo que se sacó. desconocida: no se sabe cuál era.
 * sinRegistro: se sabe cuál era y no se puede afirmar que hoy mida algo más, pero no quedó registrado qué clases medía.
 */
export type AvisoPrueba = { tipo: "anterior"; clases: number[] } | { tipo: "mas" } | { tipo: "desconocida" } | { tipo: "sinRegistro" };

/**
 * El aviso, si aprobó la prueba y ninguna de las que aprobó mide lo mismo que la de hoy. Aprobar la de hoy lo saca. Si
 * todas las versiones posibles miden lo de hoy y solo cambia el mínimo, no hay duda. Si se sabe cuál era y no se puede
 * afirmar que hoy sume algo, no se dice que se sumó: si no quedó registrado qué clases medía, se avisa eso; si se sabe, no hay aviso. Si esa prueba cuenta o no, lo dice loQueCuenta.
 */
export function avisoDePrueba(r: ReglaEvaluacion | undefined, vf: Intento[], aprobadas: MarcaAprobada[], intentos: IntentoLista[] = []): AvisoPrueba | undefined {
  const p = r?.posiciones, hoy = p?.versiones.at(-1);
  if (r?.verdaderoFalso && !p?.versiones.length) return avisoSinVersiones(r, vf, aprobadas, intentos);
  if (!p || !hoy?.prueba) return undefined;
  const pruebas: Partial<Prueba>[] = [...vf.filter((i) => i?.aprobado), ...aprobadas.flatMap((m) => (m.prueba ? [m.prueba] : []))];
  if (!pruebas.length) return undefined;
  // Las que nombra su aprobación guardada también quedaron registradas.
  const nombradas = new Set(aprobadas.flatMap((m) => (m.prueba && m.clases?.length && !m.sinCubre ? [m.prueba.fecha] : [])));
  let anterior: Version | undefined, duda = false, mas = false, sinSumar = false, registrada = false;
  for (const x of pruebas) {
    const posibles = versionesDePrueba(p, x);
    if (Array.isArray(x.cubre) || nombradas.has(x.fecha!) || posibles.some(clasesDePrueba)) registrada = true;
    if (posibles.length && posibles.every((v) => mideLoDe(v, hoy))) {
      // Si pudo ser una que mide lo mismo que la de hoy, no se dice que era otra.
      if (posibles.some((v) => mideLoDe(hoy, v))) return undefined;
      mas = true;
    }
    else if (new Set(posibles.map(mide)).size !== 1) duda = true;
    else if (!posibles.every((v) => sumo(hoy, v, r!.todas))) sinSumar = true;
    else if (!anterior || enOrden(p, posibles[0].version) > enOrden(p, anterior.version)) anterior = posibles[0];
  }
  if (mas) return { tipo: "mas" };
  if (duda) return { tipo: "desconocida" };
  // Con una sola que sí las tenga registradas no se dice: se leería como si hablara de esa.
  if (sinSumar) return registrada ? undefined : { tipo: "sinRegistro" };
  return !anterior ? undefined : { tipo: "anterior", clases: anterior.prueba!.clases ?? [] };
}

/**
 * Lo mismo sin versiones: si ninguna de las que aprobó cuenta para la de hoy, las clases de la que más cubría, o que no se sabe. Las dice
 * la prueba; si no dice nada, su aprobación, siempre que esté comprobada. Una que dice «tramo entero» no dice cuáles eran.
 */
function avisoSinVersiones(r: ReglaEvaluacion, vf: Intento[], aprobadas: MarcaAprobada[], intentos: IntentoLista[]): AvisoPrueba | undefined {
  const nombra = (x: unknown): x is number[] => Array.isArray(x) && x.length > 0 && x.every(Number.isInteger);
  const guardadas = aprobadas.flatMap((m) => (m.prueba ? [{ ...m.prueba, ...(m.prueba.cubre !== "todo" && !nombra(m.prueba.cubre) && nombra(m.clases) && !m.sinCubre ? { cubre: m.clases } : {}), aprobado: true } as Intento] : []));
  const suyas = [...vf.filter((i) => i?.aprobado), ...guardadas], cuenta = (xs: Intento[]) => loQueCuenta(r, xs, intentos, aprobadas).vf.some((i) => i.aprobado);
  if (!suyas.length || cuenta(vf) || cuenta([...vf, ...guardadas])) return undefined;
  const mayor = suyas.flatMap((i) => (nombra(i.cubre) ? [i.cubre] : [])).sort((a, b) => b.length - a.length)[0];
  return mayor ? { tipo: "anterior", clases: mayor } : { tipo: "desconocida" };
}

/** Lo que mira la regla de hoy: los intentos que cuentan para ella (loQueCuenta), y si había otros que no. */
export function datosDeHoy(regla: ReglaEvaluacion, vf: Intento[], lista: IntentoLista[], aprobadas: MarcaAprobada[], avisoPrueba: AvisoPrueba | undefined): Omit<DatosEvaluacion, "desafios"> {
  const cuentan = loQueCuenta(regla, vf, lista, aprobadas), datos = datosDe(cuentan.vf, intentosDeHoy(regla, cuentan.intentos), aprobadas);
  const deAntes = cuentan.vf.length < vf.length || cuentan.intentos.length < lista.length;
  // Si esa prueba no cuenta para lo que cubre la de hoy, no se le puede decir que no hace falta hacerla.
  // Si cuenta, no hay que avisar que no quedó registrado qué cubría: no hace falta la de hoy.
  const sobra = (avisoPrueba?.tipo === "mas" || avisoPrueba?.tipo === "sinRegistro") && faltaParaAprobar(regla, datos).includes("verdadero-falso") === (avisoPrueba.tipo === "mas");
  return { ...datos, ...(deAntes ? { deAntes: true as const } : {}), ...(avisoPrueba && !sobra ? { avisoPrueba } : {}) };
}

/**
 * El aviso, y qué pasa con la prueba de hoy. Con el tramo aprobado es opcional. Sin él, si falta aprobarla, lo dice; si lo que falta es
 * otra cosa (los casos, o clases que la evaluación no cubre), ninguna de las dos. Que no quedó registrado qué clases medía se dice solo si
 * falta aprobarla: si no, queda vacío.
 */
export function avisoDeHoy(t: T, a: AvisoPrueba, aprobado: boolean, falta: Falta[]): string {
  if (a.tipo === "mas") return textoAvisoPrueba(t, a);
  if (a.tipo === "sinRegistro") return !aprobado && falta.includes("verdadero-falso") ? textoAvisoPrueba(t, a) : "";
  if (aprobado) return `${textoAvisoPrueba(t, a)} ${t("evaluarte.vf.version.actual")}`;
  return textoAvisoPrueba(t, a, falta.includes("verdadero-falso"));
}

/** El aviso en palabras. falta: con que la prueba se conserva, y para aprobar el tramo también hay que aprobar la de hoy. */
export function textoAvisoPrueba(t: T, a: AvisoPrueba, falta = false): string {
  if (a.tipo === "mas") return t("evaluarte.vf.version.mas");
  if (a.tipo === "sinRegistro") return t("evaluarte.vf.version.falta.sinRegistro");
  const de = falta ? "evaluarte.vf.version.falta" : "evaluarte.vf.version";
  return a.tipo === "desconocida" ? t(`${de}.desconocida`) : a.clases.length ? textoTramo(t, `${de}.anterior`, a.clases) : t(`${de}.sinClases`);
}
