// Lo que la app necesita del mundo. El Worker de pathsto.org (worker.ts) arma estas piezas con D1 y los bindings de
// Rate Limiting; los tests, con la D1 local de wrangler y limitadores de mentira.

/** Una consulta con sus parámetros (?1, ?2…). */
export interface Consulta {
  sql: string;
  params?: unknown[];
}

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Varias consultas en una sola ida a la base, todas o ninguna (en D1, db.batch). */
  batch(consultas: Consulta[]): Promise<Record<string, unknown>[][]>;
}

/**
 * Un límite de pedidos por clave (la IP), sin guardar la IP en ningún lado: en Workers, el binding de Rate Limiting, que
 * cuenta en memoria en cada lugar de Cloudflare. true si el pedido puede seguir.
 */
export interface Limitador {
  limit(opciones: { key: string }): Promise<{ success: boolean }>;
}

export interface Config {
  /** URL pública del sitio, sin barra final. Los pedidos que cambian algo tienen que venir de su origen. */
  siteUrl: string;
  /** Tope del blob cifrado, en bytes. */
  maxBytes: number;
  /** Días sin leerse ni escribirse con los que un blob vence: deja de servir y después se borra. */
  diasSinUso: number;
  /** Cloudflare Turnstile al crear un blob: solo si están la clave del sitio y la secreta. */
  turnstile: { clave: string; secreto: string } | null;
  /** Con cuántos reportes que cuentan (de llaves de un día o más, personas distintas) un mensaje del foro se pliega solo. */
  foroReportes: number;
  /** Cuántos mensajes puede escribir una llave en el foro en 24 horas. */
  foroPorDia: number;
  /** El token del dueño para borrar y volver a abrir lo plegado (FORO_ADMIN_TOKEN, un secreto). null si no está o es corto. */
  foroAdmin: string | null;
}

/** Tope por defecto del blob: 1 MiB. Un avance comprimido y cifrado ocupa mucho menos (unos KB). */
export const MAX_BYTES = 1024 * 1024;

/** Un número de las variables, o el valor por defecto si falta o no es un número > 0. */
function numero(valor: string | undefined, porDefecto: number): number {
  const n = valor === undefined || valor.trim() === "" ? NaN : Number(valor);
  return Number.isFinite(n) && n > 0 ? n : porDefecto;
}

export function leerConfig(env: Record<string, unknown>): Config {
  const texto = (k: string) => (typeof env[k] === "string" ? (env[k] as string).trim() : "");
  const clave = texto("TURNSTILE_SITE_KEY");
  const secreto = texto("TURNSTILE_SECRET");
  return {
    siteUrl: (texto("SITE_URL") || "http://localhost:8787").replace(/\/+$/, ""),
    maxBytes: Math.min(numero(texto("AVANCE_MAX_BYTES"), MAX_BYTES), 1_900_000), // una fila de D1 entra en 2 MB
    diasSinUso: numero(texto("AVANCE_DIAS_SIN_USO"), 365),
    turnstile: clave && secreto ? { clave, secreto } : null,
    foroReportes: Math.floor(numero(texto("FORO_REPORTES"), 3)),
    foroPorDia: Math.floor(numero(texto("FORO_POR_DIA"), 30)),
    // Un token corto se adivina: menos de 32 caracteres es como no tenerlo.
    foroAdmin: texto("FORO_ADMIN_TOKEN").length >= 32 ? texto("FORO_ADMIN_TOKEN") : null,
  };
}
