// La API dentro del Worker de pathsto.org (deploy/worker.mjs le pasa /api/avance, /api/foro y /api/salud). Usa el binding
// de D1 (DB) y los de Rate Limiting (LIMITE, LIMITE_CREAR, LIMITE_FORO, LIMITE_FORO_IP) de wrangler.toml. Las migraciones de D1 (api/migrations) se aplican
// con `npx wrangler d1 migrations apply DB --remote`, no acá (docs/cloudflare.md).
import { crearApp, limpiarBultos } from "./app.ts";
import { dbDeD1 } from "./d1.ts";
import { leerConfig } from "./tipos.ts";
import type { Limitador } from "./tipos.ts";

export type EnvApi = Record<string, unknown> & { DB?: D1Database; LIMITE?: Limitador; LIMITE_CREAR?: Limitador; LIMITE_FORO?: Limitador; LIMITE_FORO_IP?: Limitador };

let armada: { env: EnvApi; app: ReturnType<typeof crearApp> } | undefined;

const sinBase = () =>
  new Response(JSON.stringify({ error: "la API no está configurada (falta la base D1)" }), {
    status: 503,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

/** Atiende un pedido a /api con la app de la API, armada una vez por instancia del Worker. */
export function apiDelWorker(req: Request, env: EnvApi, ctx?: ExecutionContext): Response | Promise<Response> {
  if (!env.DB) return sinBase();
  if (armada?.env !== env) {
    armada = { env, app: crearApp({ db: dbDeD1(env.DB), config: leerConfig(env), limite: env.LIMITE, limiteCrear: env.LIMITE_CREAR, limiteForo: env.LIMITE_FORO, limiteForoIp: env.LIMITE_FORO_IP }) };
  }
  return armada.app.fetch(req, env, ctx);
}

/** El cron del Worker: borra los bultos que nadie usó en AVANCE_DIAS_SIN_USO días (365 por defecto). */
export async function limpiar(env: EnvApi): Promise<void> {
  if (!env.DB) return;
  const n = await limpiarBultos(dbDeD1(env.DB), leerConfig(env).diasSinUso);
  if (n) console.log(`[avance] ${n} avance(s) sin usar borrado(s)`);
}
