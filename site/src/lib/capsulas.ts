// Lee los cursos en cápsulas desde su repo al armar el sitio (docs/capsulas.md). Como las carreras, la app no tiene
// ninguno escrito: salen de "capsulas" en carreras.json (o de CAPSULAS), y astro.config.mjs deja sus carpetas en
// GUFA_CAPSULAS. El contenido ya pasó por el validador, así que acá se confía en su forma.
// Cada lector recibe el idioma de la página: con traducción (capsula.en.json, texto.en.md) se usa, y si no, el original.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { marked } from "marked";
import { conImagenes } from "../../../tools/medios.mjs";
import { carpetaUnidad, idCapsula, partesDe, repasoDe, tipoDe } from "../../../tools/capsulas.mjs";
import { estadoTraduccion, leerEn, leerMd, md, mdLinea, original, prefijo, type Cobertura, type Pregunta, type Recurso } from "./contenido.ts";

const carpetas = (): string[] => JSON.parse(process.env.GUFA_CAPSULAS ?? "[]");

export interface CapsulaDelPlan {
  numero: number;
  titulo: string;
  tipo?: "capsula" | "integracion";
  carpeta?: string;
}
export interface Unidad {
  id: string;
  numero: number;
  titulo: string;
  capsulas: CapsulaDelPlan[];
}
export interface Curso {
  id: string;
  titulo: string;
  version: string;
  repo: string;
  descripcion?: string;
  idiomas?: string[];
  licencia?: string;
  repaso?: number[];
  unidades: Unidad[];
  dir: string;
}
export interface Fuente {
  ref: string;
  para_que?: string;
}
export interface Capsula {
  id: string;
  titulo: string;
  version: string;
  estado?: string;
  minutos: number;
  fuentes: Fuente[];
  preguntas: Pregunta[];
  /** Preguntas solo para el repaso; sin ellas, el repaso usa las de la cápsula. */
  repaso?: Pregunta[];
  tipo: "capsula" | "integracion";
  numero: number;
  dir: string;
  /** El texto ya convertido y el idioma en que quedó (el original, si falta la traducción). */
  html: string;
  /** Las tarjetas de texto: texto.md cortado en cada «## » (tools/capsulas.mjs, partesDe). */
  partes: { titulo: string | null; html: string }[];
  idiomaTexto: string;
  /** Cuánto de la cápsula está traducido al idioma pedido. */
  cobertura: Cobertura;
}

/** Los cursos configurados, en el orden de carreras.json, en un idioma. */
export function cursos(idioma = original()): Curso[] {
  return carpetas().map((dir) => ({ ...leerEn<Omit<Curso, "dir">>(join(dir, "capsulas.json"), idioma), dir }));
}

export function curso(id: string, idioma = original()): Curso {
  const c = cursos(idioma).find((x) => x.id === id);
  if (!c) throw new Error(`no hay ningún curso en cápsulas ${id}`);
  return c;
}

export const dos = (n: number) => String(n).padStart(2, "0");
/** La dirección de un curso o de una de sus unidades: /capsulas/<curso>/[<unidad>/], con /en delante en inglés. */
export const urlCurso = (idioma: string, c: { id: string }, ...partes: string[]) => `${prefijo(idioma)}/${["capsulas", c.id, ...partes].join("/")}/`;
/** El ancla de una cápsula en la página de su unidad. */
export const ancla = (numero: number) => `c-${dos(numero)}`;
export { idCapsula, repasoDe, tipoDe };

/** Las cápsulas escritas de una unidad, o de todo el curso. */
export const escritas = (u: Unidad) => u.capsulas.filter((c) => c.carpeta);
export const conMaterial = (c: Curso) => c.unidades.filter((u) => escritas(u).length > 0);

const dirDe = (c: Curso, u: Unidad, k: CapsulaDelPlan) => join(c.dir, "unidades", carpetaUnidad(u), k.carpeta!);

/** Una cápsula escrita, en un idioma, con su texto convertido. */
export function capsula(c: Curso, u: Unidad, k: CapsulaDelPlan, idioma = original()): Capsula {
  const dir = dirDe(c, u, k);
  const datos = leerEn<Omit<Capsula, "dir" | "html" | "partes" | "idiomaTexto" | "tipo" | "numero" | "cobertura">>(join(dir, "capsula.json"), idioma);
  const { texto, idioma: idiomaTexto } = leerMd(dir, "texto.md", idioma);
  return {
    ...datos,
    tipo: tipoDe(k),
    numero: k.numero,
    dir,
    html: conImagenes(marked.parse(texto, { async: false }), dir, "texto.md"),
    partes: partesDe(texto).map((p) => ({ titulo: p.titulo, html: conImagenes(marked.parse(p.cuerpo, { async: false }), dir, "texto.md") })),
    idiomaTexto,
    cobertura: estadoTraduccion(dir, ["capsula.json", "texto.md"], idioma).cobertura,
  };
}

/** Las fichas de las fuentes del curso (recursos.json en la raíz del repo), por id. */
export function recursos(c: Curso, idioma = original()): Map<string, Recurso> {
  const ruta = join(c.dir, "recursos.json");
  if (!existsSync(ruta)) return new Map();
  return new Map(leerEn<{ recursos: Recurso[] }>(ruta, idioma).recursos.map((r) => [r.id, r]));
}

/** La presentación del curso: INICIO.md (o su traducción), sin el título ni los comentarios. null si no hay. */
export function inicio(c: Curso, idioma = original()): { html: string; idioma: string } | null {
  if (!existsSync(join(c.dir, "INICIO.md"))) return null;
  const { texto, idioma: en } = leerMd(c.dir, "INICIO.md", idioma);
  return { html: marked.parse(texto.replace(/<!--[\s\S]*?-->/g, "").replace(/^\s*# .*\n/, ""), { async: false }), idioma: en };
}

/** Una pregunta con sus textos ya en HTML, para la tarjeta y para el repaso. */
export interface PreguntaHtml {
  id: string;
  tipo: "opcion" | "abierta";
  enunciado: string;
  opciones?: string[];
  correcta?: number;
  respuesta: string;
  explicacion: string;
}
export const preguntaHtml = (q: Pregunta): PreguntaHtml => ({
  id: q.id,
  tipo: q.tipo,
  enunciado: mdLinea(q.enunciado),
  ...(q.tipo === "opcion" ? { opciones: q.opciones!.map((o) => mdLinea(o)), correcta: q.correcta } : {}),
  respuesta: q.tipo === "opcion" ? mdLinea(q.opciones![q.correcta!]) : md(q.respuesta_modelo ?? ""),
  explicacion: md(q.explicacion),
});

/**
 * Lo que necesita el repaso de todo el curso, para el archivo preguntas.json: por cada cápsula escrita, su título, de
 * dónde es, su versión y sus preguntas. El navegador lo baja solo cuando le toca repasar algo.
 */
// En preguntas.json, «preguntas» son las del repaso de cada cápsula: las suyas de repaso o, si no tiene, las de la cápsula.
export function preguntasDelCurso(c: Curso, idioma = original()) {
  const capsulas: Record<string, { titulo: string; unidad: number; numero: number; href: string; version: string; preguntas: PreguntaHtml[] }> = {};
  for (const u of conMaterial(c)) {
    for (const k of escritas(u)) {
      const x = capsula(c, u, k, idioma);
      capsulas[idCapsula(u, k)] = { titulo: x.titulo, unidad: u.numero, numero: k.numero, href: `${urlCurso(idioma, c, u.id)}#${ancla(k.numero)}`, version: x.version, preguntas: (x.repaso?.length ? x.repaso : x.preguntas).map(preguntaHtml) };
    }
  }
  return { curso: c.id, repaso: repasoDe(c), capsulas };
}

/**
 * Lo que el navegador necesita saber del curso entero en cualquier página: cada cápsula escrita, en orden, con su
 * versión (va con cada respuesta que guarda la API), su título y su dirección.
 */
export function catalogoDelCurso(c: Curso, idioma = original()) {
  return conMaterial(c).flatMap((u) =>
    escritas(u).map((k) => {
      const x = leerEn<{ version: string; titulo: string }>(join(dirDe(c, u, k), "capsula.json"), idioma);
      return { id: idCapsula(u, k), version: x.version, titulo: x.titulo, href: `${urlCurso(idioma, c, u.id)}#${ancla(k.numero)}` };
    }),
  );
}
