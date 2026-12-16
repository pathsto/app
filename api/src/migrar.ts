// Aplica en orden las migraciones de api/migrations que falten. Corre con Node,
// contra la base local de momo o contra Neon (DATABASE_URL con sslmode=require).
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { huellaDeMail } from "./cripto.ts";
import { nombreAlAzar } from "./nombres.ts";

const dirMigraciones = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

/**
 * Lo que una migración necesita y el SQL no puede hacer, como calcular un HMAC con una clave que no está en la base.
 * Corre justo después del SQL de ese archivo, en la misma transacción: si falla, no queda nada de la migración.
 */
type Despues = (cliente: pg.Client, opciones: OpcionesMigrar, log: (s: string) => void) => Promise<void>;

export interface OpcionesMigrar {
  /** La clave de las huellas de mail (EMAIL_HASH_SECRET). Hace falta solo si hay mails guardados que convertir. */
  secretoMail?: string;
}

const despuesDe: Record<string, Despues> = {
  // Cada cuenta que tenía mail pasa a tener su huella y un nombre al azar. El progreso no se toca: la cuenta es la misma.
  "009_cuentas_anonimas.sql": async (cliente, { secretoMail }, log) => {
    const { rows } = await cliente.query<{ id: string; email: string }>(
      "select id::text as id, email from alumnos where huella is null order by id",
    );
    if (!rows.length) return;
    if (!secretoMail) throw new Error(`hay ${rows.length} cuenta(s) con mail y falta EMAIL_HASH_SECRET para convertirlos en huellas`);
    const usados = new Set((await cliente.query<{ nombre: string }>("select nombre from alumnos where nombre is not null")).rows.map((r) => r.nombre));
    for (const { id, email } of rows) {
      let nombre = nombreAlAzar();
      for (let intento = 1; usados.has(nombre); intento++) nombre = nombreAlAzar(intento);
      usados.add(nombre);
      await cliente.query("update alumnos set huella = $2, nombre = $3 where id = $1", [id, await huellaDeMail(secretoMail, email), nombre]);
    }
    log(`[migrar] ${rows.length} cuenta(s) con huella y nombre en lugar del mail`);
  },
};

export async function migrar(
  url: string,
  log: (s: string) => void = console.log,
  opciones: OpcionesMigrar = { secretoMail: process.env.EMAIL_HASH_SECRET },
): Promise<string[]> {
  const cliente = new pg.Client({ connectionString: url });
  await cliente.connect();
  const aplicadas: string[] = [];
  try {
    // Un solo proceso migra a la vez.
    await cliente.query("select pg_advisory_lock(7220001)");
    await cliente.query(
      "create table if not exists migraciones (nombre text primary key, aplicada timestamptz not null default now())",
    );
    const hechas = new Set((await cliente.query("select nombre from migraciones")).rows.map((r) => r.nombre));
    for (const archivo of readdirSync(dirMigraciones).filter((f) => f.endsWith(".sql")).sort()) {
      if (hechas.has(archivo)) continue;
      await cliente.query("begin");
      try {
        await cliente.query(readFileSync(join(dirMigraciones, archivo), "utf8"));
        await despuesDe[archivo]?.(cliente, opciones, log);
        await cliente.query("insert into migraciones (nombre) values ($1)", [archivo]);
        await cliente.query("commit");
      } catch (e) {
        await cliente.query("rollback");
        throw new Error(`falló la migración ${archivo}: ${(e as Error).message}`);
      }
      aplicadas.push(archivo);
      log(`[migrar] aplicada ${archivo}`);
    }
  } finally {
    await cliente.query("select pg_advisory_unlock(7220001)").catch(() => {});
    await cliente.end();
  }
  return aplicadas;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Falta DATABASE_URL");
    process.exit(1);
  }
  const n = await migrar(url);
  console.log(n.length ? `Listo: ${n.length} migración(es).` : "La base ya estaba al día.");
}
