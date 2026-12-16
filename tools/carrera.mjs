// Dónde están los repos de las carreras y los de las materias comunes (las bases). Lo usan el validador, el sitio y el
// build de Docker. La lista sale de carreras.json, en la raíz de este repo: "carreras" y "bases". CARRERAS_JSON usa otro
// archivo con la misma forma (lo usa la prueba de sumar una carrera, tools/fixtures/sumar-carrera/). Tres variables
// reemplazan la lista por carpetas sueltas:
//   CARRERAS     varias carpetas de carreras separadas por comas
//   CONTENT_DIR  una sola carpeta de carrera (la forma de siempre, la usan los tests con tools/ejemplo)
//   BASES        las carpetas de las bases separadas por comas (vacía: ninguna). Si no está, las de carreras.json.
//   CAPSULAS     las carpetas de los cursos en cápsulas separadas por comas (vacía: ninguno). Si no está, los de carreras.json
//                (o ninguno, si están CARRERAS o CONTENT_DIR).
// Los dir de carreras.json se toman desde la carpeta de ese archivo (la raíz de este repo, para el de siempre); las rutas
// de las variables, desde la raíz de este repo.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** El archivo con la lista: CARRERAS_JSON (desde la raíz de este repo) o carreras.json. */
export const archivoConfig = (env = process.env) => resolve(raiz, env.CARRERAS_JSON || "carreras.json");

const leerConfig = (archivo) => {
  const config = JSON.parse(readFileSync(archivo, "utf8"));
  const desde = dirname(archivo);
  const repoADir = ({ repo, dir, rama }) => ({ repo, rama: rama ?? "main", dir: resolve(desde, dir ?? join("..", basename(repo))) });
  return { carreras: (config.carreras ?? []).map(repoADir), bases: (config.bases ?? []).map(repoADir), capsulas: (config.capsulas ?? []).map(repoADir) };
};

/** Lo que dice carreras.json en "carreras": [{ repo, dir, rama }], con dir absoluto. */
export function configuradas(archivo = archivoConfig()) {
  return leerConfig(archivo).carreras;
}

/** Lo que dice carreras.json en "bases", los repos de materias comunes: [{ repo, dir, rama }], con dir absoluto. */
export function basesConfiguradas(archivo = archivoConfig()) {
  return leerConfig(archivo).bases;
}

/** Lo que dice carreras.json en "capsulas", los cursos en cápsulas: [{ repo, dir, rama }], con dir absoluto. */
export function capsulasConfiguradas(archivo = archivoConfig()) {
  return leerConfig(archivo).capsulas;
}

const carpetas = (lista) => lista.split(",").map((d) => d.trim()).filter(Boolean).map((d) => ({ dir: resolve(raiz, d) }));

/** Las carreras a leer: [{ dir, repo? }]. repo solo está cuando la carpeta sale de carreras.json. */
export function carreras(env = process.env) {
  const lista = env.CARRERAS || env.CONTENT_DIR;
  if (lista) return carpetas(lista);
  return configuradas(archivoConfig(env));
}

/** Las bases a leer: [{ dir, repo? }]. BASES, aunque esté vacía, reemplaza a las de carreras.json. */
export function bases(env = process.env) {
  if (env.BASES !== undefined) return carpetas(env.BASES);
  return basesConfiguradas(archivoConfig(env));
}

/**
 * Los cursos en cápsulas a leer: [{ dir, repo? }]. CAPSULAS, aunque esté vacía, reemplaza a los de carreras.json. Con
 * carreras sueltas (CARRERAS o CONTENT_DIR) y sin CAPSULAS no hay ninguno: se está probando otra cosa.
 */
export function capsulas(env = process.env) {
  if (env.CAPSULAS !== undefined) return carpetas(env.CAPSULAS);
  if (env.CARRERAS || env.CONTENT_DIR) return [];
  return capsulasConfiguradas(archivoConfig(env));
}

/** null si en dir hay un curso en cápsulas; si no, qué hacer para tenerlo. */
export function faltaCapsulas(dir, repo) {
  if (existsSync(join(dir, "capsulas.json"))) return null;
  return [
    `no encuentro el curso en cápsulas: falta ${join(dir, "capsulas.json")}.`,
    ...(repo ? ["Cloná el repo del curso:", `  git clone https://github.com/${repo} ${dir}`] : []),
    "Los cursos en cápsulas se configuran en carreras.json (\"capsulas\"); para usar otra carpeta, indicala con CAPSULAS.",
  ].join("\n");
}

/** Ids que no puede usar una carrera: las direcciones de la app. */
export const RESERVADAS = ["api", "entrar", "cuenta", "acerca", "materias", "correlatividades", "_astro", "medios", "capsulas"];

/** null si en dir hay una carrera; si no, qué hacer para tenerla. */
export function faltaCarrera(dir, repo) {
  if (existsSync(join(dir, "carrera.json"))) return null;
  if (existsSync(join(dir, "base.json"))) return `${dir} tiene materias comunes (base.json), no una carrera: va en "bases" de carreras.json o en BASES.`;
  return [
    `no encuentro la carrera: falta ${join(dir, "carrera.json")}.`,
    ...(repo
      ? ["Cloná el repo de la carrera:", `  git clone https://github.com/${repo} ${dir}`]
      : []),
    "Las carreras se configuran en carreras.json; para usar otra carpeta, indicala con CONTENT_DIR o CARRERAS.",
  ].join("\n");
}

/** null si en dir hay una base de materias comunes; si no, qué hacer para tenerla. */
export function faltaBase(dir, repo) {
  if (existsSync(join(dir, "base.json"))) return null;
  return [
    `no encuentro las materias comunes: falta ${join(dir, "base.json")}.`,
    ...(repo ? ["Cloná el repo de las materias comunes:", `  git clone https://github.com/${repo} ${dir}`] : []),
    "Las bases se configuran en carreras.json (\"bases\"); para usar otra carpeta, indicala con BASES.",
  ].join("\n");
}

/**
 * Las bases que se pueden leer: [{ dir, repo, base }], donde base es su base.json y repo el que dice ese archivo
 * (o, si no dice, el de carreras.json). Una carrera nombra la base de una materia común por ese repo ("desde").
 * Las que faltan no aparecen: quien las necesita da el error con faltaBase().
 */
export function leerBases(lista = bases()) {
  return lista.flatMap(({ dir, repo }) => {
    try {
      const base = JSON.parse(readFileSync(join(dir, "base.json"), "utf8"));
      return [{ dir, repo: base.repo ?? repo, base }];
    } catch {
      return []; // falta o no se puede leer: el validador de la base da el error
    }
  });
}
