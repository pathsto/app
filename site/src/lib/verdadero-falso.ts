// Lo que el verdadero o falso dice del puntaje, igual en la página de la materia y en la de la prueba: el requisito, los puntos con
// su signo y la cuenta de cada criterio. Las reglas salen de tools/verdadero-falso.mjs (el total y el mínimo en cada criterio de
// materia.json); acá solo se explican, sin cambiar qué nota da ni quién aprueba.
import { NO_SE, criterioDe } from "../../../tools/verdadero-falso.mjs";
import type { T } from "./traductor.ts";

export interface RequisitoVf {
  aprueba: number;
  total: number;
  minimoPorCriterio: number;
}

/** Un puntaje con su signo menos (−, U+2212). En una prueba parcial, lo que hay que sumar puede no ser entero: va con hasta dos decimales, sin redondear para arriba. */
export const numeroVf = (t: T, n: number) => (n < 0 ? "\u2212" : "") + (Number.isInteger(n) ? String(Math.abs(n)) : new Intl.NumberFormat(t.idioma, { maximumFractionDigits: 2 }).format(Math.abs(n)));

/** «−7 puntos», «1 punto». */
export const enPuntos = (t: T, n: number) => t("vf.cuantosPuntos", { n, numero: numeroVf(t, n) });

/** Las variables de un puntaje: cada idioma usa las que le sirven («26 puntos de 32», «26 out of 32 points»). */
export const varsPuntaje = (t: T, puntaje: number, total: number) => ({ puntaje: numeroVf(t, puntaje), puntos: enPuntos(t, puntaje), total, puntosTotal: enPuntos(t, total) });

/** «sumar al menos 16 puntos de 20 y al menos 1 punto en cada criterio», para seguir a «Para aprobar hay que …». */
export const textoRequisito = (t: T, r: RequisitoVf) =>
  t("vf.requisito", { aprueba: numeroVf(t, r.aprueba), puntosAprueba: enPuntos(t, r.aprueba), n: r.total, puntosN: enPuntos(t, r.total), puntosMin: enPuntos(t, r.minimoPorCriterio) });

/** Cuántos aciertos hacen falta para llegar al total si no usa «No sé»: cada error, además de no sumar, resta. No cuenta el mínimo por criterio. */
export const aciertosParaElTotal = (r: { aprueba: number; total: number }) => Math.ceil((r.total + r.aprueba) / 2);

/**
 * La regla para aprobar: el requisito, que va destacado, y lo que lo explica (cuántos aciertos son y el mínimo de cada criterio). En
 * una prueba parcial (vf.reglas.alcanza), con los números de esa prueba.
 */
export function partesRegla(t: T, clave: "vf.reglas.aprueba" | "vf.reglas.alcanza", r: RequisitoVf): [requisito: string, explicacion: string] {
  const requisito = textoRequisito(t, r);
  const regla = t(clave, { requisito, n: r.total, aprueba: numeroVf(t, r.aprueba), aciertos: aciertosParaElTotal(r) });
  const corte = regla.indexOf(requisito) + requisito.length + 1; // con su punto
  return [regla.slice(0, corte), regla.slice(corte)];
}

/** La regla para aprobar, entera. */
export const textoRegla = (...de: Parameters<typeof partesRegla>) => partesRegla(...de).join("");

export interface FilaVf {
  prefijo: string;
  puntos: number;
  bien: number;
  mal: number;
  noSe: number;
}

/**
 * Cómo le fue en cada criterio, de menos a más puntos; los empates quedan en el orden de los criterios. Uno sin afirmaciones en
 * el intento (el que una prueba parcial deja afuera) no tiene fila: no se evaluó, que no es sacar 0.
 */
export function filasPorCriterio(prefijos: string[], preguntas: { id: string; correcta: number }[], respuestas: Record<string, number>): FilaVf[] {
  return prefijos
    .flatMap((prefijo) => {
      const suyas = preguntas.filter((q) => criterioDe(q.id) === prefijo);
      if (!suyas.length) return [];
      const noSe = suyas.filter((q) => (respuestas[q.id] ?? NO_SE) === NO_SE).length;
      const bien = suyas.filter((q) => respuestas[q.id] === q.correcta).length;
      const mal = suyas.length - noSe - bien;
      return [{ prefijo, puntos: bien - mal, bien, mal, noSe }];
    })
    .sort((a, b) => a.puntos - b.puntos);
}

/**
 * El título del resultado, en grande, y lo que sigue, en letra normal: qué faltó, si no llegó. alcanza: llegó al total y al mínimo de
 * cada criterio. Una parcial no aprueba la prueba: dice si alcanza en lo que ya se enseñó y que para aprobar vale la completa.
 */
export function tituloResultado(t: T, r: RequisitoVf & { puntaje: number; alcanza: boolean; alcanzaTotal: boolean; parcial: boolean }): { titulo: string; sigue: string } {
  const vars = varsPuntaje(t, r.puntaje, r.total);
  const min = r.minimoPorCriterio;
  const falta = r.alcanza
    ? []
    : [r.alcanzaTotal ? t("vf.faltaMinimo", { n: min, puntosMin: enPuntos(t, min) }) : t(r.parcial ? "vf.parcial.hacenFalta" : "vf.paraAprobar", { aprueba: numeroVf(t, r.aprueba), min: numeroVf(t, min) })];
  if (r.parcial) return { titulo: t(r.alcanza ? "vf.parcial.alcanza" : "vf.parcial.todaviaNo", vars), sigue: [...falta, t("vf.parcial.vale")].join(" ") };
  return { titulo: t(r.alcanza ? "vf.aprobado" : "vf.todaviaNo", vars), sigue: falta.join("") };
}
