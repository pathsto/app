// La llave de «Llevar mi avance» en este navegador (docs/llevar-avance.md): crearla, recuperar con ella el avance de otro
// dispositivo, sincronizar solo mientras se estudia, bajar y subir el archivo, salir y borrar lo guardado en el servidor.
// La llave queda en localStorage como gufa-llave (sin «:», así no viaja con el avance ni la borra «Salir» por error).
import { cifrar, derivar, descifrar, nuevaClave, type Llave } from "./llave";
import { archivoDe, avanceDe, esDelAvance, firma, juntar, juntarArchivo, leerArchivo, type Avance } from "./llevar";
import { esAparte, esCopia, esDeOrden } from "./borrador";
import { PREFIJO_LUGAR, PREFIJO_RECORRIDO } from "./lugar";
import { PREFIJO_PROFUNDIZAR } from "./niveles";
import { CLAVE_FORO_MIOS, CLAVE_LLAVE, PREFIJO_BORRADOR } from "./local";

export interface Guardada {
  clave: string;
  nombre: string;
  /** La versión del blob en el servidor sobre la que está este navegador. */
  version: number;
  /** La firma del avance la última vez que este navegador y el servidor quedaron iguales. */
  firma: string | null;
  /** Cuándo se sincronizó por última vez (ms). */
  cuando: number;
  /** La copia del servidor ya no está (venció o se borró): el link de esta llave no abre nada. */
  sinCopia?: true;
}

/** Qué falló, para mostrarlo en el idioma de la página. */
export type CodigoError = "no-existe" | "red" | "limite" | "turnstile" | "grande" | "llave" | "version" | "servidor";
export class ErrorLlave extends Error {
  constructor(public codigo: CodigoError, mensaje = codigo) {
    super(mensaje);
  }
}

/** Avisa a las otras partes de la página (el enlace de arriba, Mi avance) que la llave o el avance cambiaron. */
const avisar = (evento: "gufa:llave" | "gufa:avance", detalle?: unknown) => dispatchEvent(new CustomEvent(evento, { detail: detalle }));

export function llaveGuardada(): Guardada | null {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_LLAVE) ?? "null");
    return g && typeof g.clave === "string" && typeof g.nombre === "string" ? g : null;
  } catch {
    return null;
  }
}

function guardarLlave(g: Guardada | null) {
  try {
    if (g) localStorage.setItem(CLAVE_LLAVE, JSON.stringify(g));
    else {
      localStorage.removeItem(CLAVE_LLAVE);
      // Lo que haya quedado de cuando el foro recordaba acá los mensajes propios (local.ts).
      localStorage.removeItem(CLAVE_FORO_MIOS);
    }
  } catch {
    // Sin localStorage no hay llave que recordar.
  }
  avisar("gufa:llave", g);
}

/** El avance de este navegador. */
export function avanceLocal(): Avance {
  try {
    return avanceDe(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]));
  } catch {
    return {};
  }
}

/**
 * Junta un avance con el de este navegador y escribe lo que cambió. Devuelve el avance junto, si algo cambió y cuántas cosas se
 * sumaron. Primero se escribe lo que queda aparte y al final se borra: si algo no entra, no se perdió. La copia de la lista va última y, si no entra acá, viaja igual. como: la regla, que con un archivo restaurado a propósito es otra.
 */
export function juntarConLocal(remoto: Avance, como = juntar): { avance: Avance; cambio: boolean; sumadas: number } {
  const { avance, cambiadas } = como(avanceLocal(), remoto), turno = (k: string) => (esAparte(k) ? 0 : esCopia(k) ? 2 : 1);
  const escritas = cambiadas.filter((k) => k in avance).sort((a, b) => turno(a) - turno(b));
  for (const k of escritas) {
    try {
      localStorage.setItem(k, avance[k]);
    } catch {
      if (esCopia(k)) continue;
      throw new ErrorLlave("grande", "no entra en este navegador");
    }
  }
  for (const k of cambiadas) if (!(k in avance)) localStorage.removeItem(k);
  const sumadas = escritas.filter((k) => !esDeOrden(k)).length;
  if (cambiadas.length) avisar("gufa:avance", sumadas);
  return { avance, cambio: cambiadas.length > 0, sumadas };
}

// --- La API (api/src/app.ts)

async function pedir(llave: Llave, metodo: string, cuerpo?: Uint8Array<ArrayBuffer>, extra: Record<string, string> = {}): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(`/api/avance/${llave.id}`, {
      method: metodo,
      headers: { authorization: `Bearer ${llave.token}`, ...(cuerpo ? { "content-type": "application/octet-stream" } : {}), ...extra },
      body: cuerpo,
      cache: "no-store",
      // Un avance chico sigue subiendo aunque la pestaña se cierre (el navegador acepta hasta 64 KB así).
      keepalive: !!cuerpo && cuerpo.byteLength < 60_000,
    });
  } catch {
    throw new ErrorLlave("red");
  }
  if (r.ok) return r;
  const datos = (await r.json().catch(() => ({}))) as { codigo?: string; error?: string };
  if (r.status === 404 && datos.codigo === "no-existe") throw new ErrorLlave("no-existe", datos.error);
  if (r.status === 409 && datos.codigo === "version") throw new ErrorLlave("version", datos.error);
  if (r.status === 429) throw new ErrorLlave("limite", datos.error);
  if (r.status === 413) throw new ErrorLlave("grande", datos.error);
  if (datos.codigo === "turnstile") throw new ErrorLlave("turnstile", datos.error);
  throw new ErrorLlave("servidor", datos.error ?? `error ${r.status}`);
}

/** Lo que dice la API antes de crear: el tope y la clave de Turnstile (null si no hace falta). */
export async function configApi(): Promise<{ maxBytes: number; turnstile: string | null }> {
  try {
    const r = await fetch("/api/avance", { cache: "no-store" });
    if (!r.ok) throw new ErrorLlave("servidor");
    return r.json();
  } catch (e) {
    throw e instanceof ErrorLlave ? e : new ErrorLlave("red");
  }
}

const empaquetar = (llave: Llave, avance: Avance) => cifrar(llave, JSON.stringify(archivoDe(avance)));

async function bajar(llave: Llave): Promise<{ avance: Avance; version: number }> {
  const r = await pedir(llave, "GET");
  const bulto = new Uint8Array(await r.arrayBuffer());
  let avance: Avance | null;
  try {
    avance = leerArchivo(await descifrar(llave, bulto));
  } catch {
    throw new ErrorLlave("llave");
  }
  if (!avance) throw new ErrorLlave("llave");
  return { avance, version: Number(r.headers.get("x-version")) || 1 };
}

/** Crea una llave para el avance de este navegador y sube la primera copia cifrada. Si había una sin copia, la reemplaza. */
export async function crearLlave(turnstile?: string): Promise<Guardada> {
  const llave = await derivar(nuevaClave());
  const avance = avanceLocal();
  await pedir(llave, "POST", await empaquetar(llave, avance), turnstile ? { "x-turnstile": turnstile } : {});
  const g: Guardada = { clave: llave.clave, nombre: llave.nombre, version: 1, firma: firma(avance), cuando: Date.now() };
  guardarLlave(g);
  return g;
}

/**
 * Recupera con una llave el avance guardado: lo baja, lo descifra y lo junta con el de este navegador, que queda con la
 * llave y sigue sincronizando. Si este navegador tenía algo que el servidor no, lo sube. Devuelve cuántas cosas sumó.
 */
export async function recuperar(clave: string): Promise<{ nombre: string; sumadas: number }> {
  const llave = await derivar(clave);
  const { avance, version } = await bajar(llave);
  const junto = juntarConLocal(avance);
  const g: Guardada = { clave, nombre: llave.nombre, version, firma: firma(avance), cuando: Date.now() };
  guardarLlave(g);
  if (firma(junto.avance) !== g.firma) await sincronizar().catch(() => {});
  return { nombre: llave.nombre, sumadas: junto.sumadas };
}

/** Sincroniza. Si la copia del servidor ya no está, lo anota en la llave; el avance de este navegador queda como estaba. */
export async function sincronizar(): Promise<"al-dia" | "subido"> {
  const g = llaveGuardada();
  if (!g) return "al-dia";
  try {
    return await traerYSubir(g);
  } catch (e) {
    const ahora = llaveGuardada();
    if (e instanceof ErrorLlave && e.codigo === "no-existe" && ahora?.clave === g.clave && !ahora.sinCopia) guardarLlave({ ...ahora, sinCopia: true });
    throw e;
  }
}

/**
 * Trae lo del servidor, lo junta con lo de este navegador y, si quedó distinto de lo que había allá, sube el avance junto.
 * Si otro dispositivo escribió en el medio (409), vuelve a empezar una vez.
 */
async function traerYSubir(g: Guardada): Promise<"al-dia" | "subido"> {
  const llave = await derivar(g.clave);
  for (let intento = 0; ; intento++) {
    const remoto = await bajar(llave);
    const { avance } = juntarConLocal(remoto.avance);
    const nueva = firma(avance);
    if (nueva === firma(remoto.avance)) {
      guardarLlave({ ...g, version: remoto.version, firma: nueva, cuando: Date.now(), sinCopia: undefined });
      return "al-dia";
    }
    try {
      const r = await pedir(llave, "PUT", await empaquetar(llave, avance), { "x-version": String(remoto.version) });
      const { version } = (await r.json()) as { version: number };
      guardarLlave({ ...g, version, firma: nueva, cuando: Date.now(), sinCopia: undefined });
      return "subido";
    } catch (e) {
      if (!(e instanceof ErrorLlave && e.codigo === "version") || intento >= 1) throw e;
    }
  }
}

/** Cada cuánto se fija si hay algo nuevo en el servidor, aunque acá no haya cambiado nada. */
const TRAER_CADA = 5 * 60_000;
/** Lo mínimo entre dos subidas, mientras se estudia. */
const SUBIR_CADA = 60_000;

/**
 * Sincroniza solo si hace falta: si cambió el avance de acá (no más de una vez por minuto; al irse de la página, enseguida)
 * o si pasaron 5 minutos, por si otro dispositivo subió algo.
 */
export async function sincronizarSiHaceFalta(alIrse = false): Promise<void> {
  const g = llaveGuardada();
  if (!g) return;
  const pasaron = Date.now() - (g.cuando ?? 0);
  const cambio = firma(avanceLocal()) !== g.firma;
  if ((cambio && (alIrse || pasaron >= SUBIR_CADA)) || (!alIrse && pasaron >= TRAER_CADA)) await sincronizar();
}

/** Borra el avance del servidor. Este navegador se queda con su avance, sin llave. */
export async function borrarDelServidor(): Promise<void> {
  const g = llaveGuardada();
  if (!g) return;
  try {
    await pedir(await derivar(g.clave), "DELETE");
  } catch (e) {
    if (!(e instanceof ErrorLlave && e.codigo === "no-existe")) throw e;
  }
  guardarLlave(null);
}

/** No se pudo sincronizar antes de salir y este navegador tiene avance que el servidor quizá no tiene. */
export class SinSincronizar extends Error {
  constructor(public causa: unknown, public pudoVencer = false) {
    super("sin-sincronizar");
  }
}

/**
 * Sale de este dispositivo: primero sincroniza, así lo último que se hizo acá queda guardado con la llave; después borra
 * la llave y el avance de este navegador (las preferencias quedan). Si no se pudo sincronizar y acá hay algo que no se
 * subió, o la copia del servidor ya no está o pudo vencer (un año sin sincronizar), no borra nada y tira SinSincronizar: la página pregunta
 * y, si sigue, llama con igual = true.
 */
export async function salir(igual = false): Promise<void> {
  const g = llaveGuardada();
  if (g && !igual) {
    try {
      await sincronizar();
    } catch (e) {
      const local = avanceLocal();
      const pudoVencer = Date.now() - g.cuando >= 365 * 86_400_000;
      const sinCopia = pudoVencer || (e instanceof ErrorLlave && e.codigo === "no-existe");
      if ((sinCopia && Object.keys(local).length > 0) || firma(local) !== g.firma) throw new SinSincronizar(e, pudoVencer);
    }
  }
  try {
    const deEstaPersona = [PREFIJO_LUGAR, PREFIJO_RECORRIDO, PREFIJO_PROFUNDIZAR];
    for (const k of Object.keys(localStorage)) if (esDelAvance(k) || deEstaPersona.some((p) => k.startsWith(p))) localStorage.removeItem(k);
  } catch {
    // Sin localStorage no hay nada que borrar.
  }
  try {
    // Los borradores del foro de esta pestaña (en otra, el foro los borra cuando ve que la llave se fue).
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(PREFIJO_BORRADOR)) sessionStorage.removeItem(k);
  } catch {
    // Sin sessionStorage no hay borradores.
  }
  guardarLlave(null);
  avisar("gufa:avance", 0);
}

/** Baja el avance de este navegador como archivo (sin cifrar: es tuyo y queda en tu dispositivo). */
export function bajarArchivo(): void {
  const blob = new Blob([JSON.stringify(archivoDe(avanceLocal()), null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pathsto-avance-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Suma un archivo de avance (el de «Bajar mi avance» o el de la cuenta vieja). Devuelve cuántas cosas sumó; null si no es un avance. */
export async function subirArchivo(archivo: File): Promise<number | null> {
  const avance = leerArchivo(await archivo.text());
  if (!avance) return null;
  const { cambio, sumadas } = juntarConLocal(avance, juntarArchivo);
  if (cambio && llaveGuardada()) await sincronizar().catch(() => {});
  return sumadas;
}
