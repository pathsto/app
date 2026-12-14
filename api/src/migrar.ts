// Aplica en orden las migraciones de api/migrations que falten. Corre con Node,
// contra la base local de momo o contra Neon (DATABASE_URL con sslmode=require).
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const dirMigraciones = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export async function migrar(url: string, log: (s: string) => void = console.log): Promise<string[]> {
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
