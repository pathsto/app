// Lee las carreras, sus materias y sus clases desde el repo de cada carrera en el momento del build.
// El contenido ya pasó por tools/validar.mjs (prebuild), así que acá se confía en su forma.
// La app no sabe nada de ninguna carrera: todo lo que muestra de una sale de su repo.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { marked } from "marked";
import { envolverTablas } from "./lectura.ts"; // con extensión: node --test corre este archivo sin compilar

// astro.config.mjs deja acá las carpetas de las carreras, en orden, como JSON.
const carpetas = (): string[] => JSON.parse(process.env.GUFA_CARRERAS ?? "[]");

const leerJson = <T>(ruta: string): T => JSON.parse(readFileSync(ruta, "utf8"));

export interface MateriaEnCarrera {
  id: string;
  numero?: number;
  titulo: string;
  bloque?: string;
  paso: number;
  requiere: string[];
  junto_con?: string;
}
export interface Carrera {
  id: string;
  titulo: string;
  version: string;
  descripcion?: string;
  repo?: string;
  materias: MateriaEnCarrera[];
  /** Carpeta del repo de la carrera. La agrega la app al leerla. */
  dir: string;
}
export interface ClaseEnMateria {
  numero: number;
  titulo: string;
  practica?: string;
  carpeta?: string;
}
export interface Materia {
  /** Id de la carrera a la que pertenece. Lo agrega la app al leerla. */
  carrera: string;
  id: string;
  titulo: string;
  version: string;
  objetivo: string;
  contenidos?: string[];
  horas?: number;
  proyecto?: string;
  evaluacion_sin_ia?: string;
  clases: ClaseEnMateria[];
  /** Las unidades: cada desafío dice qué clases del plan cubre. Sin carpeta, está planificado. */
  desafios?: DesafioEnMateria[];
}
export interface DesafioEnMateria {
  numero: number;
  titulo: string;
  clases: number[];
  carpeta?: string;
}
export interface Desafio {
  id: string;
  titulo: string;
  version: string;
  estado?: string;
  clases: string[];
  objetivos: string[];
  minutos: number;
  red: boolean;
  semillas_ci: number;
  escrita: { rubrica: string; palabras_max: number; sin_ia: true };
  /** Carpeta en desafios/, por ejemplo 01-auditar-servidor. */
  carpeta: string;
  dir: string;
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
export interface Obra {
  ref: string;
  grupo: "base" | "profundizar";
  para_que: string;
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
  bibliografia?: Obra[];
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

/** Las carreras configuradas, en el orden de carreras.json. */
export function carreras(): Carrera[] {
  return carpetas().map((dir) => ({ ...leerJson<Omit<Carrera, "dir">>(join(dir, "carrera.json")), dir }));
}

export function carrera(id: string): Carrera {
  const c = carreras().find((x) => x.id === id);
  if (!c) throw new Error(`no hay ninguna carrera ${id}`);
  return c;
}

const dirMateria = (m: { carrera: string; id: string }) => join(carrera(m.carrera).dir, "materias", m.id);

/** Las materias que ya tienen material. Pueden no tener todavía ninguna clase armada. */
export function materias(c: Carrera): Materia[] {
  return c.materias
    .map((m) => join(c.dir, "materias", m.id, "materia.json"))
    .filter((ruta) => existsSync(ruta))
    .map((ruta) => ({ ...leerJson<Omit<Materia, "carrera">>(ruta), carrera: c.id }));
}

/** Todas las materias con material de todas las carreras, para armar las páginas. */
export const todasLasMaterias = (): Materia[] => carreras().flatMap(materias);

/** Dirección de una página de la carrera: url(c) es su inicio, url(c, "materias", m.id) la materia. */
export const url = (carrera: string | { id: string }, ...partes: string[]) =>
  `/${[typeof carrera === "string" ? carrera : carrera.id, ...partes].join("/")}/`;

/**
 * La presentación de la carrera: INICIO.md del repo, sin el título (la página ya lo tiene). null si no hay.
 * Es Markdown libre; los encabezados ## arman las secciones (presentación, valores y lo que la carrera quiera contar).
 */
export function inicio(c: Carrera): string | null {
  const ruta = join(c.dir, "INICIO.md");
  if (!existsSync(ruta)) return null;
  return marked.parse(readFileSync(ruta, "utf8").replace(/^\s*# .*\n/, ""), { async: false });
}

/** Las materias del plan ordenadas para recorrerlas: por paso, del primero al último, y dentro del paso por número. */
export function enOrden<T extends { paso: number; numero?: number }>(lista: T[]): T[] {
  return lista
    .map((m, i) => ({ m, i }))
    .sort((a, b) => a.m.paso - b.m.paso || (a.m.numero ?? Infinity) - (b.m.numero ?? Infinity) || a.i - b.i)
    .map(({ m }) => m);
}

/**
 * Link para avisar un error en el repo de la carrera: abre un issue nuevo con la página y la carpeta ya escritas.
 * null si la carrera no dice cuál es su repo.
 */
export function linkError(c: Carrera, titulo: string, pagina: string, carpeta: string): string | null {
  if (!c.repo) return null;
  const cuerpo = [`Página: ${pagina}`, `Archivo en el repo: ${carpeta}`, "", "Qué está mal y, si sabés, cómo debería ser:", ""].join("\n");
  return `https://github.com/${c.repo}/issues/new?${new URLSearchParams({ title: `Error en ${titulo}`, body: cuerpo })}`;
}

export function recursos(materia: Materia): Map<string, Recurso> {
  const ruta = join(dirMateria(materia), "recursos.json");
  if (!existsSync(ruta)) return new Map();
  return new Map(leerJson<{ recursos: Recurso[] }>(ruta).recursos.map((r) => [r.id, r]));
}

export function clase(materia: Materia, c: ClaseEnMateria): Clase {
  const dir = join(dirMateria(materia), "clases", c.carpeta!);
  return { ...leerJson<Omit<Clase, "dir">>(join(dir, "clase.json")), dir };
}

/** Link a una carpeta de la materia en el repo de la carrera, si la carrera dice cuál es. */
export function linkRepo(materia: Materia, ruta: string): string | null {
  const { repo } = carrera(materia.carrera);
  return repo ? `https://github.com/${repo}/tree/HEAD/materias/${materia.id}/${ruta}` : null;
}

export function desafio(materia: Materia, u: DesafioEnMateria): Desafio {
  const dir = join(dirMateria(materia), "desafios", u.carpeta!);
  return { ...leerJson<Omit<Desafio, "carpeta" | "dir">>(join(dir, "desafio.json")), carpeta: u.carpeta!, dir };
}

/** Los desafíos escritos, los que tienen carpeta. */
export function desafios(materia: Materia): Desafio[] {
  return (materia.desafios ?? []).filter((u) => u.carpeta).map((u) => desafio(materia, u));
}

export type Tramo =
  | { tipo: "unidad"; desafio: DesafioEnMateria; clases: ClaseEnMateria[] }
  | { tipo: "sueltas"; clases: ClaseEnMateria[] };

/**
 * El plan de la materia en el orden de las clases: cada unidad aparece donde está su primera clase, con todas sus clases
 * y su desafío. Las clases que no son de ninguna unidad quedan en tramos sueltos.
 */
export function unidades(clases: ClaseEnMateria[], desafios: DesafioEnMateria[] = []): Tramo[] {
  const deClase = new Map<number, DesafioEnMateria>();
  for (const u of desafios) for (const n of u.clases) if (!deClase.has(n)) deClase.set(n, u);
  const tramos: Tramo[] = [];
  const puestas = new Set<DesafioEnMateria>();
  for (const c of clases) {
    const u = deClase.get(c.numero);
    if (!u) {
      const ultimo = tramos.at(-1);
      if (ultimo?.tipo === "sueltas") ultimo.clases.push(c);
      else tramos.push({ tipo: "sueltas", clases: [c] });
    } else if (!puestas.has(u)) {
      puestas.add(u);
      tramos.push({ tipo: "unidad", desafio: u, clases: clases.filter((x) => deClase.get(x.numero) === u) });
    }
  }
  return tramos;
}

/** Las dos cifras del desafío: "01" para intro-seguridad/desafio-01. */
export const numeroDesafio = (d: Desafio) => d.carpeta.slice(0, 2);

export function htmlDesafio(d: Desafio, archivo: string): string {
  return envolverTablas(marked.parse(readFileSync(join(d.dir, archivo), "utf8"), { async: false }));
}

export const numero = (c: ClaseEnMateria) => String(c.numero).padStart(2, "0");

export function texto(clase: Clase, archivo: string): string {
  return readFileSync(join(clase.dir, archivo), "utf8");
}

export function html(clase: Clase, archivo: string): string {
  return envolverTablas(marked.parse(texto(clase, archivo), { async: false }));
}

export function md(s: string): string {
  return marked.parse(s, { async: false });
}

export function preguntas(clase: Clase, archivo: string): Pregunta[] {
  return leerJson<{ preguntas: Pregunta[] }>(join(clase.dir, archivo)).preguntas;
}

const segundos = (minuto?: string) => (minuto ? minuto.split(":").reduce((a, b) => a * 60 + Number(b), 0) : 0);

/** Embed de YouTube en modo de privacidad mejorada, si el recurso lo permite. Arranca en desde y corta en hasta. */
export function embedYoutube(r: Recurso, desde?: string, hasta?: string): string | null {
  if (!r.embebible) return null;
  const m = r.url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (!m) return null;
  const params = new URLSearchParams();
  if (segundos(desde)) params.set("start", String(segundos(desde)));
  if (segundos(hasta)) params.set("end", String(segundos(hasta)));
  const query = params.toString();
  return `https://www.youtube-nocookie.com/embed/${m[1]}${query ? `?${query}` : ""}`;
}
