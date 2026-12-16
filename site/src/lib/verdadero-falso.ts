// El requisito del verdadero o falso dicho en palabras, el mismo en la página de la materia y en la del verdadero o
// falso: sale de las reglas de tools/verdadero-falso.mjs (el total y el mínimo en cada criterio de materia.json).
import type { T } from "./traductor.ts";

export interface RequisitoVf {
  aprueba: number;
  total: number;
  minimoPorCriterio: number;
}

/** «sumar al menos 16 de 20 puntos y al menos 1 en cada criterio», para seguir a «Para aprobar hay que …». */
// En una prueba parcial, aprueba puede no ser entero (la misma proporción que la completa): va con hasta dos decimales, sin redondear para arriba.
export const textoRequisito = (t: T, r: RequisitoVf) =>
  t("vf.requisito", { aprueba: Number.isInteger(r.aprueba) ? r.aprueba : new Intl.NumberFormat(t.idioma, { maximumFractionDigits: 2 }).format(r.aprueba), n: r.total, min: r.minimoPorCriterio });
