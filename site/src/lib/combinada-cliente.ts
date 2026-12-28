// En el navegador: guarda el aprobado combinado de un tramo (combinada.ts) con lo que hay en este navegador.
import { estadoLocal } from "./avance-cliente";
import { tramoSuyo } from "./clase-suya";
import { guardarCombinada, type TramoConEvaluacion } from "./combinada";
import { evaluacionLocal, guardarRevertidas } from "./evaluarte-cliente";

/** En cada camino que pide ese tramo. antes: el camino con el que se guardaban las clases antes de que el tramo pasara a la base. */
export function guardarCombinadas(tramos: (TramoConEvaluacion & { camino: string })[], antes?: string) {
  for (const m of tramos) {
    if (!m.ambito) continue;
    const suyo = tramoSuyo(m, antes), leer = (ambito: string, clase: string) => estadoLocal(ambito, clase, antes);
    guardarCombinada(m.camino, suyo, leer, { ...evaluacionLocal(m.ambito, m.id, undefined, m.evaluacion), desafios: [] });
    guardarRevertidas(m.camino, suyo, leer);
  }
}
