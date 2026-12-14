import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from './db.js';

/** Corre en orden los .sql de migrations/ que todavía no se aplicaron. Sirve igual para Postgres local y Neon. */
export async function migrar(db: Db, dir: string) {
  await db.q(`CREATE TABLE IF NOT EXISTS migraciones (nombre text PRIMARY KEY, aplicada timestamptz NOT NULL DEFAULT now())`);
  const hechas = new Set((await db.q<{ nombre: string }>(`SELECT nombre FROM migraciones`)).map((f) => f.nombre));
  for (const archivo of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (hechas.has(archivo)) continue;
    console.log(`[gufa] aplicando migración ${archivo}`);
    await db.q(readFileSync(join(dir, archivo), 'utf8'));
    await db.q(`INSERT INTO migraciones (nombre) VALUES ($1)`, [archivo]);
  }
}
