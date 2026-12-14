// Para Neon en producción: DATABASE_URL=... npm run migrar -w api
import { resolve } from 'node:path';
import { dbPg } from './db-pg.js';
import { migrar } from './migrar.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Falta DATABASE_URL');
const db = dbPg(url);
await migrar(db, resolve(process.env.MIGRATIONS_DIR || 'migrations'));
await db.cerrar();
console.log('[gufa] migraciones al día');
