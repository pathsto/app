// Las claves y franjas de las métricas (docs/metricas.md), las mismas que acepta la API (api/src/metricas.ts).
// Sin nada del navegador, para probarlas con node --test (tools/metricas.test.mjs).

/** La dirección de la página, con barra al final; null si no tiene la forma de una página del sitio (un 404 cualquiera). */
export function claveDeVista(ruta: string): string | null {
  const r = ruta.endsWith("/") ? ruta : `${ruta}/`;
  return /^\/(?:[a-z0-9-]{1,64}\/){0,8}$/.test(r) ? r : null;
}

/** Un paso de una clase: <ámbito>/<materia>/<NN>#<número de paso, de 01>-<id>. i empieza en 0. */
export const claveDePaso = (ambito: string, clase: string, i: number, paso: string) => `${ambito}/${clase}#${String(i + 1).padStart(2, "0")}-${paso}`;

/** Una pregunta de autoevaluación (clase = <materia>/<NN>) o una afirmación del verdadero o falso (clase = <materia>/vf). */
export const claveDePregunta = (ambito: string, clase: string, pregunta: string) => `${ambito}/${clase}#${pregunta}`;

/** La respuesta a una autoevaluación: bien, mal o a medias (las abiertas, cuando la persona se puso «a medias»). */
export const valorDeRespuesta = (correcta: boolean | null) => (correcta === true ? "bien" : correcta === false ? "mal" : "a-medias");

/** Los cortes que usa web.dev para «bueno» y «a mejorar». */
export const franjaLcp = (ms: number) => (ms <= 2500 ? "hasta-2.5s" : ms <= 4000 ? "hasta-4s" : "mas");
export const franjaInp = (ms: number) => (ms <= 200 ? "hasta-200ms" : ms <= 500 ? "hasta-500ms" : "mas");
