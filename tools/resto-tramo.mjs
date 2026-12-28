// Lo que pide un tramo además de su evaluación, según el plan que lee Mi avance. Lo usa el recorrido (tools/probar-navegador.mjs) para saber
// qué terminar y qué esperar, y lo prueba tools/estado-tramo.test.mjs contra avance.ts.
import { avanceDeCarrera } from "../site/src/lib/avance.ts";

/**
 * Los títulos de las correlativas de un tramo cuando no se aprobó nada, en el orden del plan. Con la regla de avance.ts: en lugar de una que no
 * frena, porque es toda para profundizar o el camino la declara optativa o recomendada, van las que pide ella.
 */
export function correlativasDe(plan, id) {
  const titulos = new Map(plan.map((m) => [m.id, m.titulo]));
  return avanceDeCarrera(plan, () => 0).get(id).faltan.map((x) => titulos.get(x));
}

/**
 * Si la evaluación cubre solo algunas clases, las demás que cuentan para aprobar, sin las de profundizar: las publicadas (resto) y cuántas no se
 * publicaron todavía (sinPublicar). Con la evaluación aprobada y el resto terminado, el tramo está aprobado si no queda ninguna sin publicar.
 */
export function restoDelTramo(plan) {
  const tramo = plan.evaluacion?.clases ?? [], profundizar = plan.profundizar ?? [];
  if (!tramo.length) return { tramo, resto: [], sinPublicar: 0 };
  const resto = plan.clases.filter((c) => !tramo.includes(c.numero) && !profundizar.includes(c.numero));
  return { tramo, resto, sinPublicar: plan.clasesEnPrograma - new Set([...tramo, ...profundizar]).size - resto.length };
}
