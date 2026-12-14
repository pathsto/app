import pg from 'pg';
import type { Db } from './db.js';

export function dbPg(url: string): Db & { cerrar(): Promise<void> } {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  return {
    async q(texto, params) {
      const r = await pool.query(texto, params as unknown[] | undefined);
      return r.rows;
    },
    cerrar: () => pool.end(),
  };
}
