// Lee las carreras, sus materias y sus clases desde el repo de cada carrera en el momento del build.
// Las materias comunes (las que una carrera nombra con "desde") se leen del repo de su base, y aparecen dentro de cada
// carrera que las usa, con el paso y las correlativas que les pone esa carrera. Su avance se guarda con el id de la base,
// así cuenta en todas las carreras que las usan.
// El contenido ya pasó por tools/validar.mjs (prebuild), así que acá se confía en su forma.
// La app no sabe nada de ninguna carrera: todo lo que muestra de una sale de su repo.
// Cada lector recibe el idioma de la página: si el archivo tiene traducción (lectura.en.md, clase.en.json) se usa,
// y si no, el original. Los ids, el orden y la estructura salen siempre del original (ver tools/idiomas.mjs).
import { esProfunda, prendidos } from "./niveles.ts";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join, posix } from "node:path";
import { marked } from "marked";
import { extensionesMedios, conImagenes } from "../../../tools/medios.mjs";
import { planDeCamino, carpetaTramos, archivoTramo, tieneTramo, normalizarPlan } from "../../../tools/formato.mjs";
import { desafioSegun, planSegun, preguntasSegun, requisitosSegun, sinNivel, tramoSegun } from "../../../tools/niveles.mjs";
import { conReposVigentes } from "../../../tools/carrera.mjs";
import { segunNiveles } from "../../../tools/marcas.mjs";
import { exigeClases } from "../../../tools/alcance-historico.mjs";
import { programasHistoricos } from "../../../tools/programa-historico.mjs";
import { loRevertido } from "../../../tools/reversion.mjs";
import { terminadosHistoricos } from "../../../tools/tramo-terminado.mjs";
import { clasesAmpliadas } from "../../../tools/clase-ampliada.mjs";
import { idiomasDe, aplicar, rutaTraduccion, frontmatter, estadoArchivo, huellaDeCaso, tipoJson, nombreIdioma } from "../../../tools/idiomas.mjs";
import { archivosParaBajar, conAsistente, parEn, PREGUNTAS, TEXTOS_ASISTENTE } from "../../../tools/desafios.mjs";
import { erroresDeCobertura, reglas } from "../../../tools/verdadero-falso.mjs";
import { prepararLista, unirRuta, type OpcionesLista } from "./evaluacion.ts";
import { medidaDeLista, medidaDePrueba, textoDeMedida } from "./medida.ts";
import { posicionesPara, type Posiciones } from "./versiones.ts";
import { partesDeCasos, estructuraDeLista, sinIds } from "../../../tools/casos.mjs";
import { usaEvaluacion, type ReglaEvaluacion } from "./aprobacion.ts";
import { planDe } from "./clase-terminada.ts";
import { cobertura, nombreLimpio, nombreNormal, type Cobertura } from "./cobertura.ts";

// Fórmulas ($…$, $$…$$) y diagramas (```mermaid) se convierten al armar el sitio; las imágenes, en html() y htmlDesafio().
marked.use(extensionesMedios);

// astro.config.mjs deja acá las carpetas de las carreras, en orden, y las de las bases, como JSON.
const carpetas = (): string[] => JSON.parse(process.env.GUFA_CARRERAS ?? "[]");
const carpetasBases = (): string[] => JSON.parse(process.env.GUFA_BASES ?? "[]");

const leerJson = <T>(ruta: string): T => JSON.parse(readFileSync(ruta, "utf8"));

/** Un tramo que ningún otro exige con los niveles prendidos: todo para profundizar, o con alguna clase esencial. */
export type ConNiveles = "optativo" | "recomendado";

export interface MateriaEnCarrera {
  id: string;
  numero?: number;
  titulo: string;
  bloque?: string;
  paso: number;
  requiere: string[];
  junto_con?: string;
  /** Solo en un camino con los niveles prendidos. */
  con_niveles?: ConNiveles;
  /** Si es común: el repo de la base de donde sale (owner/nombre). */
  desde?: string;
}
/** Una base de materias comunes: su base.json y la carpeta de su repo. */
export interface Base {
  id: string;
  titulo: string;
  version: string;
  descripcion?: string;
  repo: string;
  idiomas?: string[];
  materias: { id: string; titulo: string; requiere: string[]; junto_con?: string }[];
  /** Carpeta del repo de la base. La agrega la app al leerla. */
  dir: string;
}
export interface Carrera {
  id: string;
  titulo: string;
  version?: string;
  descripcion?: string;
  repo?: string;
  /** El área de la carrera, para agruparla en la portada (ver tools/verticales.mjs). */
  vertical?: { id: string; nombre: string };
  /** Los idiomas de la carrera: el primero es el del original. */
  idiomas?: string[];
  /** Adónde lleva el camino. Si falta, la página del camino muestra la descripción. */
  objetivo?: string;
  /** El archivo de su plan: camino.json o, en un repo de antes, carrera.json. Lo agrega la app. */
  archivo: string;
  /** Los tramos, en "tramos" (o "materias", el nombre de antes) del plan. */
  materias: MateriaEnCarrera[];
  /** Carpeta del repo de la carrera. La agrega la app al leerla. */
  dir: string;
  /** Si tiene los niveles prendidos en caminos.json (docs/formato.md). Apagados, nada de acá los nombra. Lo agrega la app. */
  conNiveles: boolean;
}
export interface ClaseEnMateria {
  numero: number;
  titulo: string;
  practica?: string;
  carpeta?: string;
  /** «esencial» o «profundizar» (lib/niveles.ts). Sin nivel, se ve siempre. */
  nivel?: string;
}
export interface Materia {
  /** Id de la carrera en la que se muestra. Lo agrega la app al leerla. */
  carrera: string;
  /** Si esa carrera tiene los niveles prendidos. Lo agrega la app. */
  conNiveles: boolean;
  /**
   * Con qué id se guarda el avance: el de la carrera, o el de la base si la materia es común. Lo agrega la app.
   * Así el avance en una materia común cuenta en todas las carreras que la usan.
   */
  ambito: string;
  /** Carpeta de la materia, en el repo de la carrera o en el de su base. Lo agrega la app. */
  dir: string;
  /** La carpeta de la materia dentro de su repo (tramos/<id> o, en un repo de antes, materias/<id>). Lo agrega la app. */
  ruta: string;
  /** El archivo de la materia en su carpeta: tramo.json o, en un repo de antes, materia.json. Lo agrega la app. */
  archivo: string;
  /** Repo de GitHub donde está el material de la materia (owner/nombre), si se sabe. Lo agrega la app. */
  repo?: string;
  /** Si es común: la base de donde sale. Lo agrega la app. */
  comun?: { id: string; titulo: string; repo: string };
  id: string;
  titulo: string;
  version: string;
  objetivo: string;
  /** Otro párrafo debajo del objetivo. Solo llega con los niveles prendidos (tools/niveles.mjs). */
  objetivo_con_niveles?: string;
  contenidos?: string[];
  horas?: number;
  proyecto?: string;
  /** Otro párrafo debajo del proyecto, y otro debajo de la evaluación. Solo llegan con los niveles prendidos. */
  proyecto_con_niveles?: string;
  evaluacion_sin_ia?: string;
  evaluacion_sin_ia_con_niveles?: string;
  /** Las tres preguntas (docs/formato.md): qué conviene saber antes, qué vas a entender y qué podés construir. */
  saber_antes?: string[];
  entender?: string[];
  construir?: TresPreguntas["construir"];
  /** Para evaluarse uno mismo: examinador, lista de casillas y verdadero o falso, en una carpeta de la materia. */
  evaluacion?: EvaluacionDeMateria;
  clases: ClaseEnMateria[];
  /** Las unidades: cada desafío dice qué clases del plan cubre. Sin carpeta, está planificado. */
  desafios?: DesafioEnMateria[];
}
/** Una correlativa de un tramo o de una clase, para armar «Qué conviene saber antes» si no está escrito. */
import type { Correlativa } from "./saber-antes";
export type { Correlativa };
/** Las tres preguntas de un tramo o una clase, todas opcionales. */
export interface TresPreguntas {
  saber_antes?: string[];
  entender?: string[];
  construir?: { que: string; comprobar: string };
}
export interface EvaluacionDeMateria {
  carpeta: string;
  examinador?: string;
  lista?: string;
  /** Qué pedía en cada versión (versiones.ts). */
  lista_posiciones?: Posiciones;
  /** Los criterios esenciales de la lista, desde 1. Si falta, todos. */
  esenciales?: number[];
  /** La revisión de cada criterio de la lista que cambió de significado, por su número. Si falta, es la 1. */
  lista_revisiones?: Record<string, number>;
  casos?: { archivo: string; pares: { caso: string; variante: string; consigna_incierta?: string[] }[] };
  verdadero_falso?: { archivo: string; por_criterio?: number; aprueba?: number; minimo_por_criterio?: number; criterios?: { prefijo: string; nombre: string; clases?: number[]; revision?: number }[] };
  /** El tramo: los números de las clases que cubre la evaluación. Si falta, la materia entera. */
  clases?: number[];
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
  /** Los números de los que son para profundizar, desde 1. Solo llegan con los niveles prendidos. */
  objetivos_para_profundizar?: number[];
  minutos: number;
  /** "agente": se valida con un asistente. Si falta, con sus pruebas (docs/formato.md). */
  validacion?: "pruebas" | "agente";
  /** Los archivos de trabajo de uno que se valida con un asistente. */
  archivos?: string[];
  // De los que tienen pruebas.
  red?: boolean;
  semillas_ci?: number;
  escrita?: { rubrica: string; palabras_max: number; sin_ia: true };
  /** Carpeta en desafios/, por ejemplo 01-auditar-servidor. */
  carpeta: string;
  dir: string;
  /** Si el camino en el que se muestra tiene los niveles prendidos: sus textos pueden cambiar (tools/marcas.mjs). */
  conNiveles: boolean;
  /** El idioma en que se pidió el desafío. Los archivos sin traducción se leen en el original. */
  idioma: string;
}
export interface Recurso {
  id: string;
  titulo?: string;
  url: string;
  tipo: string;
  autor: string;
  licencia: string;
  idioma: string;
  /** Idiomas de los subtítulos del video. */
  subtitulos?: string[];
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
  saber_antes?: string[];
  entender?: string[];
  construir?: TresPreguntas["construir"];
  requiere?: string[];
  minutos: number;
  bibliografia?: Obra[];
  pasos: Paso[];
  dir: string;
  /** El idioma en que se pidió la clase. Los archivos sin traducción se leen en el original. */
  idioma: string;
}
export interface Pregunta {
  id: string;
  tipo: "opcion" | "abierta";
  enunciado: string;
  explicacion: string;
  opciones?: string[];
  correcta?: number;
  respuesta_modelo?: string;
  /** En la prueba de un tramo con los niveles prendidos: la clase que pregunta (tools/niveles.mjs). */
  clase?: number;
}

// --- Idiomas

/** Los idiomas del sitio: los de todas las carreras, con el del original primero. Lo arma astro.config.mjs. */
export const idiomas = (): string[] => JSON.parse(process.env.GUFA_IDIOMAS ?? '["es"]');
export const original = () => idiomas()[0];
/** El prefijo de las rutas: "" en el original, "/en" en inglés. */
export const prefijo = (idioma: string) => (idioma === original() ? "" : `/${idioma}`);
/** El parámetro [...idioma] de las páginas: undefined en el original, así sus rutas no cambian. */
export const parametroIdioma = (idioma: string) => (idioma === original() ? undefined : idioma);
export const nombreDeIdioma = (codigo: string, en: string): string => nombreIdioma(codigo, en);
/** Los idiomas de una carrera: los de su carrera.json, o es y en. */
export const idiomasDeCarrera = (c: Carrera): string[] => idiomasDe(c);

/** Un JSON en un idioma: el original con los textos de su traducción encima, si la hay. */
export function leerEn<T>(ruta: string, idioma: string): T {
  const datos = leerJson<T>(ruta);
  if (idioma === original()) return datos;
  const trad = rutaTraduccion(ruta, idioma);
  return existsSync(trad) ? (aplicar(tipoJson(ruta), datos, leerJson(trad)) as T) : datos;
}

/** En qué idioma se va a leer un archivo pedido en idioma: el pedido si tiene traducción, si no el original. */
export const idiomaDeArchivo = (dir: string, archivo: string, idioma: string) =>
  idioma !== original() && existsSync(join(dir, rutaTraduccion(archivo, idioma))) ? idioma : original();

export type Cobertura = "completa" | "parcial" | "ninguna";
export interface EstadoTraduccion {
  cobertura: Cobertura;
  /** Algún original cambió después de traducirlo. */
  desactualizada: boolean;
}

/** Cuánto de una lista de archivos está traducido a un idioma. En el original, todo. */
export function estadoTraduccion(dir: string, archivos: string[], idioma: string): EstadoTraduccion {
  if (idioma === original()) return { cobertura: "completa", desactualizada: false };
  const estados = archivos.map((a) => estadoArchivo(dir, a, idioma).estado);
  const faltan = estados.filter((e) => e === "falta").length;
  return {
    cobertura: faltan === 0 ? "completa" : faltan === estados.length ? "ninguna" : "parcial",
    desactualizada: estados.some((e) => e === "desactualizada" || e === "sin-huella"),
  };
}

/** Cuánto de la carrera (carrera.json e INICIO.md) está traducido. */
export const estadoCarrera = (c: Carrera, idioma: string) =>
  estadoTraduccion(c.dir, [c.archivo, "INICIO.md"].filter((a) => existsSync(join(c.dir, a))), idioma);

/** Los archivos que forman una clase, para saber cuánto está traducido. */
export const archivosDeClase = (c: Clase) => [
  "clase.json",
  ...new Set(c.pasos.flatMap((p) => ["archivo", "solucion", "plantilla"].map((k) => p[k]).filter((v): v is string => typeof v === "string"))),
];

/** En qué idiomas se puede leer una clase: cada uno con su cobertura. El original siempre está completo. */
export function idiomasDeClase(materia: Materia, c: ClaseEnMateria): { idioma: string; cobertura: Cobertura }[] {
  const base = clase(materia, c, original());
  const archivos = archivosDeClase(base);
  return idiomas()
    .map((idioma) => ({ idioma, cobertura: estadoTraduccion(base.dir, archivos, idioma).cobertura }))
    .filter((x) => x.cobertura !== "ninguna");
}

// --- Carreras y materias

/** Las bases de materias comunes configuradas, en un idioma. */
export function bases(idioma = original()): Base[] {
  return carpetasBases().map((dir) => ({ ...conReposVigentes(normalizarPlan(leerEn<Omit<Base, "dir">>(join(dir, "base.json"), idioma))), dir }));
}

/** La base de una materia común, por el repo que dice la carrera en "desde". */
function baseDe(repo: string, idioma = original()): Base {
  const b = bases(idioma).find((x) => x.repo === repo);
  if (!b) throw new Error(`no está la base ${repo}: configurala en carreras.json ("bases") o en BASES`);
  return b;
}

/** Las carreras configuradas, en el orden de carreras.json, en un idioma. */
export function carreras(idioma = original()): Carrera[] {
  return carpetas().map((dir) => {
    const archivo = planDeCamino(dir) ?? "camino.json";
    const conNiveles = prendidos(dir);
    return { ...planSegun(conReposVigentes(normalizarPlan(leerEn<Omit<Carrera, "dir" | "archivo" | "conNiveles">>(join(dir, archivo), idioma))), conNiveles), archivo, dir, conNiveles };
  });
}

export function carrera(id: string, idioma = original()): Carrera {
  const c = carreras(idioma).find((x) => x.id === id);
  if (!c) throw new Error(`no hay ninguna carrera ${id}`);
  return c;
}

const dirMateria = (m: Materia) => m.dir;

/** Dónde está una materia del plan de la carrera: en su repo o, si es común, en el de su base. */
function ubicar(c: Carrera, m: MateriaEnCarrera, idioma: string): Pick<Materia, "ambito" | "dir" | "ruta" | "archivo" | "repo" | "comun"> {
  const lugar = (repoDir: string) => {
    const ruta = `${carpetaTramos(repoDir)}/${m.id}`;
    const dir = join(repoDir, ruta);
    return { dir, ruta, archivo: archivoTramo(dir) };
  };
  if (!m.desde) return { ambito: c.id, ...lugar(c.dir), repo: c.repo };
  const b = baseDe(m.desde, idioma);
  return { ambito: b.id, ...lugar(b.dir), repo: b.repo, comun: { id: b.id, titulo: b.titulo, repo: b.repo } };
}

/** Las materias que ya tienen material, propias y comunes. Pueden no tener todavía ninguna clase armada. */
export function materias(c: Carrera, idioma = original()): Materia[] {
  return c.materias
    .map((m) => ubicar(c, m, idioma))
    .filter((u) => tieneTramo(u.dir))
    .map((u) => ({ ...tramoSegun(leerEn<Omit<Materia, "carrera" | "conNiveles" | keyof typeof u>>(join(u.dir, u.archivo), idioma), c.conNiveles), carrera: c.id, conNiveles: c.conNiveles, ...u }));
}

/**
 * Los números de las clases de un tramo que no tienen título en ese idioma. Al armar la página, lo que falta se completa con el del
 * original: esto sirve donde no conviene mezclar los dos idiomas en una oración («Seguí donde quedaste», en la página del camino).
 */
export function clasesSinTitulo(m: Materia, idioma = original()): Set<number> {
  const ruta = join(m.dir, m.archivo), propia = idioma === original() ? ruta : rutaTraduccion(ruta, idioma);
  const { clases } = existsSync(propia) ? leerJson<{ clases?: { numero: number; titulo?: string }[] | Record<string, { titulo?: string }> }>(propia) : { clases: undefined };
  // En el original es una lista; en la traducción, un objeto por número.
  const titulos = new Map(Array.isArray(clases) ? clases.map((c) => [c.numero, c.titulo]) : Object.entries(clases ?? {}).map(([n, c]) => [Number(n), c.titulo]));
  return new Set(m.clases.map((c) => c.numero).filter((n) => !titulos.get(n)?.trim()));
}

/** Las carreras que usan una materia común, en el orden de carreras.json. */
export const carrerasQueUsan = (materia: Materia, idioma = original()): Carrera[] =>
  materia.comun ? carreras(idioma).filter((c) => c.materias.some((m) => m.id === materia.id && m.desde === materia.comun!.repo)) : [];

/** Todas las materias con material de todas las carreras, para armar las páginas. */
export const todasLasMaterias = (idioma = original()): Materia[] => carreras(idioma).flatMap((c) => materias(c, idioma));

/** Cuánto de la materia (materia.json y recursos.json) está traducido. */
export function estadoMateria(materia: Materia, idioma: string): EstadoTraduccion {
  const dir = dirMateria(materia);
  return estadoTraduccion(dir, [materia.archivo, "recursos.json"].filter((a) => existsSync(join(dir, a))), idioma);
}

/** Dirección de una página de la carrera: url(c) es su inicio, url(c, "tramos", m.id) la materia. En el original. */
export const url = (carrera: string | { id: string }, ...partes: string[]) =>
  `/${[typeof carrera === "string" ? carrera : carrera.id, ...partes].join("/")}/`;

/** url() en un idioma: con el prefijo /en delante en inglés. */
export const urlEn =
  (idioma: string) =>
  (carrera: string | { id: string }, ...partes: string[]) =>
    prefijo(idioma) + url(carrera, ...partes);

/**
 * La presentación de la carrera: INICIO.md del repo (o INICIO.en.md), sin el título (la página ya lo tiene). null si no hay.
 * Es Markdown libre; los encabezados ## arman las secciones (presentación, valores y lo que la carrera quiera contar).
 */
export function inicio(c: Carrera, idioma = original()): { html: string; idioma: string } | null {
  if (!existsSync(join(c.dir, "INICIO.md"))) return null;
  const { texto, idioma: en } = leerMd(c.dir, "INICIO.md", idioma);
  return { html: marked.parse(texto.replace(/^\s*# .*\n/, ""), { async: false }), idioma: en };
}

/** Las materias del plan ordenadas para recorrerlas: por paso, del primero al último, y dentro del paso por número. */
export function enOrden<T extends { paso: number; numero?: number }>(lista: T[]): T[] {
  return lista
    .map((m, i) => ({ m, i }))
    .sort((a, b) => a.m.paso - b.m.paso || (a.m.numero ?? Infinity) - (b.m.numero ?? Infinity) || a.i - b.i)
    .map(({ m }) => m);
}

/** Las clases escritas de la carrera, en el orden del plan: la primera es por donde arrancar. */
export function clasesParaCursar(c: Carrera, idioma = original()): { id: string; materia: string; ambito: string; titulo: string; href: string }[] {
  const escritas = new Map(materias(c, idioma).map((m) => [m.id, m]));
  return enOrden(c.materias)
    .filter((m) => escritas.has(m.id))
    .flatMap((m) =>
      escritas
        .get(m.id)!
        .clases.filter((x) => x.carpeta)
        .map((x) => ({ id: `${m.id}/${numero(x)}`, materia: m.id, ambito: escritas.get(m.id)!.ambito, titulo: x.titulo, href: urlEn(idioma)(c, "tramos", m.id, numero(x)) })),
    );
}

/**
 * Link para avisar un error en el repo donde está el material (el de la carrera o, en una materia común, el de su base):
 * abre un issue nuevo con la página y la carpeta ya escritas. null si no se sabe cuál es el repo.
 */
export function linkError(c: { repo?: string }, titulo: string, pagina: string, carpeta: string): string | null {
  if (!c.repo) return null;
  const cuerpo = [`Página: ${pagina}`, `Archivo en el repo: ${carpeta}`, "", "Qué está mal y, si sabés, cómo debería ser:", ""].join("\n");
  return `https://github.com/${c.repo}/issues/new?${new URLSearchParams({ title: `Error en ${titulo}`, body: cuerpo })}`;
}

export function recursos(materia: Materia, idioma = original()): Map<string, Recurso> {
  const ruta = join(dirMateria(materia), "recursos.json");
  if (!existsSync(ruta)) return new Map();
  return new Map(leerEn<{ recursos: Recurso[] }>(ruta, idioma).recursos.map((r) => [r.id, r]));
}

export function clase(materia: Materia, c: ClaseEnMateria, idioma = original()): Clase {
  const dir = join(dirMateria(materia), "clases", c.carpeta!);
  return { ...requisitosSegun(leerEn<Omit<Clase, "dir" | "idioma">>(join(dir, "clase.json"), idioma), materia.conNiveles), dir, idioma };
}

/** Una clase de una materia del plan, leída sin abrir el materia.json (la portada la usa para su decisión antes de leer). */
export function claseDelPlan(c: Carrera, m: MateriaEnCarrera, carpeta: string, idioma = original()): Clase {
  const dir = join(ubicar(c, m, idioma).dir, "clases", carpeta);
  return { ...requisitosSegun(leerEn<Omit<Clase, "dir" | "idioma">>(join(dir, "clase.json"), idioma), c.conNiveles), dir, idioma };
}

/** Link a una carpeta de la materia en su repo (el de la carrera o el de su base), si se sabe cuál es. */
export function linkRepo(materia: Materia, ruta: string): string | null {
  return materia.repo ? `https://github.com/${materia.repo}/tree/HEAD/${materia.ruta}/${ruta}` : null;
}

export function desafio(materia: Materia, u: DesafioEnMateria, idioma = original()): Desafio {
  const dir = join(dirMateria(materia), "desafios", u.carpeta!);
  return { ...desafioSegun(leerEn<Omit<Desafio, "carpeta" | "dir" | "idioma" | "conNiveles">>(join(dir, "desafio.json"), idioma), materia.conNiveles), carpeta: u.carpeta!, dir, idioma, conNiveles: materia.conNiveles };
}

/** Los desafíos escritos, los que tienen carpeta. */
export function desafios(materia: Materia, idioma = original()): Desafio[] {
  return (materia.desafios ?? []).filter((u) => u.carpeta).map((u) => desafio(materia, u, idioma));
}

export const archivosDeDesafio = (d: Desafio) => [...new Set(["desafio.json", "consigna.md", ...(conAsistente(d) ? [...TEXTOS_ASISTENTE, ...(existsSync(join(d.dir, PREGUNTAS)) ? [PREGUNTAS] : [])] : [d.escrita!.rubrica])])];

/** Los desafíos escritos con pruebas para pasar: los que cuentan «Desafíos para practicar» y «Pasé las pruebas». */
const conPruebas = (m: Materia): DesafioEnMateria[] => (m.desafios ?? []).filter((u) => u.carpeta && !conAsistente(leerJson(join(dirMateria(m), "desafios", u.carpeta, "desafio.json"))));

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

/** Las dos cifras del desafío: "01" para <materia>/desafio-01. */
export const numeroDesafio = (d: Desafio) => d.carpeta.slice(0, 2);

/** Un Markdown en un idioma, sin el frontmatter de la traducción. Si no está traducido, el original. */
export function leerMd(dir: string, archivo: string, idioma: string): { texto: string; idioma: string } {
  const en = idiomaDeArchivo(dir, archivo, idioma);
  const ruta = join(dir, en === original() ? archivo : rutaTraduccion(archivo, en));
  return { texto: frontmatter(readFileSync(ruta, "utf8")).cuerpo, idioma: en };
}

/** Un Markdown de la evaluación o de un desafío, con las instrucciones que le tocan según los niveles y sin marcas (tools/marcas.mjs). */
function leerMdSegun(conNiveles: boolean, dir: string, archivo: string, idioma: string): { texto: string; idioma: string } {
  const { texto, idioma: en } = leerMd(dir, archivo, idioma);
  return { texto: segunNiveles(texto, conNiveles, join(dir, archivo)), idioma: en };
}

/** El HTML de un Markdown del desafío y en qué idioma quedó. Las tablas las envuelve Md.astro. */
export function htmlDesafio(d: Desafio, archivo: string): { html: string; idioma: string } {
  const { texto, idioma } = leerMdSegun(d.conNiveles, d.dir, archivo, d.idioma);
  return { html: conImagenes(marked.parse(texto, { async: false }), d.dir, archivo), idioma };
}

// El commit del contenido que se arma, por carpeta: null si no está en Git, o si está adentro de otro repo.
const commits = new Map<string, string | null>();
function commitDe(m: Materia): string | null {
  const dir = dirMateria(m);
  if (!commits.has(dir)) {
    let commit = null;
    try {
      const [prefijo, sha] = execFileSync("git", ["-C", dir, "rev-parse", "--show-prefix", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n");
      if (prefijo.replace(/\/$/, "") === m.ruta) commit = sha;
    } catch {
      // Una copia suelta: los enlaces van a la rama principal.
    }
    commits.set(dir, commit);
  }
  return commits.get(dir)!;
}

/** El archivo que abre un enlace en un idioma: si es de trabajo y tiene su par (papeles.en.txt), ese. */
function archivoEn(d: Desafio, archivo: string, idioma: string): string {
  const par = idioma === original() ? archivo : parEn(archivo, idioma);
  return d.archivos?.includes(archivo) && existsSync(join(d.dir, par)) ? par : archivo;
}

/** Los archivos de trabajo de un desafío y la dirección de la que se bajan: los de una base van una sola vez, aunque la usen varios caminos. */
const descargasDe = (m: Materia, d: Desafio) => archivosParaBajar(d.dir, d, idiomas().filter((i) => i !== original())).map((a) => ({ ...a, href: `/medios/desafios/${m.ambito}/${m.id}/${numeroDesafio(d)}/${a.nombre}` }));

/** Las de todo el sitio, por su dirección (pages/medios/desafios). */
export const descargasDeDesafios = (): Map<string, string> => new Map(todasLasMaterias().flatMap((m) => desafios(m).flatMap((d) => descargasDe(m, d).map((a): [string, string] => [a.href, a.ruta]))));

/** La descarga a la que lleva un enlace, en un idioma, si es a un archivo de trabajo. Lo que lleve atrás (?plain=1#L1) es de GitHub y se saca. */
function descarga(m: Materia, d: Desafio, relativa: string, idioma: string) {
  let nombre = relativa.split(/[?#]/)[0];
  try { nombre = decodeURIComponent(nombre); } catch { /* se busca como está escrito */ }
  // ../01-contar/datos.csv, desde la carpeta 01-contar, es datos.csv.
  nombre = posix.relative(`/${d.carpeta}`, posix.resolve(`/${d.carpeta}`, nombre));
  return descargasDe(m, d).find((a) => a.nombre === archivoEn(d, nombre, idioma));
}

/** El enlace a otro archivo del repo, en el commit del contenido armado. null si no se sabe el repo. */
function enlaceDeDesafio(m: Materia, d: Desafio, relativa: string): string | null {
  if (!m.repo) return null;
  const [, archivo, resto] = /^(?:\.\/)*([^?#]*)(.*)$/s.exec(relativa)!;
  return `https://github.com/${m.repo}/blob/${commitDe(m) ?? "HEAD"}/${unirRuta(`${m.ruta}/desafios/${d.carpeta}`, archivo)}${resto}`;
}

/** Los archivos de trabajo de un desafío, en el idioma de la página. */
export const archivosDeTrabajo = (m: Materia, d: Desafio) => (d.archivos ?? []).map((a) => {
  const baja = descarga(m, d, a, d.idioma);
  if (!baja) throw new Error(`${join(d.dir, "desafio.json")}: archivos nombra ${a}, que no está`);
  return baja;
});

/**
 * La consigna o «Para comparar» de un desafío con asistente: sin su título, que ya es el de la página, y con los demás un
 * nivel más abajo. Un enlace a otro de sus textos va a su sección; uno a un archivo de trabajo lo baja; otro relativo va al repo.
 */
export function htmlConAsistente(m: Materia, d: Desafio, archivo: "consigna.md" | "comparar.md"): { html: string; idioma: string } {
  const { html, idioma } = htmlDesafio(d, archivo);
  const secciones = new Map([["consigna.md", "#consigna"], ["validador.md", "#validar"], ["comparar.md", "#comparar"]].flatMap(([f, id]) => [f, ...idiomas().map((i) => rutaTraduccion(f, i))].map((x) => [x, id])));
  return {
    html: html
      .replace(/^\s*<h1\b[^>]*>[\s\S]*?<\/h1>\s*/, "")
      .replace(/<(\/?)h([1-6])\b/g, (_, cierre: string, nivel: string) => `<${cierre}h${Math.min(6, Number(nivel) + 1)}`)
      .replace(/<a\s([^>]*?)(?<![-\w])href=(["'])(.*?)\2([^>]*)>([\s\S]*?)<\/a>/gi, (todo, antes: string, _: string, href: string, resto: string, txt: string) => {
        if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(href)) return todo;
        const baja = descarga(m, d, href, idioma);
        if (baja) return `<a href="${baja.href}" download="${baja.nombre}" ${antes}${resto}>${txt}</a>`; // Primero: de un atributo repetido vale el primero.
        const destino = secciones.get(href.replace(/^(?:\.\/)+/, "").split("#")[0]) ?? enlaceDeDesafio(m, d, href);
        return destino === null ? txt : `<a ${antes}href="${destino}"${resto}>${txt}</a>`;
      }),
    idioma,
  };
}

/** El texto para pegar en un asistente, tal cual: el archivo sin las marcas de niveles, el frontmatter de la traducción ni el renglón vacío que lo separa. */
export function textoParaAsistente(d: Desafio) {
  const { texto, idioma } = leerMdSegun(d.conNiveles, d.dir, "validador.md", d.idioma);
  return { texto: idioma === original() ? texto : texto.replace(/^\r?\n/, ""), idioma };
}

/** Las preguntas optativas de un desafío con asistente. */
export function preguntasDeDesafio(d: Desafio): { preguntas: Pregunta[]; idioma: string } | null {
  const ruta = join(d.dir, PREGUNTAS);
  return existsSync(ruta) ? { preguntas: leerEn<{ preguntas: Pregunta[] }>(ruta, d.idioma).preguntas, idioma: idiomaDeArchivo(d.dir, PREGUNTAS, d.idioma) } : null;
}

export const numero = (c: ClaseEnMateria) => String(c.numero).padStart(2, "0");

export function texto(clase: Clase, archivo: string): string {
  return leerMd(clase.dir, archivo, clase.idioma).texto;
}

/** El HTML de un Markdown de la clase y en qué idioma quedó: el de la clase, o el original si falta la traducción. */
export function html(clase: Clase, archivo: string): { html: string; idioma: string } {
  const { texto, idioma } = leerMd(clase.dir, archivo, clase.idioma);
  return { html: conImagenes(marked.parse(texto, { async: false }), clase.dir, archivo), idioma };
}

// El Markdown de los textos de un JSON (chequeos, verdadero o falso, cápsulas), que no lleva HTML.
export { md, mdLinea } from "./datos-md.ts";

export function preguntas(clase: Clase, archivo: string): Pregunta[] {
  return sinNivel(leerEn<{ preguntas: Pregunta[] }>(join(clase.dir, archivo), clase.idioma).preguntas);
}

// --- Evaluación de la materia (evaluacion en materia.json)

const dirEvaluacion = (m: Materia) => join(dirMateria(m), m.evaluacion!.carpeta);

/** Los archivos de la evaluación, para saber cuánto está traducido. */
export const archivosDeEvaluacion = (m: Materia) =>
  m.evaluacion ? [m.evaluacion.examinador, m.evaluacion.casos?.archivo, m.evaluacion.lista, m.evaluacion.verdadero_falso?.archivo].filter((a): a is string => typeof a === "string") : [];

/** Cuánto de la evaluación está traducido. */
export const estadoEvaluacion = (m: Materia, idioma: string) => estadoTraduccion(dirEvaluacion(m), archivosDeEvaluacion(m), idioma);

/**
 * Cómo valida uno mismo su proyecto: evaluacion/validar-proyecto.md, si está en este idioma. No se declara en ningún lado ni
 * cuenta para aprobar. Sale el prompt (el primer recuadro de código) y la sección que tiene las casillas («Sin agente»), sin
 * las citas: ahí va de dónde sale. null si no hay archivo; una parte que falta, también. sinFinal: después de la última
 * casilla no hay nada más escrito, así que falta decir qué hacer con lo marcado y lo pone la página.
 */
export function validarProyecto(m: Materia, idioma = original()): { prompt: string | null; lista: string | null; sinFinal: boolean } | null {
  const archivo = "validar-proyecto.md";
  if (!m.evaluacion || !existsSync(join(dirEvaluacion(m), archivo)) || idiomaDeArchivo(dirEvaluacion(m), archivo, idioma) !== idioma) return null;
  const partes = marked.lexer(leerMdSegun(m.conNiveles, dirEvaluacion(m), archivo, idioma).texto);
  const prompt = partes.find((p) => p.type === "code");
  const casillas = partes.findIndex((p) => p.type === "list" && p.items.some((i: { task: boolean }) => i.task));
  const desde = partes.findLastIndex((p, i) => i < casillas && p.type === "heading" && p.depth <= 2) + 1;
  const hasta = partes.findIndex((p, i) => i > casillas && p.type === "heading" && p.depth <= 2);
  const seccion = partes.slice(desde, hasta < 0 ? undefined : hasta).filter((p) => p.type !== "blockquote");
  const sinFinal = seccion.findLast((p) => p.type !== "space")?.type === "list";
  const enlazar = (href: string) => (m.repo ? `https://github.com/${m.repo}/blob/HEAD/${unirRuta(`${m.ruta}/${m.evaluacion!.carpeta}`, href)}` : null);
  return {
    prompt: prompt?.type === "code" ? prompt.text : null,
    lista: casillas < 0 ? null : prepararLista(marked.parser(seccion), enlazar).html,
    sinFinal,
  };
}

/** El texto del examinador, para copiar y pegar en un chat: el Markdown sin el frontmatter ni las marcas de niveles. null si no hay. */
export function examinador(m: Materia, idioma = original()): { texto: string; idioma: string } | null {
  if (!m.evaluacion?.examinador) return null;
  const { texto, idioma: en } = leerMdSegun(m.conNiveles, dirEvaluacion(m), m.evaluacion.examinador, idioma);
  return { texto: texto.trim(), idioma: en };
}

/**
 * La lista de casillas como HTML con checkboxes (ver prepararLista). Un link al examinador lleva a su cuadro en la misma
 * página; otro link relativo, al archivo en el repo de la materia (o queda como texto si no se sabe el repo).
 * Con opciones, cada casilla lleva su campo para la frase y los criterios esenciales, su marca (las secciones salen del
 * original, que es el que manda la estructura).
 */
export function listaDeCasillas(
  m: Materia,
  idioma = original(),
  opciones: { rotuloFrase?: (i: number) => string; marcaEsencial?: string; quitarMarca?: string[] } = {},
): { html: string; idioma: string; casillas: number } | null {
  const ev = m.evaluacion;
  if (!ev?.lista) return null;
  const { texto, idioma: en } = leerMdSegun(m.conNiveles, dirEvaluacion(m), ev.lista, idioma);
  const examinadores = ev.examinador ? [ev.examinador, ...idiomas().map((i) => rutaTraduccion(ev.examinador!, i))] : [];
  const carpeta = `${m.ruta}/${ev.carpeta}`;
  const { criterios, esenciales } = estructuraEvaluacion(m);
  const prep: OpcionesLista = {
    rotuloFrase: opciones.rotuloFrase,
    esenciales: opciones.marcaEsencial ? { secciones: esenciales.map((i) => criterios[i].seccion), marca: opciones.marcaEsencial, quitar: opciones.quitarMarca ?? [] } : undefined,
  };
  const { html, casillas } = prepararLista(
    marked.parse(sinIds(texto), { async: false }),
    (href) => {
      if (examinadores.includes(href.split("#")[0])) return "#examinador";
      if (esReadme(href.split("#")[0])) return "#regla";
      if (ev.casos && [ev.casos.archivo, ...idiomas().map((i) => rutaTraduccion(ev.casos!.archivo, i))].includes(href.split("#")[0])) return "#casos";
      return m.repo ? `https://github.com/${m.repo}/blob/HEAD/${unirRuta(carpeta, href)}` : null;
    },
    prep,
  );
  return { html, idioma: en, casillas };
}

/** El README de la carpeta de la evaluación (o su traducción): explica la regla, que la página de la evaluación ya dice. */
const esReadme = (archivo: string) => /^(?:\.\/)?README(?:\.[a-z]{2})?\.md$/i.test(archivo);

/** Los criterios de la lista (del original) y cuáles son esenciales, por su posición desde 0. Sin lista, vacío. */
export function estructuraEvaluacion(m: Materia): { criterios: { titulo: string; seccion: number; logrado: number[]; destacado: number[] }[]; esenciales: number[] } {
  const ev = m.evaluacion;
  if (!ev?.lista) return { criterios: [], esenciales: [] };
  const { criterios } = estructuraDeLista(leerMdSegun(m.conNiveles, dirEvaluacion(m), ev.lista, original()).texto);
  const esenciales = ev.esenciales ? ev.esenciales.map((n) => n - 1).filter((i) => i < criterios.length) : criterios.map((_, i) => i);
  return { criterios, esenciales };
}

/**
 * Los títulos de los criterios de la lista en un idioma, sin el «## 1.» y sin una marca « · esencial» escrita a mano
 * (quitar: esas palabras en cada idioma). Si la traducción no tiene los mismos criterios, los del original.
 */
export function titulosDeCriterios(m: Materia, idioma: string, quitar: string[] = []): string[] {
  const ev = m.evaluacion;
  if (!ev?.lista) return [];
  const { criterios } = estructuraEvaluacion(m);
  const traducidos = estructuraDeLista(leerMdSegun(m.conNiveles, dirEvaluacion(m), ev.lista, idioma).texto).criterios;
  const fuente = traducidos.length === criterios.length ? traducidos : criterios;
  const palabras = quitar.map((q) => q.toLocaleLowerCase());
  return fuente.map((c: { titulo: string }) => {
    const m2 = /^(.*?)\s*·\s*([^·]+?)\s*$/.exec(c.titulo);
    const limpio = m2 && palabras.includes(m2[2].toLocaleLowerCase()) ? m2[1] : c.titulo;
    return limpio.replace(/[*_`]/g, "").trim();
  });
}

export type BloqueCasos =
  | { tipo: "md"; html: string }
  | { tipo: "caso"; id: string; titulo: string; enunciado: string; preguntas: number; comparar: string; consigna?: string; variante?: string; de?: string };

/**
 * Los casos en un idioma, en el orden del archivo: lo que no es un caso, como HTML, y cada caso con su enunciado (con las
 * preguntas), cuántas preguntas tiene y «Para comparar», también como HTML. variante dice cuál es la variante de un caso;
 * de, de qué caso es variante; consigna, la huella de su texto original, la misma en todos los idiomas (falta si la traducción está atrasada). null si la materia no tiene casos.
 */
export function casosDeMateria(m: Materia, idioma = original()): { bloques: BloqueCasos[]; idioma: string } | null {
  const ev = m.evaluacion;
  if (!ev?.casos) return null;
  const { texto, idioma: en } = leerMdSegun(m.conNiveles, dirEvaluacion(m), ev.casos.archivo, idioma);
  const ids = ev.casos.pares.flatMap((p) => [p.caso, p.variante]);
  const carpeta = `${m.ruta}/${ev.carpeta}`;
  const propios = [ev.casos.archivo, ...idiomas().map((i) => rutaTraduccion(ev.casos!.archivo, i))];
  const listas = ev.lista ? [ev.lista, ...idiomas().map((i) => rutaTraduccion(ev.lista!, i))] : [];
  const examinadores = ev.examinador ? [ev.examinador, ...idiomas().map((i) => rutaTraduccion(ev.examinador!, i))] : [];
  // Los links relativos van a la sección de la página o al repo, como en la lista.
  const html = (md: string) =>
    (marked.parse(md, { async: false }) as string)
      .replace(/<(\/?)h([1-6])\b/g, (_, cierre: string, nivel: string) => `<${cierre}h${Math.min(6, Number(nivel) + 2)}`)
      .replace(/<a href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g, (todo, href: string, resto: string, txt: string) => {
        if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(href)) return todo;
        const archivo = href.split("#")[0];
        const destino = esReadme(archivo) ? "#regla" : examinadores.includes(archivo) ? "#examinador" : listas.includes(archivo) ? "#lista-cotejo" : propios.includes(archivo) ? "#casos" : m.repo ? `https://github.com/${m.repo}/blob/HEAD/${unirRuta(carpeta, href)}` : null;
        return destino === null ? txt : `<a href="${destino}"${resto}>${txt}</a>`;
      });
  // Con la traducción atrasada no se sabe si muestra el mismo texto: va sin huella.
  const mismoTexto = en === original() || estadoArchivo(dirEvaluacion(m), ev.casos.archivo, en).estado === "al-dia";
  const originales = new Map(!mismoTexto ? [] : partesDeCasos(leerMdSegun(m.conNiveles, dirEvaluacion(m), ev.casos.archivo, original()).texto, ids).flatMap((b: any) => (b.tipo === "caso" ? [[b.id, huellaDeCaso(b)]] : [])));
  const bloques: BloqueCasos[] = partesDeCasos(texto, ids).map((b: any) => {
    if (b.tipo === "md") return { tipo: "md", html: html(b.md.replace(/^#\s+.*\n?/, "")) };
    const par = ev.casos!.pares.find((p) => p.caso === b.id || p.variante === b.id)!;
    return {
      tipo: "caso",
      id: b.id,
      titulo: b.titulo,
      enunciado: html(b.enunciado),
      preguntas: b.preguntas,
      comparar: html(b.comparar),
      consigna: originales.get(b.id),
      ...(par.caso === b.id ? { variante: par.variante } : { de: par.caso }),
    };
  });
  return { bloques: bloques.filter((b) => b.tipo === "caso" || b.html.trim()), idioma: en };
}

/** Los números de los desafíos con pruebas de una materia (los que tienen carpeta). */
export const numerosDeDesafios = (m: Materia) => conPruebas(m).map((d) => d.numero);

/** Lo que pide la materia para darla por aprobada para vos (ver aprobacion.ts). undefined si no tiene evaluación. */
export function reglaEvaluacion(m: Materia): ReglaEvaluacion | undefined {
  const ev = m.evaluacion;
  if (!ev) return undefined;
  const { criterios, esenciales } = estructuraEvaluacion(m);
  return {
    verdaderoFalso: !!ev.verdadero_falso,
    pares: ev.casos?.pares ?? [],
    criterios: criterios.map(({ logrado, destacado }) => ({ logrado, destacado })),
    esenciales,
    ...(tramoDe(m) ? { clases: tramoDe(m) } : { todas: m.clases.map((c) => c.numero) }),
    ...(coberturaDe(m).listaFuera.length ? { fuera: coberturaDe(m).listaFuera } : {}),
    ...(ev.lista_posiciones ? { posiciones: posicionesPara(ev.lista_posiciones, exigeClases(m.ambito, m.id)) } : {}),
  };
}

/** Qué mide hoy la prueba, para guardarlo en cada intento (medida.ts). undefined si no tiene. */
export function loQueMideLaPrueba(m: Materia) {
  const vf = m.evaluacion?.verdadero_falso;
  return vf && medidaDePrueba(vf, leerJson<{ preguntas: Pregunta[] }>(join(dirEvaluacion(m), vf.archivo)).preguntas, m.clases, m.conNiveles);
}

/** Lo mismo de la lista, como va en el id del intento. */
export function loQueMideLaLista(m: Materia): string | undefined {
  const { criterios } = estructuraEvaluacion(m);
  return criterios.length ? textoDeMedida(medidaDeLista(m.evaluacion!, criterios.length, m.clases, m.conNiveles)) : undefined;
}

/** Si la materia tiene alguna clase publicada (con carpeta). */
export const tieneClases = (m: Materia) => m.clases.some((c) => c.carpeta);

/**
 * Qué de la evaluación ya se enseñó (ver cobertura.ts), con los nombres de lo que queda afuera en el idioma de la página.
 * Sin evaluación, «completa».
 */
export function coberturaDe(m: Materia, idioma = original()): Cobertura {
  const ev = m.evaluacion;
  const plan = m.clases.map((c) => c.numero);
  const publicadas = m.clases.filter((c) => c.carpeta).map((c) => c.numero);
  if (!ev) return cobertura({ plan, publicadas, vf: [], lista: [] });
  const vfOriginal = verdaderoFalso(m);
  const lista = estructuraEvaluacion(m).criterios.map((c) => c.titulo);
  const c = cobertura({ plan, publicadas, tramo: ev.clases, vf: vfOriginal?.criterios ?? [], lista });
  if (c.modo !== "parcial" || idioma === original()) return c;
  // Los nombres, traducidos: los de la prueba por prefijo y los de la lista por posición.
  const vf = verdaderoFalso(m, idioma);
  const titulos = titulosDeCriterios(m, idioma);
  const deLaPrueba = new Set((vfOriginal?.criterios ?? []).filter((x) => c.vfFuera.includes(x.prefijo)).map((x) => nombreNormal(x.nombre)));
  const nombres = [
    ...c.vfFuera.map((p) => vf?.criterios.find((x) => x.prefijo === p)?.nombre ?? p),
    ...c.listaFuera.filter((i) => !deLaPrueba.has(nombreNormal(lista[i]))).map((i) => nombreLimpio(titulos[i] ?? lista[i])),
  ];
  return { ...c, nombresFuera: [...new Set(nombres)] };
}

/**
 * Las clases que cubre la evaluación (evaluacion.clases), en orden. undefined si cubre la materia entera: sin clases o con
 * todas las del plan. Un tramo que las tiene que decir siempre (evaluaciones-historicas.json) las lleva aunque sean todas.
 */
export function tramoDe(m: Materia): number[] | undefined {
  const clases = m.evaluacion?.clases;
  if (!clases?.length) return undefined;
  const tramo = [...new Set(clases)].sort((a, b) => a - b);
  return !exigeClases(m.ambito, m.id) && m.clases.every((x) => tramo.includes(x.numero)) ? undefined : tramo;
}

export interface VerdaderoFalso {
  preguntas: Pregunta[];
  /** En qué idioma quedaron las afirmaciones. */
  idioma: string;
  porCriterio: number;
  /** clases: los números de las clases que repasar si el criterio queda flojo. */
  criterios: { prefijo: string; nombre: string; clases: number[] }[];
  total: number;
  /** El requisito para aprobar (ver tools/verdadero-falso.mjs): el total y el mínimo en cada criterio. */
  aprueba: number;
  minimoPorCriterio: number;
}

/** El banco de verdadero o falso en un idioma, con las reglas del intento. null si la materia no tiene. */
export function verdaderoFalso(m: Materia, idioma = original()): VerdaderoFalso | null {
  const vf = m.evaluacion?.verdadero_falso;
  if (!vf) return null;
  const dir = dirEvaluacion(m);
  const banco = leerEn<{ preguntas: Pregunta[] }>(join(dir, vf.archivo), idioma).preguntas;
  // El validador ya lo dice antes de armar; esto es para que nunca salga una prueba que deje afuera algo esencial.
  const faltas: string[] = m.conNiveles ? erroresDeCobertura(banco, vf, m) : [];
  if (faltas.length) throw new Error(`No se puede armar la prueba de ${m.id} con los niveles prendidos: ${faltas.join("; ")}`);
  const preguntas: Pregunta[] = preguntasSegun(banco, m.conNiveles, m.clases);
  return { preguntas, idioma: idiomaDeArchivo(dir, vf.archivo, idioma), ...reglas(vf, preguntas) };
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

// --- Avance (página Mi avance)

/**
 * Cada clase publicada de todas las carreras, una vez: con qué ámbito y id se guarda su avance y, si es de una materia
 * común, la carrera donde se guardaba antes (para pasar las claves viejas del navegador; ver claveLocal en local.ts).
 */
export function catalogoAvance(idioma = original()): { ambito: string; clase: string; antes?: string }[] {
  const vistas = new Map<string, { ambito: string; clase: string; antes?: string }>();
  for (const c of carreras(idioma))
    for (const m of materias(c, idioma))
      for (const x of m.clases.filter((x) => x.carpeta)) {
        const id = `${m.id}/${numero(x)}`;
        if (vistas.has(`${m.ambito} ${id}`)) continue;
        vistas.set(`${m.ambito} ${id}`, { ambito: m.ambito, clase: id, ...(m.ambito !== c.id ? { antes: c.id } : {}) });
      }
  return [...vistas.values()];
}

/**
 * Cada materia con evaluación o con desafíos escritos de todas las carreras, una vez: con qué ámbito se guarda y su id.
 */
export function catalogoEvaluaciones(idioma = original()): { ambito: string; materia: string }[] {
  const vistas = new Map<string, { ambito: string; materia: string }>();
  for (const c of carreras(idioma))
    for (const m of materias(c, idioma))
      if ((m.evaluacion || numerosDeDesafios(m).length) && !vistas.has(`${m.ambito} ${m.id}`)) vistas.set(`${m.ambito} ${m.id}`, { ambito: m.ambito, materia: m.id });
  return [...vistas.values()];
}

/** Lo que Mi avance necesita de una materia para la cola de repaso y para lo demostrado por criterio (ver repaso.ts). */
export interface MateriaParaRepaso {
  ambito: string;
  materia: string;
  titulo: string;
  href: string;
  /** La página de su evaluación (casos, lista y la regla). */
  evaluarte: string;
  /**
   * Si tiene verdadero o falso: su página, el mínimo por criterio (para saber qué criterios quedaron flojos) y sus
   * criterios, con las clases que repasar si quedan flojos (las de materia.json, con enlace si ya están escritas).
   */
  vf?: { href: string; minimoPorCriterio: number; criterios: { prefijo: string; nombre: string; repasar: { texto: string; href?: string }[] }[] };
  /** Si tiene casos: los títulos de los criterios de la lista y los casos, en orden. */
  casos?: { criterios: string[]; ids: string[] };
  regla?: ReglaEvaluacion;
  /** Sus desafíos con pruebas. */
  desafios: { numero: number; titulo: string; href: string }[];
}

/**
 * Cada materia con evaluación o con desafíos escritos de todas las carreras, una vez, con sus criterios y sus enlaces (los
 * de la primera carrera que la tiene). quitar: las marcas de «esencial» que se sacan de los títulos de los criterios;
 * textoClase: cómo se nombra una clase que repasar («la clase 1, «…»»).
 */
export function catalogoRepaso(idioma = original(), quitar: string[] = [], textoClase: (n: number, titulo: string) => string = (n, titulo) => `${n}. ${titulo}`): MateriaParaRepaso[] {
  const vistas = new Map<string, MateriaParaRepaso>();
  for (const c of carreras(idioma))
    for (const m of materias(c, idioma)) {
      const escritos = conPruebas(m);
      if ((!m.evaluacion && !escritos.length) || vistas.has(`${m.ambito} ${m.id}`)) continue;
      const url = urlEn(idioma);
      const vf = verdaderoFalso(m, idioma);
      const regla = reglaEvaluacion(m);
      vistas.set(`${m.ambito} ${m.id}`, {
        ambito: m.ambito,
        materia: m.id,
        titulo: m.titulo,
        href: url(c, "tramos", m.id),
        evaluarte: url(c, "tramos", m.id, "evaluarte"),
        ...(vf
          ? {
              vf: {
                href: url(c, "tramos", m.id, "evaluacion"),
                minimoPorCriterio: vf.minimoPorCriterio,
                criterios: vf.criterios.map(({ prefijo, nombre, clases }) => ({
                  prefijo,
                  nombre,
                  repasar: clases.flatMap((n) => {
                    const x = m.clases.find((k) => k.numero === n);
                    return x ? [{ texto: textoClase(n, x.titulo), ...(x.carpeta ? { href: url(c, "tramos", m.id, numero(x)) } : {}) }] : [];
                  }),
                })),
              },
            }
          : {}),
        ...(regla?.pares.length ? { casos: { criterios: titulosDeCriterios(m, idioma, quitar), ids: regla.pares.flatMap((p) => [p.caso, p.variante]) } } : {}),
        ...(regla ? { regla } : {}),
        desafios: escritos.map((d) => ({ numero: d.numero, titulo: d.titulo, href: url(c, "tramos", m.id, "desafios", String(d.numero).padStart(2, "0")) })),
      });
    }
  return [...vistas.values()];
}

/** El plan de una carrera con lo que hace falta para calcular el avance de cada materia en el navegador (ver avance.ts). */
export function planConAvance(c: Carrera, idioma = original()): import("./avance").MateriaDelPlan[] {
  const escritas = new Map(materias(c, idioma).map((m) => [m.id, m]));
  const ids = new Set(c.materias.map((m) => m.id));
  return enOrden(c.materias).map((m) => {
    const e = escritas.get(m.id);
    return {
      id: m.id,
      titulo: m.titulo,
      paso: m.paso,
      requiere: m.requiere.filter((r) => ids.has(r) && r !== m.id),
      href: urlEn(idioma)(c, ...(e ? ["tramos", m.id] : ["correlatividades"])) + (e ? "" : `#materia-${m.id}`),
      ambito: e?.ambito,
      clasesEnPrograma: e?.clases.length ?? 0,
      clases: e ? e.clases.filter((x) => x.carpeta).map((x) => ({ id: `${m.id}/${numero(x)}`, numero: x.numero, pasos: clase(e, x, idioma).pasos.length, titulo: x.titulo })) : [],
      ...(e?.clases.some(esProfunda) ? { profundizar: e.clases.filter(esProfunda).map((x) => x.numero) } : {}),
      ...(c.conNiveles ? { conNiveles: true as const } : {}),
      ...(m.con_niveles ? { noFrena: true as const } : {}),
      ...(e && reglaEvaluacion(e) ? { evaluacion: reglaEvaluacion(e) } : {}),
      ...anterioresDe(c.id, m.id),
      ...(e ? terminadosAntes(c, e) : {}),
      ...(e && numerosDeDesafios(e).length ? { desafios: numerosDeDesafios(e) } : {}),
    };
  });
}

/** Lo que pedía un tramo en un camino antes de que se ampliara su evaluación (combinada.ts). */
const anterioresDe = (camino: string, tramo: string): { anteriores?: import("./combinada").ProgramaHistorico[] } => {
  const anteriores = programasHistoricos(camino, tramo);
  return anteriores ? { anteriores } : {};
};

/** Qué pasos pide cada clase publicada, resumidos: "<ámbito>/<clase>" → planDe. Lo sirve /medios/planes.json (clase-suya.ts, confirmarPlan). */
export const planesPublicados = (): Record<string, string> =>
  Object.fromEntries(todasLasMaterias().flatMap((m) => m.clases.filter((c) => c.carpeta).map((c) => { const suya = clase(m, c); return [`${m.ambito}/${suya.id}`, planDe(suya.pasos.map((p) => p.id))]; })));

/** Los pasos que se sumaron a cada clase después de publicarla (clase-terminada.ts), como los lee clase-suya.ts. */
export const ampliadas: Record<string, import("./clase-terminada").Ampliacion[]> = clasesAmpliadas();

/**
 * Lo que pedía un tramo en un camino antes de cada cambio publicado, si no tenía evaluación (terminado.ts), y cada vez que se apagaron los
 * niveles, también si tenía una de solo algunas clases (reversiones.ts).
 */
const terminadosAntes = (c: Carrera, m: Materia): { terminados?: import("./terminado").TerminadoHistorico[]; revertidas?: import("./reversiones").Reversion[] } => {
  const { terminados: alApagar, revertidas } = loRevertido(c.id, m.id), terminados = [...(terminadosHistoricos(c.id, m.id) ?? []), ...alApagar];
  return { ...(terminados.length ? { terminados } : {}), ...(revertidas.length ? { revertidas } : {}) };
};

/**
 * Para la página de una clase y las de la evaluación: los caminos que aprueban su tramo al terminar las clases que piden, y lo que
 * pide cada uno (terminado.ts). También los que además piden una evaluación que cubre solo algunas, o la pidieron antes, con
 * esa evaluación (combinada.ts). conTodas: también los que piden una que cubre el tramo entero, para que
 * Evaluarte lea la marca de quien aprobó cuando cubría menos.
 */
export function terminadosDe(materia: Materia, conTodas = false): import("./evaluacion-en-pagina").TramoDelCamino[] {
  return carreras().flatMap((c) => {
    const m = materias(c).find((x) => x.id === materia.id && x.ambito === materia.ambito);
    if (!m) return [];
    const regla = reglaEvaluacion(m), anteriores = anterioresDe(c.id, m.id), conRegla = usaEvaluacion(regla);
    if (conRegla && !conTodas && !regla.clases?.length && !anteriores.anteriores) return [];
    return [{ camino: c.id, id: m.id, ambito: m.ambito, clasesEnPrograma: m.clases.length, clases: m.clases.filter((x) => x.carpeta).map((x) => ({ id: `${m.id}/${numero(x)}`, numero: x.numero, pasos: clase(m, x).pasos.length })), ...(m.clases.some(esProfunda) ? { profundizar: m.clases.filter(esProfunda).map((x) => x.numero) } : {}), ...(conRegla ? { evaluacion: regla, ...anteriores } : {}), ...terminadosAntes(c, m) }];
  });
}

/**
 * Las correlativas de un tramo (ids del plan del camino), para «Qué conviene saber antes» si no está escrito: su título,
 * su página si tiene material y su «qué vas a entender» si lo escribe.
 */
export function correlativasDeTramo(materia: Materia, requiere: string[], idioma = original()): Correlativa[] {
  const c = carreras(idioma).find((x) => x.id === materia.carrera);
  if (!c) return [];
  const conMaterial = materias(c, idioma);
  return requiere.flatMap((id) => {
    const delPlan = c.materias.find((m) => m.id === id);
    if (!delPlan) return [];
    const m = conMaterial.find((x) => x.id === id);
    return [{ titulo: m?.titulo ?? delPlan.titulo, href: m ? urlEn(idioma)(c, "tramos", id) : undefined, entender: m?.entender }];
  });
}

/** Las correlativas de una clase («<tramo>/<número>», de clase.json → requiere), como las de un tramo. */
export function correlativasDeClase(materia: Materia, requiere: string[], idioma = original()): Correlativa[] {
  const c = carreras(idioma).find((x) => x.id === materia.carrera);
  if (!c) return [];
  const conMaterial = materias(c, idioma);
  return requiere.flatMap((id) => {
    const [mid, n] = id.split("/");
    const m = conMaterial.find((x) => x.id === mid);
    const cl = m?.clases.find((x) => x.numero === Number(n));
    if (!m || !cl) return [];
    if (!cl.carpeta) return [{ titulo: cl.titulo }];
    const leida = clase(m, cl, idioma);
    return [{ titulo: leida.titulo, href: urlEn(idioma)(c, "tramos", mid, numero(cl)), entender: leida.entender }];
  });
}
