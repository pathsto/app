// Lo que lee Mi avance para dibujar: el catálogo de clases, los planes, las decisiones antes de leer y lo de cada
// evaluación. Crece con el contenido, así que no va en la página: el build lo reparte en trozos (archivos JSON de
// /medios/avance/, ver internal/modelo/avance.go) y el navegador los trae todos y los junta. Ningún trozo pasa TOPE_TROZO_KB:
// con más clases hay más trozos, no trozos más grandes.
// Se traen todos siempre, haya empezado lo que haya empezado: pedir solo los de sus tramos le diría al servidor qué estudia.
// Sin dependencias, así se prueba con node --test (tools/datos-avance.test.mjs).
import type { Catalogo, CatalogoEvaluaciones } from "./avance-cliente";
import type { MateriaDelPlan } from "./avance";
import type { MateriaParaRepaso } from "./contenido";
import type { DecisionDelCatalogo } from "./decision";

export interface DatosAvance {
  catalogo: Catalogo;
  evaluaciones: CatalogoEvaluaciones;
  /**
   * "<ámbito> <clase>" → su título, su tramo y su enlace. De una para profundizar, también cada camino que la tiene y
   * su enlace ahí: en alguno puede estar oculta.
   */
  clases: Record<string, { titulo: string; materia: string; href: string; caminos?: [string, string][] }>;
  decisiones: DecisionDelCatalogo[];
  repasos: MateriaParaRepaso[];
  /** Por id de camino. */
  planes: Record<string, MateriaDelPlan[]>;
}

/** Un pedazo de los datos: de cada lista, los elementos que entraron, en orden. Los registros van como pares. */
export type Trozo = {
  [K in keyof DatosAvance]?: DatosAvance[K] extends (infer X)[] ? X[] : DatosAvance[K] extends Record<string, infer X> ? [string, X extends (infer Y)[] ? Y : X][] : never;
};

/** Lo más que pesa un trozo, en KB sin comprimir: lo mismo que el marco de una página (TOPE_MARCO_KB, tools/peso.mjs). */
export const TOPE_TROZO_KB = 32;

const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Reparte los datos en trozos de hasta topeKb. El mismo contenido da siempre los mismos trozos. */
export function partirDatos(datos: DatosAvance, topeKb = TOPE_TROZO_KB): Trozo[] {
  const tope = topeKb * 1024;
  const elementos: [keyof DatosAvance, unknown][] = [
    ...datos.catalogo.map((x) => ["catalogo", x] as [keyof DatosAvance, unknown]),
    ...datos.evaluaciones.map((x) => ["evaluaciones", x] as [keyof DatosAvance, unknown]),
    ...Object.entries(datos.clases).map((x) => ["clases", x] as [keyof DatosAvance, unknown]),
    ...Object.entries(datos.planes).flatMap(([camino, plan]) => (plan.length ? plan.map((m) => [camino, m]) : [[camino]]).map((x) => ["planes", x] as [keyof DatosAvance, unknown])),
    ...datos.repasos.map((x) => ["repasos", x] as [keyof DatosAvance, unknown]),
    ...datos.decisiones.map((x) => ["decisiones", x] as [keyof DatosAvance, unknown]),
  ];
  const trozos: Record<string, unknown[]>[] = [];
  let actual: Record<string, unknown[]> = {};
  let peso = 2; // las llaves
  for (const [clave, x] of elementos) {
    const propio = bytes(JSON.stringify(x)) + 1; // con su coma
    const lista = clave in actual ? 0 : clave.length + 6; // "clave":[],
    if (peso + propio + lista > tope && Object.keys(actual).length) {
      trozos.push(actual);
      actual = {};
      peso = 2;
    }
    peso += propio + (clave in actual ? 0 : clave.length + 6);
    if (peso > tope) throw new Error(`Mi avance: un solo elemento de «${clave}» pesa más que el tope de ${topeKb} KB por archivo`);
    (actual[clave] ??= []).push(x);
  }
  if (Object.keys(actual).length) trozos.push(actual);
  return trozos as Trozo[];
}

/** Los datos enteros otra vez, desde todos los trozos en su orden. */
export function juntarDatos(trozos: Trozo[]): DatosAvance {
  const planes = new Map<string, MateriaDelPlan[]>();
  // Un camino sin tramos viaja solo con su id.
  for (const [camino, m] of trozos.flatMap((x) => x.planes ?? [])) planes.set(camino, [...(planes.get(camino) ?? []), ...(m ? [m] : [])]);
  return {
    catalogo: trozos.flatMap((x) => x.catalogo ?? []),
    evaluaciones: trozos.flatMap((x) => x.evaluaciones ?? []),
    clases: Object.fromEntries(trozos.flatMap((x) => x.clases ?? [])),
    decisiones: trozos.flatMap((x) => x.decisiones ?? []),
    repasos: trozos.flatMap((x) => x.repasos ?? []),
    planes: Object.fromEntries(planes),
  };
}
