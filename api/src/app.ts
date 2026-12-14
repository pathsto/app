import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Db } from './db.js';
import type { Mailer } from './mail.js';
import type { Config } from './config.js';

const COOKIE = 'gufa_sesion';
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const CLASE_RE = /^[a-z0-9-]+\/[0-9]{2}$/;
const VERSION_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const MAX_TEXTO = 50_000;
const MAX_LINKS_POR_HORA = 5;

type Vars = { alumnoId: string; email: string };

function tokenNuevo(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hash(token: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function claseValida(body: any): body is { clase_id: string; clase_version: string; [k: string]: any } {
  return body && typeof body.clase_id === 'string' && CLASE_RE.test(body.clase_id) && typeof body.clase_version === 'string' && VERSION_RE.test(body.clase_version);
}

function pasoValido(p: unknown): p is number {
  return Number.isInteger(p) && (p as number) >= 0 && (p as number) < 100;
}

export function crearApp(db: Db, mailer: Mailer, cfg: Config) {
  const app = new Hono<{ Variables: Vars }>().basePath('/api');
  const https = cfg.appUrl.startsWith('https://');

  // Los pedidos que cambian algo tienen que venir del propio sitio (protección contra CSRF, junto con SameSite=Lax).
  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const origen = c.req.header('origin');
      if (origen && origen !== cfg.appUrl) return c.json({ error: 'origen no permitido' }, 403);
      if (!origen && !(c.req.header('content-type') || '').includes('application/json')) {
        return c.json({ error: 'falta el origen' }, 403);
      }
    }
    await next();
  });

  async function sesion(c: Context<{ Variables: Vars }>): Promise<boolean> {
    const token = getCookie(c, COOKIE);
    if (!token) return false;
    const filas = await db.q<{ alumno_id: string; email: string }>(
      `SELECT s.alumno_id, a.email FROM sesiones s JOIN alumnos a ON a.id = s.alumno_id
       WHERE s.token_hash = $1 AND s.vence > now()`,
      [await hash(token)],
    );
    if (!filas.length) return false;
    c.set('alumnoId', filas[0].alumno_id);
    c.set('email', filas[0].email);
    return true;
  }

  const conSesion = async (c: Context<{ Variables: Vars }>, next: () => Promise<void>) => {
    if (!(await sesion(c))) return c.json({ error: 'no entraste' }, 401);
    await next();
  };

  app.get('/salud', async (c) => {
    await db.q('SELECT 1');
    return c.json({ ok: true });
  });

  // 1. Pedir el link de entrada
  app.post('/auth/link', async (c) => {
    const body = await c.req.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!EMAIL_RE.test(email)) return c.json({ error: 'ese mail no parece válido' }, 400);
    // Siempre la misma respuesta, para no revelar qué mails pueden entrar.
    const respuesta = { ok: true, mensaje: 'Si el mail puede entrar, te llega un link. Sirve una vez y por 15 minutos.' };
    if (cfg.emailsPermitidos && !cfg.emailsPermitidos.includes(email)) return c.json(respuesta);
    const recientes = await db.q<{ n: number }>(
      `SELECT count(*)::int AS n FROM enlaces_login WHERE email = $1 AND creado > now() - interval '1 hour'`,
      [email],
    );
    if (recientes[0].n >= MAX_LINKS_POR_HORA) return c.json(respuesta);
    const token = tokenNuevo();
    await db.q(`INSERT INTO enlaces_login (token_hash, email, vence) VALUES ($1, $2, now() + make_interval(mins => $3))`, [
      await hash(token),
      email,
      cfg.minutosLink,
    ]);
    await mailer.enviarLink(email, `${cfg.appUrl}/api/auth/entrar?token=${encodeURIComponent(token)}`);
    return c.json(respuesta);
  });

  // 2. Entrar con el link (se abre desde el mail)
  app.get('/auth/entrar', async (c) => {
    const token = c.req.query('token') || '';
    const usados = await db.q<{ email: string }>(
      `UPDATE enlaces_login SET usado = now()
       WHERE token_hash = $1 AND usado IS NULL AND vence > now()
       RETURNING email`,
      [await hash(token)],
    );
    if (!usados.length) return c.redirect(`${cfg.appUrl}/entrar/?error=link`);
    const email = usados[0].email;
    const alumno = await db.q<{ id: string }>(
      `INSERT INTO alumnos (email) VALUES ($1)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
       RETURNING id`,
      [email],
    );
    const sesionToken = tokenNuevo();
    await db.q(`INSERT INTO sesiones (token_hash, alumno_id, vence) VALUES ($1, $2, now() + make_interval(days => $3))`, [
      await hash(sesionToken),
      alumno[0].id,
      cfg.diasSesion,
    ]);
    setCookie(c, COOKIE, sesionToken, {
      httpOnly: true,
      secure: https,
      sameSite: 'Lax',
      path: '/',
      maxAge: cfg.diasSesion * 24 * 3600,
    });
    return c.redirect(`${cfg.appUrl}/`);
  });

  app.post('/auth/salir', async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await db.q(`DELETE FROM sesiones WHERE token_hash = $1`, [await hash(token)]);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  app.get('/yo', async (c) => {
    if (!(await sesion(c))) return c.json({ entraste: false });
    return c.json({ entraste: true, email: c.get('email') });
  });

  // Progreso: todo lo de una clase, o el resumen de todas
  app.get('/progreso', conSesion, async (c) => {
    const id = c.get('alumnoId');
    const clase = c.req.query('clase');
    if (clase) {
      if (!CLASE_RE.test(clase)) return c.json({ error: 'clase inválida' }, 400);
      const [pasos, entregas, autoevaluaciones] = await Promise.all([
        db.q(`SELECT paso, clase_version, completado FROM pasos WHERE alumno_id = $1 AND clase_id = $2 ORDER BY paso`, [id, clase]),
        db.q(`SELECT paso, clase_version, texto, actualizado FROM entregas WHERE alumno_id = $1 AND clase_id = $2 ORDER BY paso`, [id, clase]),
        db.q(`SELECT pregunta, respuesta, correcta FROM autoevaluaciones WHERE alumno_id = $1 AND clase_id = $2`, [id, clase]),
      ]);
      return c.json({ clase, pasos, entregas, autoevaluaciones });
    }
    const resumen = await db.q(
      `SELECT clase_id, count(*)::int AS pasos, max(completado) AS ultimo FROM pasos WHERE alumno_id = $1 GROUP BY clase_id ORDER BY clase_id`,
      [id],
    );
    return c.json({ clases: resumen });
  });

  app.post('/pasos', conSesion, async (c) => {
    const b = await c.req.json().catch(() => null);
    if (!claseValida(b) || !pasoValido(b.paso)) return c.json({ error: 'datos inválidos' }, 400);
    await db.q(
      `INSERT INTO pasos (alumno_id, clase_id, clase_version, paso) VALUES ($1, $2, $3, $4)
       ON CONFLICT (alumno_id, clase_id, paso) DO UPDATE SET clase_version = EXCLUDED.clase_version`,
      [c.get('alumnoId'), b.clase_id, b.clase_version, b.paso],
    );
    return c.json({ ok: true });
  });

  app.post('/entregas', conSesion, async (c) => {
    const b = await c.req.json().catch(() => null);
    if (!claseValida(b) || !pasoValido(b.paso) || typeof b.texto !== 'string' || !b.texto.trim() || b.texto.length > MAX_TEXTO) {
      return c.json({ error: 'datos inválidos' }, 400);
    }
    await db.q(
      `INSERT INTO entregas (alumno_id, clase_id, clase_version, paso, texto) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (alumno_id, clase_id, paso) DO UPDATE SET texto = EXCLUDED.texto, clase_version = EXCLUDED.clase_version, actualizado = now()`,
      [c.get('alumnoId'), b.clase_id, b.clase_version, b.paso, b.texto],
    );
    return c.json({ ok: true });
  });

  app.post('/autoevaluaciones', conSesion, async (c) => {
    const b = await c.req.json().catch(() => null);
    if (!claseValida(b) || typeof b.pregunta !== 'string' || !/^[a-z0-9-]{1,60}$/.test(b.pregunta)) return c.json({ error: 'datos inválidos' }, 400);
    const respuesta = JSON.stringify(b.respuesta ?? null);
    if (respuesta.length > MAX_TEXTO) return c.json({ error: 'respuesta muy larga' }, 400);
    const correcta = typeof b.correcta === 'boolean' ? b.correcta : null;
    await db.q(
      `INSERT INTO autoevaluaciones (alumno_id, clase_id, clase_version, pregunta, respuesta, correcta) VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       ON CONFLICT (alumno_id, clase_id, pregunta) DO NOTHING`,
      [c.get('alumnoId'), b.clase_id, b.clase_version, b.pregunta, respuesta, correcta],
    );
    return c.json({ ok: true });
  });

  // Tus datos son tuyos: exportar todo y borrar la cuenta
  app.get('/exportar', conSesion, async (c) => {
    const id = c.get('alumnoId');
    const [alumno, pasos, entregas, autoevaluaciones] = await Promise.all([
      db.q(`SELECT email, creado FROM alumnos WHERE id = $1`, [id]),
      db.q(`SELECT clase_id, clase_version, paso, completado FROM pasos WHERE alumno_id = $1 ORDER BY clase_id, paso`, [id]),
      db.q(`SELECT clase_id, clase_version, paso, texto, creado, actualizado FROM entregas WHERE alumno_id = $1 ORDER BY clase_id, paso`, [id]),
      db.q(`SELECT clase_id, clase_version, pregunta, respuesta, correcta, creado FROM autoevaluaciones WHERE alumno_id = $1 ORDER BY clase_id, pregunta`, [id]),
    ]);
    c.header('Content-Disposition', 'attachment; filename="gufa-mis-datos.json"');
    return c.json({ exportado: new Date().toISOString(), alumno: alumno[0], pasos, entregas, autoevaluaciones });
  });

  app.delete('/cuenta', conSesion, async (c) => {
    const email = c.get('email');
    await db.q(`DELETE FROM alumnos WHERE id = $1`, [c.get('alumnoId')]);
    await db.q(`DELETE FROM enlaces_login WHERE email = $1`, [email]);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  app.onError((err, c) => {
    console.error('[gufa]', err);
    return c.json({ error: 'error interno' }, 500);
  });

  return app;
}
