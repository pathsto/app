// La base de la API en Cloudflare D1 (SQLite). Las consultas usan parámetros numerados (?1, ?2…), que D1 acepta.
import type { Consulta, Db } from "./tipos.ts";

/** Lo que D1 acepta como parámetro: los booleanos van como 0 y 1, undefined como null. */
function valor(v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  return v;
}

export function dbDeD1(d1: D1Database): Db {
  const preparar = ({ sql, params = [] }: Consulta) => d1.prepare(sql).bind(...params.map(valor));
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      return (await preparar({ sql, params }).all<T>()).results;
    },
    async batch(consultas: Consulta[]) {
      if (!consultas.length) return [];
      return (await d1.batch(consultas.map(preparar))).map((r) => r.results as Record<string, unknown>[]);
    },
  };
}
