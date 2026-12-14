// Entrada para Cloudflare Workers (producción). Habla con Neon por su driver HTTP.
// Las migraciones no corren acá: se aplican con `npm run migrar -w api` apuntando a Neon.
import { neon } from "@neondatabase/serverless";
import { crearApp } from "./app.ts";
import { elegirMailer } from "./mail.ts";
import { leerConfig } from "./tipos.ts";
import type { Db } from "./tipos.ts";

type Bindings = Record<string, string | undefined> & { DATABASE_URL: string };

let app: ReturnType<typeof crearApp> | undefined;

export default {
  fetch(req: Request, env: Bindings, ctx: ExecutionContext) {
    if (!app) {
      const sql = neon(env.DATABASE_URL);
      const db: Db = {
        async query<T>(texto: string, params: unknown[] = []) {
          return (await sql.query(texto, params)) as T[];
        },
      };
      app = crearApp({ db, mailer: elegirMailer(env), config: leerConfig(env) });
    }
    return app.fetch(req, env, ctx);
  },
};
