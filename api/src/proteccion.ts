// Lo que frena el abuso del formulario de entrada: el formulario firmado (tiempo mínimo), el límite de pedidos por IP
// y por mail, la IP del pedido y Cloudflare Turnstile. Web Crypto y fetch: anda igual en Node y en Workers.
import type { Context } from "hono";
import type { Db } from "./tipos.ts";
import { hmac, iguales } from "./cripto.ts";

/** Cuánto vale un formulario cargado: pasado esto hay que pedir otro (la página lo hace sola). */
export const HORAS_FORMULARIO = 12;

/** "<milisegundos>.<firma>": la hora en que se cargó el formulario, firmada para que no se pueda inventar. */
export async function firmarFormulario(secreto: string, cuando = Date.now()): Promise<string> {
  const ms = String(Math.floor(cuando));
  return `${ms}.${await hmac(secreto, `formulario:${ms}`)}`;
}

export type RevisionFormulario = "ok" | "formulario" | "rapido";

/** "formulario" si falta, está mal firmado o venció; "rapido" si se mandó antes de los segundos mínimos. */
export async function revisarFormulario(
  valor: unknown,
  secreto: string,
  segundosMinimos: number,
  ahora = Date.now(),
): Promise<RevisionFormulario> {
  if (typeof valor !== "string" || valor.length > 200) return "formulario";
  const m = /^([0-9]{1,15})\.([0-9a-f]{64})$/.exec(valor);
  if (!m) return "formulario";
  if (!iguales(m[2], await hmac(secreto, `formulario:${m[1]}`))) return "formulario";
  const edad = ahora - Number(m[1]);
  if (edad < -5_000 || edad > HORAS_FORMULARIO * 3_600_000) return "formulario";
  if (edad < segundosMinimos * 1000) return "rapido";
  return "ok";
}

/** Los encabezados con que el Worker de pathsto.org pasa la IP de quien pide cuando la API corre en otra máquina (momo). */
export const ENCABEZADO_IP_PROXY = "x-pathsto-ip";
export const ENCABEZADO_SECRETO_PROXY = "x-pathsto-proxy";

/**
 * La IP de quien pide. Detrás de Cloudflare, CF-Connecting-IP (la pone Cloudflare y no se puede falsear desde afuera).
 * En momo la pone Caddy, que pisa la que mande el cliente. Si no viene, la del socket (Node).
 * Por eso la API no tiene que quedar expuesta directo: solo detrás de Cloudflare o del Caddy del compose.
 * Con el sitio en Cloudflare y la API en momo, el Worker hace de proxy y CF-Connecting-IP llega con la IP del Worker,
 * la misma para todos: con secretoProxy (API_PROXY_SECRET, igual en el Worker y en la API) se usa la IP que manda el
 * Worker en x-pathsto-ip, solo si x-pathsto-proxy trae ese secreto (docs/cloudflare.md).
 */
export function ipDelPedido(c: Context, secretoProxy = ""): string {
  if (secretoProxy) {
    const ip = c.req.header(ENCABEZADO_IP_PROXY)?.trim();
    const secreto = c.req.header(ENCABEZADO_SECRETO_PROXY) ?? "";
    if (ip && iguales(secreto, secretoProxy)) return ip.slice(0, 64);
  }
  const cf = c.req.header("cf-connecting-ip")?.trim();
  if (cf) return cf.slice(0, 64);
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
  return env?.incoming?.socket?.remoteAddress ?? "desconocida";
}

/** El número de ventana fija de `minutos` en la que cae `cuando`. */
export const ventanaDe = (minutos: number, cuando = Date.now()) => Math.floor(cuando / (minutos * 60_000));

/** Suma un pedido a la clave en la ventana actual y devuelve cuántos lleva. */
export async function contarPedido(db: Db, clave: string, ventana: number): Promise<number> {
  const [fila] = await db.query<{ n: number }>(
    `insert into limites_login (clave, ventana) values ($1, $2)
     on conflict (clave, ventana) do update set n = limites_login.n + 1
     returning n`,
    [clave, ventana],
  );
  return fila.n;
}

export const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Pregunta a Cloudflare si el token del widget es bueno. Si no se puede preguntar, no pasa. */
export async function verificarTurnstile(
  secreto: string,
  token: unknown,
  ip: string,
  buscar: typeof fetch,
  log: (s: string) => void,
): Promise<boolean> {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const datos = new URLSearchParams({ secret: secreto, response: token });
  if (ip !== "desconocida") datos.set("remoteip", ip);
  try {
    const r = await buscar(SITEVERIFY, { method: "POST", body: datos });
    if (!r.ok) {
      log(`[auth] turnstile respondió ${r.status}`);
      return false;
    }
    const res = (await r.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!res.success) log(`[auth] turnstile rechazó el token: ${(res["error-codes"] ?? []).join(", ")}`);
    return res.success === true;
  } catch (e) {
    log(`[auth] no se pudo verificar turnstile: ${(e as Error).message}`);
    return false;
  }
}
