// Qué midió un intento de la evaluación, guardado en el intento (docs/evaluacion.md, «Qué midió cada intento»): si el camino tenía los
// niveles prendidos, qué clases se evaluaron y qué revisión de cada criterio. La clase sola no alcanza: un criterio puede preguntar por
// otra cosa de la misma clase.
// Es solo un dato: no cambia qué cuenta para aprobar ni se muestra. De un intento que no lo dice no se sabe nada, y no se deduce de la
// fecha, de la versión ni de lo que cubría.
// En la prueba va en un campo. En la lista va en el id, porque una versión vieja del sitio descarta los campos que no conoce de esos
// intentos, y el id lo conserva.
// Sin el sitio, así se prueba con node --test (tools/medida.test.mjs).
import { criterioDe, reglas } from "../../../tools/verdadero-falso.mjs";
import { clasesQueCuentan, preguntasSegun } from "../../../tools/niveles.mjs";

export interface Medida {
  /** Si el camino de la página tenía los niveles prendidos. */
  niveles: boolean;
  /** Las clases que se evaluaron. Falta si de algún criterio no se sabe cuáles. */
  clases?: number[];
  /** La revisión de cada criterio: por su prefijo en la prueba, por su número en la lista (desde 1). */
  criterios: Record<string, number>;
}

/** Lo que mide la prueba, por criterio: así un intento parcial dice solo lo suyo. */
export interface MedidaDePrueba {
  niveles: boolean;
  criterios: Record<string, { clases?: number[]; revision: number }>;
}

type Clase = { numero: number; nivel?: string };
type Pregunta = { id: string; clase?: number; nivel?: string };
type Prueba = { criterios?: { prefijo: string; clases?: number[]; revision?: number }[] };

const orden = (xs: Iterable<number>) => [...new Set(xs)].sort((a, b) => a - b);

/** Lo que mide hoy la prueba de un tramo. preguntas: las del banco, con su clase y su nivel. Las clases son las de las preguntas que pueden tocar o, si alguna no dice la suya, las que nombra el criterio. */
export function medidaDePrueba(config: Prueba, preguntas: Pregunta[], clases: Clase[], niveles: boolean): MedidaDePrueba {
  // preguntasSegun no deja la clase con los niveles apagados: se busca en el banco.
  const entran = new Set((preguntasSegun(preguntas, niveles, clases) as Pregunta[]).map((q) => q.id)), suyas = preguntas.filter((q) => entran.has(q.id));
  const criterios = (reglas(config, suyas).criterios as { prefijo: string; clases: number[] }[]).map(({ prefijo, clases: declaradas }) => {
    const deEste = suyas.filter((q) => criterioDe(q.id) === prefijo), todas = deEste.length > 0 && deEste.every((q) => q.clase !== undefined);
    const mide = orden(todas ? deEste.map((q) => q.clase!) : declaradas);
    return [prefijo, { ...(mide.length ? { clases: mide } : {}), revision: config.criterios?.find((c) => c.prefijo === prefijo)?.revision ?? 1 }] as const;
  });
  return { niveles, criterios: Object.fromEntries(criterios) };
}

/** Lo que midió un intento de la prueba que preguntó por esos criterios. */
export function medidaDeIntento(p: MedidaDePrueba, prefijos: string[]): Medida {
  const suyos = prefijos.filter((x) => Object.hasOwn(p.criterios, x)).map((x) => [x, p.criterios[x]] as const);
  const clases = suyos.length === prefijos.length && suyos.every(([, c]) => c.clases) ? orden(suyos.flatMap(([, c]) => c.clases!)) : [];
  return { niveles: p.niveles, ...(clases.length ? { clases } : {}), criterios: Object.fromEntries(suyos.map(([x, c]) => [x, c.revision])) };
}

/** Lo que mide hoy la lista: las clases que cubre la evaluación, sin las de profundizar si el camino tiene los niveles prendidos. criterios: cuántos tiene la lista. */
export function medidaDeLista(ev: { clases?: number[]; lista_revisiones?: Record<string, number> }, criterios: number, clases: Clase[], niveles: boolean): Medida {
  const cubre = ev.clases ?? clases.map((c) => c.numero), cuentan = clasesQueCuentan(niveles ? clases : clases.map(({ numero }) => ({ numero })));
  return { niveles, clases: orden(cubre.filter((n) => cuentan.has(n))), criterios: Object.fromEntries(Array.from({ length: criterios }, (_, i) => [String(i + 1), ev.lista_revisiones?.[i + 1] ?? 1])) };
}

// --- En el id de un intento de la lista: ~m, si fue con niveles (s o n), las clases y, después de la r, la revisión de cada criterio en
// orden. «~ms5.14-15r1.1.2» es con niveles, las clases 5, 14 y 15, y la segunda revisión del criterio 3. Va antes de la huella del caso y de la versión.
const EN_EL_ID = /~m([sn])(\d+(?:-\d+)?(?:\.\d+(?:-\d+)?)*)?r(\d+(?:\.\d+)*)(?=~c[0-9a-f]{8}(?:~v\d+)?$|~v\d+$|$)/;

const enRangos = (xs: number[]) => xs.reduce<[number, number][]>((r, n) => (r.length && r.at(-1)![1] === n - 1 ? [...r.slice(0, -1), [r.at(-1)![0], n]] : [...r, [n, n]]), []).map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(".");
const deRangos = (x: string) => x.split(".").flatMap((r) => { const [a, b = a] = r.split("-").map(Number); return b >= a && b - a < 1000 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : []; });

/** Lo que va en el id de un intento de la lista. */
export const textoDeMedida = (m: Medida) => `${m.niveles ? "s" : "n"}${enRangos(m.clases ?? [])}r${Object.keys(m.criterios).sort((a, b) => Number(a) - Number(b)).map((k) => m.criterios[k]).join(".")}`;
/** Sin una medida que valga, el id no la lleva: ese intento queda sin dato. */
export const idConMedida = (id: string, texto: string | undefined) => (texto ? `${id}~m${texto}` : id);

const esMedida = (x: unknown): x is Medida => {
  const o = x as Medida, numero = (n: unknown) => Number.isInteger(n) && (n as number) > 0;
  return !!o && typeof o === "object" && typeof o.niveles === "boolean" && !!o.criterios && typeof o.criterios === "object" && !Array.isArray(o.criterios) && Object.values(o.criterios).every(numero) && (o.clases === undefined || (Array.isArray(o.clases) && o.clases.length > 0 && o.clases.every(numero)));
};

/** Lo que dice un campo midio, sin lo que no tenga forma. */
export const leerMedida = (x: unknown): Medida | undefined => (esMedida(x) ? { niveles: x.niveles, ...(x.clases ? { clases: orden(x.clases) } : {}), criterios: { ...x.criterios } } : undefined);

/** Qué midió un intento, de la prueba o de la lista. undefined es «sin dato»: ni con niveles ni sin ellos. */
export function queMidio(i: { id?: unknown; midio?: unknown }): Medida | undefined {
  const [, niveles, clases, criterios] = typeof i.id === "string" ? (EN_EL_ID.exec(i.id) ?? []) : [];
  if (!niveles) return leerMedida(i.midio);
  return leerMedida({ niveles: niveles === "s", ...(clases ? { clases: deRangos(clases) } : {}), criterios: Object.fromEntries(criterios.split(".").map((r, n) => [String(n + 1), Number(r)])) });
}
