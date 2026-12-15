// Lee carreras, materias y clases desde CONTENT_DIR en el momento del build.
// El contenido ya pasó por tools/validar.mjs (prebuild), así que acá se confía en su forma.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { marked } from "marked";

export const CONTENT_DIR = resolve(process.env.CONTENT_DIR ?? join(process.cwd(), "..", "contenido"));

const leerJson = <T>(ruta: string): T => JSON.parse(readFileSync(ruta, "utf8"));

export interface MateriaEnCarrera {
  id: string;
  numero?: number;
  titulo: string;
  corto?: string;
  bloque?: string;
  paso: number;
  requiere: string[];
  junto_con?: string;
  carpeta?: string;
}
export interface Carrera {
  id: string;
  titulo: string;
  version: string;
  descripcion?: string;
  materias: MateriaEnCarrera[];
}
export interface ClaseEnMateria {
  numero: number;
  titulo: string;
  practica?: string;
  carpeta?: string;
}
export interface Materia {
  id: string;
  titulo: string;
  version: string;
  objetivo: string;
  contenidos?: string[];
  horas?: number;
  proyecto?: string;
  evaluacion_sin_ia?: string;
  clases: ClaseEnMateria[];
  carpeta: string;
}
export interface Recurso {
  id: string;
  titulo?: string;
  url: string;
  tipo: string;
  autor: string;
  licencia: string;
  idioma: string;
  minutos?: number;
  embebible?: boolean;
  revisado: string | null;
  por_que: string;
}
export type Paso = { id: string; tipo: string; titulo?: string; [k: string]: unknown };
export interface Clase {
  id: string;
  titulo: string;
  version: string;
  estado?: string;
  objetivos: string[];
  requiere?: string[];
  minutos: number;
  pasos: Paso[];
  dir: string;
}
export interface Pregunta {
  id: string;
  tipo: "opcion" | "abierta";
  enunciado: string;
  explicacion: string;
  opciones?: string[];
  correcta?: number;
  respuesta_modelo?: string;
}

export function carreras(): Carrera[] {
  return readdirSync(CONTENT_DIR)
    .filter((d) => statSync(join(CONTENT_DIR, d)).isDirectory() && existsSync(join(CONTENT_DIR, d, "carrera.json")))
    .map((d) => leerJson<Carrera>(join(CONTENT_DIR, d, "carrera.json")));
}

export function materias(): Materia[] {
  const vistas = new Map<string, Materia>();
  for (const c of carreras()) {
    for (const m of c.materias) {
      if (!m.carpeta || vistas.has(m.id)) continue;
      const materia = leerJson<Omit<Materia, "carpeta">>(join(CONTENT_DIR, m.carpeta, "materia.json"));
      vistas.set(m.id, { ...materia, carpeta: m.carpeta });
    }
  }
  return [...vistas.values()];
}

export function recursos(materia: Materia): Map<string, Recurso> {
  const ruta = join(CONTENT_DIR, materia.carpeta, "recursos.json");
  if (!existsSync(ruta)) return new Map();
  return new Map(leerJson<{ recursos: Recurso[] }>(ruta).recursos.map((r) => [r.id, r]));
}

export function clase(materia: Materia, c: ClaseEnMateria): Clase {
  const dir = join(CONTENT_DIR, materia.carpeta, "clases", c.carpeta!);
  return { ...leerJson<Omit<Clase, "dir">>(join(dir, "clase.json")), dir };
}

export const numero = (c: ClaseEnMateria) => String(c.numero).padStart(2, "0");

export function texto(clase: Clase, archivo: string): string {
  return readFileSync(join(clase.dir, archivo), "utf8");
}

export function html(clase: Clase, archivo: string): string {
  return marked.parse(texto(clase, archivo), { async: false });
}

export function md(s: string): string {
  return marked.parse(s, { async: false });
}

export function preguntas(clase: Clase, archivo: string): Pregunta[] {
  return leerJson<{ preguntas: Pregunta[] }>(join(clase.dir, archivo)).preguntas;
}

/** Embed de YouTube en modo de privacidad mejorada, si el recurso lo permite. */
export function embedYoutube(r: Recurso, desde?: string): string | null {
  if (!r.embebible) return null;
  const m = r.url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (!m) return null;
  const seg = desde ? desde.split(":").reduce((a, b) => a * 60 + Number(b), 0) : 0;
  return `https://www.youtube-nocookie.com/embed/${m[1]}${seg ? `?start=${seg}` : ""}`;
}
