// Interfaz mínima de base de datos. En momo se implementa con pg (Postgres local);
// en Cloudflare, con el driver serverless de Neon. El resto del código no sabe cuál es.
export interface Db {
  q<T = Record<string, unknown>>(texto: string, params?: unknown[]): Promise<T[]>;
}
