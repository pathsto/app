// Servidor para momo (o cualquier máquina con Node): sirve el sitio estático y la API en el mismo puerto.
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { resolve } from 'node:path';
import { crearApp } from './app.js';
import { leerConfig, crearMailer } from './config.js';
import { dbPg } from './db-pg.js';
import { migrar } from './migrar.js';

const env = process.env;
if (!env.DATABASE_URL) throw new Error('Falta DATABASE_URL');
const cfg = leerConfig(env);
const db = dbPg(env.DATABASE_URL);
await migrar(db, resolve(env.MIGRATIONS_DIR || 'migrations'));

const raiz = new Hono();
raiz.route('/', crearApp(db, crearMailer(env), cfg));
const dirSitio = env.SITE_DIR || '../site/dist';
raiz.use('/*', serveStatic({ root: dirSitio }));
raiz.notFound((c) => c.text('No existe esta página', 404));

const puerto = Number(env.PORT || 8080);
serve({ fetch: raiz.fetch, port: puerto });
console.log(`[gufa] escuchando en :${puerto} (APP_URL=${cfg.appUrl}, mail=${env.MAIL_MODE || 'console'})`);
