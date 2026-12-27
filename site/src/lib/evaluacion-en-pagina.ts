/**
 * Los datos que Evaluarte y la prueba del tramo traen en la página, en un <script type="application/json"> (json-en-script.ts): como
 * atributos, cada comilla ocupaba seis letras. La regla para aprobar va una sola vez. También es parte de cada camino que aprueba el
 * tramo (terminadosDe en contenido.ts): el que pide la misma lleva «true» en su lugar, y al leer se le pone.
 * Solo tipos de otros módulos, así se prueba con node --test (tools/evaluacion-en-pagina.test.mjs).
 */
import type { ReglaEvaluacion } from "./aprobacion.ts";
import type { TramoConEvaluacion } from "./combinada.ts";

export type TramoDelCamino = TramoConEvaluacion & { camino: string };
/** Lo que trae la página: regla y tramos, siempre; lo demás, según cuál sea. */
export type EnPagina<T extends object = object> = T & { regla?: ReglaEvaluacion; tramos: TramoDelCamino[] };

/** Lo mismo, con la regla de los tramos que piden la de la página en una marca. */
export function sinRepetirRegla<T extends object>(datos: EnPagina<T>) {
  const regla = JSON.stringify(datos.regla);
  return { ...datos, tramos: datos.tramos.map((m) => (m.evaluacion && JSON.stringify(m.evaluacion) === regla ? { ...m, evaluacion: true } : m)) };
}

/** Lo que dejó sinRepetirRegla en el JSON de la página, como era. */
export function leerDeLaPagina<T extends object>(json: string): EnPagina<T> {
  const datos = JSON.parse(json);
  return { ...datos, tramos: datos.tramos.map((m: { evaluacion?: unknown }) => (m.evaluacion === true ? { ...m, evaluacion: datos.regla } : m)) };
}

/** El JSON de la página, adentro del elemento de la evaluación. */
export const datosDeLaPagina = <T extends object>(raiz: HTMLElement) => leerDeLaPagina<T>(raiz.querySelector("script[data-evaluacion-datos]")!.textContent!);
