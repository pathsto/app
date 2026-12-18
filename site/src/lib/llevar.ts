// «Llevar mi avance» sin cuentas (docs/llevar-avance.md): qué parte de lo que guarda este navegador es avance, cómo se
// juntan dos avances (el de este navegador y el que llega de otro dispositivo o de un archivo) y el archivo de respaldo.
// Sin DOM ni dependencias: se prueba con node --test (tools/llevar.test.mjs).
//
// El avance es lo que guardan las páginas en localStorage con claves gufa:… (ver clase.ts, capsulas-cliente.ts,
// evaluarte-cliente.ts, verdadero-falso-cliente.ts, repaso-cliente.ts, desafio-cliente.ts), menos las preferencias de
// este dispositivo (la vista, la letra, la voz…), que no viajan.
//
// Juntar no pisa nada, como hacía la cuenta al sumar el avance del navegador: de un paso, una respuesta o una entrega
// que estén en los dos lados queda la de este navegador; de lo que está en uno solo, se suma. De la fecha de un paso, la
// más vieja (cuándo se completó primero). Las listas con id (intentos, respuestas del verdadero o falso) se juntan sin
// repetir. Por eso se puede juntar las veces que haga falta: la segunda vez no cambia nada. Lo que se borra en un
// dispositivo (desmarcar un desafío) no se borra en el otro.

/** Las preferencias de este dispositivo: empiezan con gufa: pero no son avance y no viajan. */
const PREFERENCIAS = [/^gufa:vista$/, /^gufa:contenidos$/, /^gufa:letra$/, /^gufa:sesion$/, /^gufa:voz:/];

/** Si una clave de localStorage es parte del avance. */
export const esDelAvance = (clave: string) => clave.startsWith("gufa:") && !PREFERENCIAS.some((re) => re.test(clave));

/** El avance como lo lleva un bulto o un archivo: clave de localStorage → su texto, tal cual. */
export type Avance = Record<string, string>;

/** El formato del archivo y de lo que va cifrado en el servidor. */
export const FORMATO = "pathsto-avance";
export const VERSION_FORMATO = 1;

export interface ArchivoAvance {
  formato: typeof FORMATO;
  version: number;
  /** ISO 8601: cuándo se armó. */
  armado: string;
  avance: Avance;
}

/** Lo que hay que llevar de un localStorage (o de cualquier lista de pares clave → texto). */
export function avanceDe(pares: Iterable<[string, string | null]>): Avance {
  const a: Avance = {};
  for (const [k, v] of pares) if (v !== null && esDelAvance(k)) a[k] = v;
  return a;
}

const objeto = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const leer = (texto: string): unknown => {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
};

/** La más vieja de dos fechas ISO; si una no se puede leer, la otra. */
function masVieja(a: unknown, b: unknown): unknown {
  const ma = typeof a === "string" ? Date.parse(a) : NaN;
  const mb = typeof b === "string" ? Date.parse(b) : NaN;
  if (!Number.isFinite(ma)) return Number.isFinite(mb) ? b : a;
  if (!Number.isFinite(mb)) return a;
  return mb < ma ? b : a;
}

/** Junta dos objetos clave → valor: de lo que está en los dos, el de este navegador. */
const sumarObjetos = (local: unknown, remoto: unknown) => ({ ...objeto(remoto), ...objeto(local) });

/**
 * El estado de una clase o de una unidad de cápsulas: { completos, fechas, entregas, autoev, repasos? }. Los pasos se
 * suman; de cada fecha, la más vieja; de entregas, respuestas y repasos, lo de este navegador si lo tiene.
 */
function juntarEstado(local: Record<string, unknown>, remoto: Record<string, unknown>): Record<string, unknown> {
  const completos = [...new Set([...(Array.isArray(local.completos) ? local.completos : []), ...(Array.isArray(remoto.completos) ? remoto.completos : [])].filter((x) => typeof x === "string"))];
  const fl = objeto(local.fechas), fr = objeto(remoto.fechas);
  const fechas: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(fr), ...Object.keys(fl)])) fechas[k] = k in fl && k in fr ? masVieja(fl[k], fr[k]) : (fl[k] ?? fr[k]);
  const salida: Record<string, unknown> = { ...remoto, ...local, completos, fechas, entregas: sumarObjetos(local.entregas, remoto.entregas), autoev: sumarObjetos(local.autoev, remoto.autoev) };
  if ("repasos" in local || "repasos" in remoto) salida.repasos = sumarObjetos(local.repasos, remoto.repasos);
  return salida;
}

/** Junta dos listas por una clave de cada elemento, sin repetir: de los repetidos, el de este navegador. */
function juntarLista(local: unknown, remoto: unknown, clave: (x: Record<string, unknown>) => string | null): unknown[] {
  const vistos = new Map<string, unknown>();
  const sinClave: unknown[] = [];
  for (const x of [...(Array.isArray(local) ? local : []), ...(Array.isArray(remoto) ? remoto : [])]) {
    const k = clave(objeto(x));
    if (k === null) sinClave.push(x);
    else if (!vistos.has(k)) vistos.set(k, x);
  }
  const fecha = (x: unknown) => String(objeto(x).fecha ?? "");
  return [...vistos.values(), ...sinClave].sort((a, b) => fecha(a).localeCompare(fecha(b)));
}

/** Cómo se junta cada clase de dato, según su clave de localStorage. */
function juntarValor(clave: string, local: string, remoto: string): string {
  if (local === remoto) return local;
  // Un borrador (texto que todavía no se guardó) es solo texto: queda el de este navegador.
  if (clave.startsWith("gufa:borrador:")) return local;
  const l = leer(local), r = leer(remoto);
  if (l === undefined) return r === undefined ? local : remoto;
  if (r === undefined) return local;
  const lo = objeto(l), ro = objeto(r);
  let junto: unknown = l;
  if (/\/evaluacion$/.test(clave)) {
    // Los intentos del verdadero o falso: sin id; uno es el mismo que otro si tiene la misma fecha.
    junto = { ...ro, ...lo, intentos: juntarLista(lo.intentos, ro.intentos, (x) => (typeof x.fecha === "string" ? x.fecha : null)) };
  } else if (/\/evaluacion:(intentos|respuestas)$/.test(clave)) {
    const campo = clave.endsWith(":intentos") ? "intentos" : "respuestas";
    junto = { ...ro, ...lo, [campo]: juntarLista(lo[campo], ro[campo], (x) => (typeof x.id === "string" ? x.id : null)) };
  } else if (/\/desafios$/.test(clave)) {
    const pasadas = juntarLista(lo.pasadas, ro.pasadas, (x) => (Number.isInteger(x.desafio) ? String(x.desafio) : null));
    junto = { ...ro, ...lo, pasadas: pasadas.sort((a, b) => Number(objeto(a).desafio) - Number(objeto(b).desafio)) };
  } else if ("completos" in lo || "completos" in ro || "autoev" in lo || "autoev" in ro) {
    junto = juntarEstado(lo, ro);
  } else {
    return local;
  }
  return JSON.stringify(junto);
}

/**
 * Junta el avance de este navegador con otro. Devuelve el avance junto y las claves de este navegador que cambiaron
 * (las nuevas y las que sumaron algo): esas son las que hay que escribir en localStorage.
 */
export function juntar(local: Avance, remoto: Avance): { avance: Avance; cambiadas: string[] } {
  const avance: Avance = { ...local };
  const cambiadas: string[] = [];
  for (const [k, v] of Object.entries(remoto)) {
    if (!esDelAvance(k) || typeof v !== "string") continue;
    const nuevo = k in local ? juntarValor(k, local[k], v) : v;
    if (nuevo !== local[k]) {
      avance[k] = nuevo;
      cambiadas.push(k);
    }
  }
  return { avance, cambiadas };
}

/** Una firma corta del avance, para saber si cambió desde la última vez que se subió (no es criptográfica). */
export function firma(a: Avance): string {
  let h = 0x811c9dc5;
  const texto = JSON.stringify(Object.keys(a).sort().map((k) => [k, a[k]]));
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193);
  return `${texto.length.toString(36)}-${(h >>> 0).toString(36)}`;
}

export const archivoDe = (avance: Avance, ahora = new Date()): ArchivoAvance => ({ formato: FORMATO, version: VERSION_FORMATO, armado: ahora.toISOString(), avance });

/**
 * Lee un archivo de avance: el de «Bajar mi avance» o el que bajaba la cuenta vieja (/api/exportar, hasta el corte).
 * null si no es ninguno de los dos.
 */
export function leerArchivo(texto: string): Avance | null {
  const o = objeto(leer(texto));
  if (o.formato === FORMATO) {
    const a = objeto(o.avance);
    return avanceDe(Object.entries(a).filter((e): e is [string, string] => typeof e[1] === "string"));
  }
  if (Array.isArray(o.pasos) && o.alumno && typeof o.exportado === "string") return desdeCuentaVieja(o);
  return null;
}

/**
 * El avance que bajaba la cuenta (GET /api/exportar de la API vieja) como lo guarda este navegador. La cuenta guardaba
 * con «carrera» el ámbito (la carrera o la base), igual que las claves gufa:<ámbito>:… de este navegador.
 */
export function desdeCuentaVieja(o: Record<string, unknown>): Avance {
  const lista = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]).map(objeto) : []);
  const txt = (x: unknown) => (typeof x === "string" ? x : null);
  const estados = new Map<string, { completos: string[]; fechas: Record<string, string>; entregas: Record<string, string>; autoev: Record<string, { respuesta: string; correcta: boolean | null }> }>();
  const estado = (carrera: string, clase: string) => {
    const k = `gufa:${carrera}:${clase}`;
    if (!estados.has(k)) estados.set(k, { completos: [], fechas: {}, entregas: {}, autoev: {} });
    return estados.get(k)!;
  };
  const vf = new Map<string, Record<string, unknown>[]>();
  for (const p of lista("pasos")) {
    const [carrera, clase, paso] = [txt(p.carrera), txt(p.clase), txt(p.paso)];
    if (!carrera || !clase || !paso) continue;
    const e = estado(carrera, clase);
    if (!e.completos.includes(paso)) e.completos.push(paso);
    if (txt(p.completado)) e.fechas[paso] = new Date(p.completado as string).toISOString();
  }
  // Entregas: la cuenta guardaba cada versión; queda la última de cada paso.
  for (const p of lista("entregas").sort((a, b) => String(a.creada).localeCompare(String(b.creada)))) {
    const [carrera, clase, paso, contenido] = [txt(p.carrera), txt(p.clase), txt(p.paso), txt(p.contenido)];
    if (carrera && clase && paso && contenido !== null) estado(carrera, clase).entregas[paso] = contenido;
  }
  for (const a of lista("autoevaluaciones")) {
    const [carrera, clase, pregunta, respuesta] = [txt(a.carrera), txt(a.clase), txt(a.pregunta), txt(a.respuesta)];
    if (!carrera || !clase || !pregunta || respuesta === null) continue;
    if (clase.endsWith("/evaluacion")) {
      // El verdadero o falso de una materia: la cuenta guardaba el intento (JSON) como respuesta.
      if (pregunta === "verdadero-falso" || pregunta === "verdadero-falso-aprobado") {
        const todo = objeto(leer(respuesta));
        // Lo que guarda este navegador de cada intento (Intento en evaluarte-cliente.ts); la cuenta guardaba además el detalle.
        const intento = Object.fromEntries(Object.entries(todo).filter(([c]) => ["fecha", "puntaje", "total", "aprueba", "aprobado", "parcial"].includes(c)));
        if (typeof intento.fecha === "string") {
          const k = `gufa:${carrera}:${clase}`;
          vf.set(k, [...(vf.get(k) ?? []), intento]);
        }
      }
      continue;
    }
    estado(carrera, clase).autoev[pregunta] = { respuesta, correcta: typeof a.correcta === "boolean" ? a.correcta : null };
  }
  const avance: Avance = {};
  for (const [k, e] of estados) avance[k] = JSON.stringify(e);
  for (const [k, intentos] of vf) avance[k] = JSON.stringify({ intentos: juntarLista(intentos, [], (x) => (typeof x.fecha === "string" ? x.fecha : null)) });
  const porMateria = (k: string, sufijo: string, campo: string, sin: string[]) => {
    const grupos = new Map<string, Record<string, unknown>[]>();
    for (const x of lista(k)) {
      if (!txt(x.carrera) || !txt(x.materia)) continue;
      const clave = `gufa:${x.carrera}:${x.materia}${sufijo}`;
      const limpio = Object.fromEntries(Object.entries(x).filter(([c]) => !sin.includes(c)));
      grupos.set(clave, [...(grupos.get(clave) ?? []), limpio]);
    }
    for (const [clave, xs] of grupos) avance[clave] = JSON.stringify({ [campo]: xs });
  };
  porMateria("intentos", "/evaluacion:intentos", "intentos", ["carrera", "materia", "version", "creado"]);
  porMateria("respuestasVf", "/evaluacion:respuestas", "respuestas", ["carrera", "materia", "version", "creado"]);
  porMateria("desafios", "/desafios", "pasadas", ["carrera", "materia", "version", "creado"]);
  return avance;
}
