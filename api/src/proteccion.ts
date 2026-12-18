// Lo que frena el abuso de la API de bultos: la IP del pedido (solo para el límite en memoria, no se guarda) y
// Cloudflare Turnstile al crear. Web Crypto y fetch: anda igual en Node y en Workers.
import type { Context } from "hono";

/**
 * La IP de quien pide, para el límite de pedidos. En Workers, CF-Connecting-IP (la pone Cloudflare y no se puede
 * falsear desde afuera). No se guarda ni se escribe en ningún log: el binding de Rate Limiting cuenta en memoria.
 */
export function ipDelPedido(c: Context): string {
  return c.req.header("cf-connecting-ip")?.trim().slice(0, 64) || "desconocida";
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
      log(`[avance] turnstile respondió ${r.status}`);
      return false;
    }
    const res = (await r.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!res.success) log(`[avance] turnstile rechazó el token: ${(res["error-codes"] ?? []).join(", ")}`);
    return res.success === true;
  } catch (e) {
    log(`[avance] no se pudo verificar turnstile: ${(e as Error).message}`);
    return false;
  }
}
