// Lo que usan las dos partes de la API (los avances en app.ts y el foro en foro.ts).
import type { Context } from "hono";

/** El id del blob: 16 bytes en base64url, sin relleno. */
export const RE_ID = /^[A-Za-z0-9_-]{22}$/;
/** El token de escritura: 32 bytes en base64url, sin relleno. */
export const RE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** La fecha límite: un blob usado por última vez en ese momento, o antes, cumplió `dias` días sin uso y venció. */
export const limiteDeUso = (ahora: Date, dias: number) => new Date(ahora.getTime() - dias * 86_400_000).toISOString();

/** Una respuesta JSON que no se guarda en ninguna caché. */
export const json = (c: Context, cuerpo: unknown, estado: number) => {
  c.header("cache-control", "no-store");
  return c.json(cuerpo, estado as 200);
};
