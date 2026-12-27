// Las clases para profundizar (docs/formato.md) se pueden ocultar, camino por camino. Es una comodidad de este navegador, no
// avance: la clave va sin «:» (como gufa-lugar-…), así no viaja con «Llevar mi avance». Ocultarlas no borra ni escribe nada de
// lo hecho y no cambia qué está aprobado (esas clases nunca cuentan para aprobar, avance.ts): solo qué se lista, qué se cuenta
// y por dónde se sigue.
// Las páginas se arman con todo. Lo que cambia va dos veces, en .con-profundizar y en .sin-profundizar, y el CSS (gufa.css)
// muestra una según data-profundizar="no" en <html> (o en el renglón de un camino, en la portada), puesto antes de pintar.

/** El comienzo de la clave; «Salir de este dispositivo» las borra. */
export const PREFIJO_PROFUNDIZAR = "gufa-profundizar-";
/** Avisa en la página que cambió. */
export const CAMBIO = "gufa:profundizar";

/** Si el camino de esa carpeta tiene los niveles prendidos en caminos.json (tools/niveles.mjs). Solo al armar el sitio. */
export const prendidos = (dir: string): boolean => (JSON.parse(process.env.GUFA_CON_NIVELES ?? "[]") as string[]).includes(dir);

export const esProfunda = (c: { nivel?: string }) => c.nivel === "profundizar";
export const visibles = <C extends { nivel?: string }>(clases: C[]): C[] => clases.filter((c) => !esProfunda(c));

/** Si en este navegador están ocultas las de un camino. Por defecto se ven. */
export function ocultas(camino: string): boolean {
  try {
    return localStorage.getItem(PREFIJO_PROFUNDIZAR + camino) === "no";
  } catch {
    return false;
  }
}

/**
 * Las horas de un tramo sin sus clases para profundizar: a las que declara se les resta lo que llevan esas clases. De una sin
 * escribir no se sabe: cuenta como una parte igual del total. Sin horas declaradas o sin clases a la vista, no hay.
 */
export function horasSinProfundizar(horas: number | undefined, clases: { nivel?: string; minutos?: number }[]): number | undefined {
  if (!horas || !visibles(clases).length) return undefined;
  const parte = (horas * 60) / clases.length;
  const menos = clases.filter(esProfunda).reduce((n, c) => n + (c.minutos ?? parte), 0);
  return Math.max(1, Math.round(horas - menos / 60));
}
