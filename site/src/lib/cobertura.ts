// Qué de la evaluación de una materia ya se enseñó: no se evalúa lo que ninguna clase publicada enseña todavía.
// - Sin ninguna clase publicada de las que cubre la evaluación: «sin-clases». La evaluación queda al final de la página de
//   la materia, cerrada, para quien ya sabe del tema y quiere probarse igual; ahí la prueba es la completa.
// - Con todas publicadas: «completa», como siempre.
// - Con algunas: «parcial». La prueba de la materia y la devolución de los casos usan solo los criterios ya enseñados, y
//   la página dice cuáles quedan afuera. Un criterio de la prueba está enseñado si materia.json dice sus clases
//   (criterios[].clases) y todas están publicadas; sin clases, no se sabe, y queda afuera hasta que estén todas.
//   Un criterio de la lista se enseñó si tiene el mismo nombre que uno de la prueba enseñado.
//   Aprobar la materia sigue pidiendo todo (la prueba completa y los casos con todos sus criterios esenciales): practicar
//   lo dado no aprueba lo que todavía no se dio.
// Sin dependencias, así se prueba con node --test (tools/cobertura.test.mjs).

export type ModoCobertura = "completa" | "parcial" | "sin-clases";

export interface Cobertura {
  modo: ModoCobertura;
  /** Las clases que cubre la evaluación (su tramo o todas las del plan), en orden. */
  cubiertas: number[];
  /** De esas, las publicadas. */
  publicadas: number[];
  /** Los prefijos de los criterios de la prueba que quedan afuera (vacío si es completa o sin-clases). */
  vfFuera: string[];
  /** Las posiciones (desde 0) de los criterios de la lista que quedan afuera. */
  listaFuera: number[];
  /** Los nombres de lo que queda afuera, sin repetir, para mostrarlos. */
  nombresFuera: string[];
}

export interface DatosCobertura {
  /** Los números de todas las clases del plan de la materia. */
  plan: number[];
  /** Los números de las clases publicadas (con carpeta). */
  publicadas: number[];
  /** El tramo de la evaluación (evaluacion.clases), si tiene. */
  tramo?: number[];
  /** Los criterios de la prueba, con sus clases (vacío si materia.json no las dice). */
  vf: { prefijo: string; nombre: string; clases: number[] }[];
  /** Los títulos de los criterios de la lista, en el original. */
  lista: string[];
}

/** El título de un criterio sin el número, la marca « · esencial» ni el formato: «2. **Evaluar** · esencial» → «Evaluar». */
export const nombreLimpio = (s: string) =>
  s
    .replace(/[*_`]/g, "")
    .replace(/^\s*\d+[.)]\s*/, "")
    .replace(/\s*·\s*[^·]+$/, "")
    .trim();

/** «2. Evaluar la evidencia · esencial» y «Evaluar la evidencia» son el mismo criterio. */
export const nombreNormal = (s: string) => nombreLimpio(s).toLocaleLowerCase();

export function cobertura(d: DatosCobertura): Cobertura {
  const cubiertas = [...new Set(d.tramo?.length ? d.tramo : d.plan)].sort((a, b) => a - b);
  const publicadas = cubiertas.filter((n) => d.publicadas.includes(n));
  const nada = { vfFuera: [], listaFuera: [], nombresFuera: [] };
  if (publicadas.length === cubiertas.length) return { modo: "completa", cubiertas, publicadas, ...nada };
  if (publicadas.length === 0) return { modo: "sin-clases", cubiertas, publicadas, ...nada };
  const ensenado = (c: { clases: number[] }) => c.clases.length > 0 && c.clases.every((n) => d.publicadas.includes(n));
  const vfFuera = d.vf.filter((c) => !ensenado(c));
  const dados = new Set(d.vf.filter(ensenado).map((c) => nombreNormal(c.nombre)));
  const listaFuera = d.lista.map((titulo, i) => (dados.has(nombreNormal(titulo)) ? -1 : i)).filter((i) => i >= 0);
  const nombres = new Map<string, string>();
  for (const c of vfFuera) nombres.set(nombreNormal(c.nombre), c.nombre);
  for (const i of listaFuera) if (!nombres.has(nombreNormal(d.lista[i]))) nombres.set(nombreNormal(d.lista[i]), nombreLimpio(d.lista[i]));
  return { modo: "parcial", cubiertas, publicadas, vfFuera: vfFuera.map((c) => c.prefijo), listaFuera, nombresFuera: [...nombres.values()] };
}

/**
 * Si algún criterio de la prueba queda afuera por no estar enseñado: entonces la página dice cuáles, y con los demás hay una
 * práctica aparte (ninguna, si quedan afuera todos). Si no queda ninguno afuera, aunque falte publicar otras clases del plan,
 * la prueba es una sola, la completa.
 */
export const conPractica = (c: Cobertura) => c.modo === "parcial" && c.vfFuera.length > 0;

/** Cuántas afirmaciones de cada criterio enseñado sortea una prueba parcial (todas, si el criterio tiene menos). */
export const POR_CRITERIO_PARCIAL = 8;

/**
 * Una prueba parcial: POR_CRITERIO_PARCIAL afirmaciones de cada criterio enseñado (o todas las que tenga), y para que
 * alcance, la misma proporción del total que pide la completa, sin redondear (aprueba puede no ser entero). El mínimo por
 * criterio es el mismo. cuantas: cuántas afirmaciones tiene el banco de cada criterio enseñado.
 */
export function pruebaParcial(completa: { aprueba: number; total: number }, cuantas: number[]): { porCriterio: number; total: number; aprueba: number } {
  const total = cuantas.reduce((n, c) => n + Math.min(POR_CRITERIO_PARCIAL, c), 0);
  return { porCriterio: POR_CRITERIO_PARCIAL, total, aprueba: completa.total ? (completa.aprueba * total) / completa.total : completa.aprueba };
}
