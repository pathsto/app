// La llave de «Llevar mi avance» (docs/llevar-avance.md): una clave al azar de 128 bits que vive solo en el navegador y
// en el link (https://pathsto.org/mi-avance/#<clave>: lo que va después del # no viaja al servidor). De ella salen, con HKDF:
// - el id del bulto en el servidor (16 bytes),
// - el token de escritura (32 bytes; el servidor guarda solo su sha256),
// - la clave AES-GCM con que se cifra el avance,
// - el nombre corto que se muestra arriba («puma-cobalto-42», nombres.ts).
// Así el link es todo lo que hace falta para ver, cambiar o borrar el avance, y no hay nada más que guardar.
// Web Crypto, CompressionStream y nada más: anda igual en el navegador y en Node (tools/llave.test.mjs).
import { nombreDeBytes } from "./nombres.ts";

/** La clave: 16 bytes en base64url, sin relleno (22 caracteres). */
export const RE_CLAVE = /^[A-Za-z0-9_-]{22}$/;

const utf8 = (s: string) => new TextEncoder().encode(s);

export function aBase64url(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function deBase64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

/** Una llave nueva, al azar. */
export const nuevaClave = () => aBase64url(crypto.getRandomValues(new Uint8Array(16)));

const SAL = utf8("pathsto-avance");

async function hkdf(clave: string, info: string, bytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const base = await crypto.subtle.importKey("raw", deBase64url(clave), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: SAL, info: utf8(info) }, base, bytes * 8));
}

export interface Llave {
  clave: string;
  /** El id del bulto en el servidor. */
  id: string;
  /** El token de escritura: va en Authorization. */
  token: string;
  /** El nombre corto, para reconocer la llave sin mostrarla. */
  nombre: string;
}

/** Lo que sale de una clave. Falla si la clave no tiene la forma. */
export async function derivar(clave: string): Promise<Llave> {
  if (!RE_CLAVE.test(clave)) throw new Error("la llave no tiene la forma esperada");
  const id = await hkdf(clave, "id", 16);
  return { clave, id: aBase64url(id), token: aBase64url(await hkdf(clave, "escribir", 32)), nombre: nombreDeBytes(id) };
}

async function claveAes(clave: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", await hkdf(clave, "cifrar", 32), "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Primer byte del bulto: el formato. Segundo: 1 si va comprimido con gzip. Después, los 12 bytes del IV y el cifrado. */
const FORMATO_BULTO = 1;

async function pasarPor(datos: Uint8Array<ArrayBuffer>, t: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const salida = new Blob([datos]).stream().pipeThrough(t);
  return new Uint8Array(await new Response(salida).arrayBuffer());
}

/** Cifra un texto (el avance en JSON) para el bulto de esta llave. Comprime antes, si el navegador puede. */
export async function cifrar(llave: Pick<Llave, "clave" | "id">, texto: string): Promise<Uint8Array<ArrayBuffer>> {
  const comprimir = typeof CompressionStream === "function";
  const claro = comprimir ? await pasarPor(utf8(texto), new CompressionStream("gzip")) : utf8(texto);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8(`pathsto-avance:${llave.id}`) }, await claveAes(llave.clave), claro));
  const bulto = new Uint8Array(2 + iv.length + cifrado.length);
  bulto.set([FORMATO_BULTO, comprimir ? 1 : 0]);
  bulto.set(iv, 2);
  bulto.set(cifrado, 2 + iv.length);
  return bulto;
}

/** Descifra un bulto de esta llave. Falla si la llave no es la suya o si el bulto se tocó. */
export async function descifrar(llave: Pick<Llave, "clave" | "id">, bulto: Uint8Array<ArrayBuffer>): Promise<string> {
  if (bulto.length < 2 + 12 + 16 || bulto[0] !== FORMATO_BULTO) throw new Error("el avance guardado no tiene el formato esperado");
  const iv = bulto.slice(2, 14);
  const claro = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: utf8(`pathsto-avance:${llave.id}`) }, await claveAes(llave.clave), bulto.slice(14)));
  return new TextDecoder().decode(bulto[1] === 1 ? await pasarPor(claro, new DecompressionStream("gzip")) : claro);
}

/** El link de la llave: la página para recuperar el avance, con la clave después del #. */
export const linkDe = (origen: string, prefijo: string, clave: string) => `${origen}${prefijo}/mi-avance/#${clave}`;

/**
 * La clave de lo que pegó quien estudia: el link entero (de cualquier idioma) o la clave sola. null si no hay una.
 * Tolera espacios y saltos de línea que agregan algunos programas al copiar.
 */
export function claveDeTexto(texto: string): string | null {
  const limpio = texto.replace(/\s+/g, "");
  const enLink = /#([A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/.exec(limpio);
  if (enLink) return enLink[1];
  return RE_CLAVE.test(limpio) ? limpio : null;
}
