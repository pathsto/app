// Lo que dice Mi avance de un tramo cuya evaluación cubre solo algunas clases, con esa evaluación aprobada. Son tres cosas distintas y se
// dicen por separado: el estado del tramo, la evaluación que aprobó y las clases que terminó. Decide avance.ts; acá solo se dice.
// Sin dependencias del navegador, así se prueba con node --test (tools/estado-tramo.test.mjs).
import { textoTramo } from "./aprobacion.ts";
import type { AvanceMateria } from "./avance.ts";
import type { T } from "./traductor.ts";

/** Hasta cuántas correlativas sin aprobar se nombran; con más, se dice solo cuántas son. */
const NOMBRADAS = 4;

/** Lo que se agrega si corresponde: desde cuándo está aprobada la evaluación y los desafíos, ya como oración, y los títulos de las correlativas que todavía no aprobó. */
export interface Agregados {
  antes?: string;
  correlativas?: string[];
  desafios?: string;
}

/**
 * Aprobado: «Aprobado para vos · Aprobaste la evaluación de las clases 1 a 8.», y si además hubo que terminar otras clases, que las terminó.
 * En curso, en este orden: lo que logró, lo que falta para el tramo entero, la cuenta de lo que recorrió y las
 * correlativas sin aprobar, que para aprobar este tramo no hacen falta.
 * null si no es ninguno de los dos casos, o si sigue aprobado por lo que pedía antes, que se dice aparte (programa-anterior.ts).
 */
export function textoEstadoTramo(t: T, a: AvanceMateria, { antes = "", correlativas = [], desafios = "" }: Agregados = {}): string | null {
  if (!a.tramo?.aprobado || a.programaAnterior) return null;
  const logro = [textoTramo(t, "avance.tramo.evaluacion", a.tramo.clases), antes];
  const decir = (...frases: string[]) => `${t(`avance.estado.${a.estado}`)} · ${frases.map((f) => f.trim()).filter(Boolean).join(" ")}`;
  if (a.estado === "aprobada") return decir(...logro, a.tramo.sinResto ? "" : t("avance.tramo.resto"), desafios);
  if (a.estado !== "en-curso" || !a.restan) return null;
  const { clases: n, publicadas, cuentaEvaluada } = a.restan;
  const falta = publicadas
    ? [t("avance.tramo.falta", { n }), publicadas < n ? t("avance.tramo.yaPublicadas", { n: publicadas }) : ""]
    : [t("avance.tramo.faltaSinPublicar", { n }), t("avance.tramo.nadaPendiente")];
  // Que no hace falta terminarlas se dice mientras le quede alguna de la cuenta sin terminar.
  const cuenta = a.todoOculto
    ? t("profundizar.oculto")
    : !a.clasesPublicadas
      ? t("avance.sinClases")
      : t(cuentaEvaluada && a.clasesHechas < a.clasesPublicadas ? "avance.tramo.cuentaEvaluada" : "avance.tramo.cuenta", {
          n: a.clasesPublicadas,
          clases: t("avance.tramo.clases", { n: a.clasesPublicadas, hechas: a.clasesHechas }),
          pasos: t("avance.largo.pasos", { n: a.pasosPublicados, hechas: a.pasosHechos }),
        });
  const cuantas = correlativas.length;
  // Con punto y coma, porque hay títulos con «y».
  const seApoya = !cuantas ? "" : t(cuantas > NOMBRADAS ? "avance.tramo.correlativasSinNombrar" : "avance.tramo.correlativas", { n: cuantas, lista: correlativas.join("; ") });
  return decir(...logro, ...falta, cuenta, seApoya, desafios);
}
