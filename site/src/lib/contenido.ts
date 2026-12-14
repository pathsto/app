import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { marked } from 'marked';
// @ts-ignore: módulo JS del workspace tools
import { leerCarrera } from '@gufa/tools/contenido.mjs';

let cache: any = null;

/** Lee el repo de la carrera una vez por build. Si hay errores de esquema, el build falla. */
export function carrera() {
  if (cache) return cache;
  const dir = process.env.CONTENT_DIR;
  if (!dir) throw new Error('Falta CONTENT_DIR: la carpeta del repo de la carrera (por ejemplo ../../gufa_ciberseguridad)');
  const r = leerCarrera(resolve(dir));
  for (const a of r.avisos) console.warn(`[gufa] aviso: ${a}`);
  if (r.errores.length) {
    throw new Error(`El contenido no valida:\n- ${r.errores.join('\n- ')}`);
  }
  cache = r;
  return r;
}

export function md(dir: string, archivo: string): string {
  const ruta = join(dir, archivo);
  if (!existsSync(ruta)) return '';
  return marked.parse(readFileSync(ruta, 'utf8'), { async: false }) as string;
}

export function texto(dir: string, archivo: string): string {
  const ruta = join(dir, archivo);
  return existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
}

export function mdInline(s: string): string {
  return marked.parseInline(s, { async: false }) as string;
}

function segundos(mmss?: string) {
  if (!mmss) return undefined;
  const [m, s] = mmss.split(':').map(Number);
  return m * 60 + s;
}

/** Devuelve la URL embebible de YouTube en modo privacidad mejorada, o null si va como link. */
export function embebible(recurso: any, desde?: string, hasta?: string): string | null {
  if (recurso.tipo !== 'video' || recurso.uso !== 'embeber') return null;
  let id: string | null = null;
  try {
    const u = new URL(recurso.url);
    if (u.hostname.endsWith('youtube.com')) id = u.searchParams.get('v');
    else if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
  } catch {}
  if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
  const p = new URLSearchParams({ rel: '0' });
  const a = segundos(desde);
  const b = segundos(hasta);
  if (a !== undefined) p.set('start', String(a));
  if (b !== undefined) p.set('end', String(b));
  return `https://www.youtube-nocookie.com/embed/${id}?${p}`;
}
