// Métricas sin mirar personas (docs/metricas.md): qué acepta POST /api/metricas y qué muestra GET /api/metricas, la
// página pública de totales. Sin nada de Node: lo usa la app, que corre también en Workers.

import { hmac } from "./cripto.ts";

export const MAX_EVENTOS = 50;

// La dirección de una página del sitio, siempre con barra al final y sin ?consulta: /<carrera>/materias/<materia>/03/.
const RE_VISTA = /^\/(?:[a-z0-9-]{1,64}\/){0,8}$/;
// <ámbito>/<materia>/<NN>#<número de paso, de 01>-<id del paso>: <carrera>/<materia>/03#04-autoevaluacion. El número
// ordena los pasos para ver dónde se abandona; el id dice cuál es aunque la clase cambie de orden.
const RE_PASO = /^[a-z0-9-]{1,64}\/[a-z0-9-]{1,64}\/[0-9]{2}#[0-9]{2}-[a-z0-9-]{1,64}$/;
// Una pregunta de autoevaluación (<ámbito>/<materia>/<NN>#<pregunta>) o una afirmación del verdadero o falso
// (<ámbito>/<materia>/vf#<afirmación>).
const RE_PREGUNTA = /^[a-z0-9-]{1,64}\/[a-z0-9-]{1,64}\/(?:[0-9]{2}|vf)#[a-z0-9-]{1,64}$/;
// En la velocidad, la clave dice si la pantalla es táctil (casi siempre un teléfono o una tableta) o no.
const DISPOSITIVOS = ["tactil", "puntero"];

/** Lo que se acepta de cada tipo: la forma de la clave y los valores posibles. */
export const TIPOS: Record<string, { clave: (s: string) => boolean; valores: string[] }> = {
  vista: { clave: (s) => RE_VISTA.test(s), valores: [""] },
  paso: { clave: (s) => RE_PASO.test(s), valores: [""] },
  pregunta: { clave: (s) => RE_PREGUNTA.test(s), valores: ["bien", "mal", "no-se", "a-medias"] },
  lcp: { clave: (s) => DISPOSITIVOS.includes(s), valores: ["hasta-2.5s", "hasta-4s", "mas"] },
  inp: { clave: (s) => DISPOSITIVOS.includes(s), valores: ["hasta-200ms", "hasta-500ms", "mas"] },
};

export type Evento = { tipo: string; clave: string; valor: string };

/**
 * Los eventos de un pedido: { eventos: [[tipo, clave, valor?], …] }, como mucho MAX_EVENTOS. Los que no tienen una forma
 * conocida se descartan; los repetidos cuentan una vez (un pedido es una página vista: nada pasa dos veces en ella, y así
 * un pedido armado a mano no suma más de uno a cada fila). null si el pedido entero no sirve.
 */
export function leerEventos(cuerpo: unknown): Evento[] | null {
  const lista = (cuerpo as { eventos?: unknown } | null)?.eventos;
  if (!Array.isArray(lista) || lista.length > MAX_EVENTOS) return null;
  const vistos = new Map<string, Evento>();
  for (const e of lista) {
    if (!Array.isArray(e) || e.length < 2 || e.length > 3) continue;
    const [tipo, clave, valor = ""] = e;
    if (typeof tipo !== "string" || typeof clave !== "string" || typeof valor !== "string") continue;
    const regla = Object.hasOwn(TIPOS, tipo) ? TIPOS[tipo] : null;
    if (!regla || clave.length > 200 || !regla.clave(clave) || !regla.valores.includes(valor)) continue;
    vistos.set(JSON.stringify([tipo, clave, valor]), { tipo, clave, valor });
  }
  return [...vistos.values()];
}

/**
 * Cómo se publica un total. Un umbral sobre el número exacto no alcanza: quien sabe que una clave tiene 3 puede mandar 7
 * eventos a mano, verla aparecer con 10 y despejar el 3. Por eso cada total de una semana se publica así:
 *   1. se le suma un número entre 0 y 9 que sale de una clave secreta, la semana y la fila (siempre el mismo para esa
 *      fila de esa semana: volver a pedirla no da nada nuevo, y quien no tiene la clave no lo puede saber);
 *   2. se redondea hacia abajo a decenas;
 *   3. si queda menos de MINIMO, se publica MENOS.
 * Así lo publicado es siempre una decena, en promedio igual al total real, y mandar eventos a mano solo deja ver un rango
 * de diez que se corre con un número desconocido: un evento real de más o de menos cambia lo publicado una de cada diez
 * veces. docs/metricas.md lo explica, y la página /metricas/ también.
 */
export const MINIMO = 20;
export const MENOS = "<20";

/** El total como se publica (pasos 1 y 2); el paso 3 lo hace resumen(). */
export async function publicable(secreto: string, semana: string, f: Fila): Promise<number> {
  const azar = parseInt((await hmac(secreto, `metricas:${semana}:${f.tipo}:${f.clave}:${f.valor}`)).slice(0, 8), 16) % 10;
  return Math.floor((f.n + azar) / 10) * 10;
}

/** Las filas de una semana con sus totales ya publicables, listas para resumen(). */
export async function publicables(secreto: string, semana: string, filas: Fila[]): Promise<Fila[]> {
  return Promise.all(filas.map(async (f) => ({ ...f, n: await publicable(secreto, semana, f) })));
}

export type Numero = number | typeof MENOS;
export type Fila = { tipo: string; clave: string; valor: string; n: number };

const mostrar = (n: number): Numero => (n >= MINIMO ? n : MENOS);
/** Para ordenar sin delatar nada: los «menos de 20» van al final y entre ellos por clave, no por su número. */
const mayorPrimero = <T extends { clave: string; n: number }>(a: T, b: T) =>
  (b.n >= MINIMO ? b.n : 0) - (a.n >= MINIMO ? a.n : 0) || a.clave.localeCompare(b.clave);

export const MAX_FILAS = 100;

export interface Resumen {
  vistas: { clave: string; n: Numero }[];
  /** Por clase, sus pasos en orden («04-autoevaluacion») y cuántas veces se completó cada uno por primera vez. */
  pasos: { clase: string; pasos: { paso: string; n: Numero }[] }[];
  /**
   * Por pregunta, cuántas respuestas de cada valor ("bien", "mal", "no-se", "a-medias"; el que no está no pasó nunca).
   * fallas: mal + «No sé» sobre el total, solo si ninguno de sus números es chico.
   */
  preguntas: { clave: string; respuestas: Record<string, Numero>; fallas: number | null }[];
  /** lcp e inp, por tipo de pantalla, cuántas cargas cayeron en cada franja. */
  velocidad: Record<"lcp" | "inp", Record<string, Record<string, Numero>>>;
}

/**
 * Los totales de una semana, ya pasados por publicables(), listos para mostrar a cualquiera: todo número menor a MINIMO
 * sale como MENOS, y la parte de fallas de una pregunta solo va si todos sus números llegan a MINIMO.
 */
export function resumen(filas: Fila[]): Resumen {
  const de = (tipo: string) => filas.filter((f) => f.tipo === tipo);

  const vistas = de("vista").sort(mayorPrimero).slice(0, MAX_FILAS).map((f) => ({ clave: f.clave, n: mostrar(f.n) }));

  const clases = new Map<string, { paso: string; n: Numero }[]>();
  for (const f of de("paso").sort((a, b) => a.clave.localeCompare(b.clave))) {
    const [clase, paso] = f.clave.split("#");
    clases.set(clase, [...(clases.get(clase) ?? []), { paso, n: mostrar(f.n) }]);
  }
  const pasos = [...clases].map(([clase, pasos]) => ({ clase, pasos }));

  const porPregunta = new Map<string, Record<string, number>>();
  for (const f of de("pregunta")) porPregunta.set(f.clave, { ...porPregunta.get(f.clave), [f.valor]: f.n });
  const preguntas = [...porPregunta].map(([clave, r]) => {
    const ns = Object.values(r);
    const total = ns.reduce((s, n) => s + n, 0);
    const fallas = ns.every((n) => n >= MINIMO) ? ((r.mal ?? 0) + (r["no-se"] ?? 0)) / total : null;
    const respuestas = Object.fromEntries(Object.entries(r).map(([v, n]) => [v, mostrar(n)]));
    return { clave, respuestas, fallas };
  });
  preguntas.sort((a, b) => (b.fallas ?? -1) - (a.fallas ?? -1) || a.clave.localeCompare(b.clave));

  const velocidad: Resumen["velocidad"] = { lcp: {}, inp: {} };
  for (const tipo of ["lcp", "inp"] as const)
    for (const f of de(tipo)) (velocidad[tipo][f.clave] ??= {})[f.valor] = mostrar(f.n);

  return { vistas, pasos, preguntas: preguntas.slice(0, MAX_FILAS), velocidad };
}
