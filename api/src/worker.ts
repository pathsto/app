// Entrada para Cloudflare Workers (producción). La base es Neon por su driver serverless.
// Sin probar todavía: falta la cuenta de Cloudflare y la de Neon (tarea 5 del primer corte).
import { neon } from '@neondatabase/serverless';
import { crearApp } from './app.js';
import { leerConfig, crearMailer } from './config.js';
import type { Db } from './db.js';

export default {
  async fetch(req: Request, env: Record<string, string>, ctx: ExecutionContext) {
    const sql = neon(env.DATABASE_URL);
    const db: Db = { q: (texto, params) => sql.query(texto, params as unknown[]) as Promise<any[]> };
    return crearApp(db, crearMailer(env), leerConfig(env)).fetch(req, env, ctx);
  },
};
