// «Lo logré», la marca de un desafío que se valida con un asistente. La decide quien estudia: no cuenta para aprobar, para
// «en curso», para la actividad ni para «Desafíos para practicar».
// Cada marca y cada desmarcado va en su propia clave, con la fecha en el nombre: gufa:<ámbito>:<tramo>/logrado:<número>:<fecha>.
// Así una versión vieja del sitio, que no la conoce, al juntar dos avances (llevar.ts) conserva todas y no pisa ninguna. Vale
// la más nueva. Viaja con la llave y con el respaldo, y se borra al salir. Sin DOM: se prueba en tools/desafios.test.mjs.

export interface Logrado {
  logrado: boolean;
  fecha: string;
}

const prefijo = (ambito: string, tramo: string, numero: number) => `gufa:${ambito}:${tramo}/logrado:${numero}:`;

/** Lo que vale de un desafío: lo más nuevo de lo guardado. undefined si no hay nada. En un empate, la marca. */
export function ultimoLogrado(guardado: Iterable<[string, string | null]>, ambito: string, tramo: string, numero: number): Logrado | undefined {
  const inicio = prefijo(ambito, tramo, numero);
  let ultimo: Logrado | undefined;
  for (const [clave, valor] of guardado) {
    if (!clave.startsWith(inicio) || (valor !== "si" && valor !== "no")) continue;
    const fecha = clave.slice(inicio.length), ms = Date.parse(fecha), logrado = valor === "si";
    if (!Number.isFinite(ms)) continue;
    const de = ultimo ? Date.parse(ultimo.fecha) : -Infinity;
    if (ms > de || (ms === de && logrado)) ultimo = { logrado, fecha };
  }
  return ultimo;
}

/** La clave y el valor de una marca nueva. Siempre queda después de la anterior, aunque la haya puesto un reloj adelantado. */
export function nuevoLogrado(anterior: Logrado | undefined, ambito: string, tramo: string, numero: number, logrado: boolean, ahora = new Date()): [string, string] {
  const fecha = new Date(Math.max(ahora.getTime(), anterior ? Date.parse(anterior.fecha) + 1 : 0)).toISOString();
  return [prefijo(ambito, tramo, numero) + fecha, logrado ? "si" : "no"];
}
