// Entrada para Node: la que corre en el docker compose de momo.
import { serve } from "@hono/node-server";
import pg from "pg";
import { crearApp } from "./app.ts";
import { elegirMailer } from "./mail.ts";
import { migrar } from "./migrar.ts";
import { leerConfig } from "./tipos.ts";
import type { Db } from "./tipos.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL");
  process.exit(1);
}

if (!process.env.EMAIL_HASH_SECRET?.trim()) {
  console.error("Falta EMAIL_HASH_SECRET: la clave de las huellas de mail. Generá una con `openssl rand -hex 32` (ver .env.example).");
  process.exit(1);
}

if (process.env.MIGRATE_ON_START !== "false") await migrar(url);

const pool = new pg.Pool({ connectionString: url, max: 5 });
const db: Db = {
  async query(sql, params) {
    return (await pool.query(sql, params)).rows;
  },
};

const config = leerConfig(process.env);
const app = crearApp({ db, mailer: elegirMailer(process.env), config });
const port = Number(process.env.PORT ?? 3000);

const server = serve({ fetch: app.fetch, port }, () => {
  console.log(`[api] escuchando en :${port}, sitio en ${config.siteUrl}, mailer ${process.env.MAILER ?? "log"}`);
  if (config.mailsPermitidos.length) console.log(`[api] solo pueden entrar: ${config.mailsPermitidos.length} mail(s) habilitado(s)`);
});

for (const senal of ["SIGINT", "SIGTERM"] as const) {
  process.on(senal, () => {
    server.close();
    pool.end().finally(() => process.exit(0));
  });
}
