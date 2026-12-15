// El requisito del verdadero o falso dicho en palabras, el mismo en la página de la materia y en la del verdadero o
// falso: sale de las reglas de tools/verdadero-falso.mjs (el total y el mínimo en cada criterio de materia.json).
import type { T } from "./traductor.ts";

export interface RequisitoVf {
  aprueba: number;
  total: number;
  minimoPorCriterio: number;
}

/** «sumar al menos 16 de 20 puntos y al menos 1 en cada criterio», para seguir a «Para aprobar hay que …». */
export const textoRequisito = (t: T, r: RequisitoVf) => t("vf.requisito", { aprueba: r.aprueba, n: r.total, min: r.minimoPorCriterio });
