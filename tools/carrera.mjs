// Dónde están los repos de las carreras y los de las materias comunes (las bases). Lo usan el validador, el sitio y el
// build de Docker. La lista sale de carreras.json, en la raíz de este repo: "carreras" y "bases". Tres variables la reemplazan:
//   CARRERAS     varias carpetas de carreras separadas por comas
//   CONTENT_DIR  una sola carpeta de carrera (la forma de siempre, la usan los tests con tools/ejemplo)
//   BASES        las carpetas de las bases separadas por comas (vacía: ninguna). Si no está, las de carreras.json.
// Las rutas relativas se toman desde la raíz de este repo.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const ARCHIVO = join(raiz, "carreras.json");
const repoADir = ({ repo, dir, rama }) => ({ repo, rama: rama ?? "main", dir: resolve(raiz, dir ?? join("..", basename(repo))) });

/** Lo que dice carreras.json en "carreras": [{ repo, dir, rama }], con dir absoluto. */
export function configuradas(archivo = ARCHIVO) {
  return JSON.parse(readFileSync(archivo, "utf8")).carreras.map(repoADir);
}

/** Lo que dice carreras.json en "bases", los repos de materias comunes: [{ repo, dir, rama }], con dir absoluto. */
export function basesConfiguradas(archivo = ARCHIVO) {
  return (JSON.parse(readFileSync(archivo, "utf8")).bases ?? []).map(repoADir);
}

const carpetas = (lista) => lista.split(",").map((d) => d.trim()).filter(Boolean).map((d) => ({ dir: resolve(raiz, d) }));

/** Las carreras a leer: [{ dir, repo? }]. repo solo está cuando la carpeta sale de carreras.json. */
export function carreras(env = process.env) {
  const lista = env.CARRERAS || env.CONTENT_DIR;
  if (lista) return carpetas(lista);
  return configuradas();
}

/** Las bases a leer: [{ dir, repo? }]. BASES, aunque esté vacía, reemplaza a las de carreras.json. */
export function bases(env = process.env) {
  if (env.BASES !== undefined) return carpetas(env.BASES);
  return basesConfiguradas();
}

/** Ids que no puede usar una carrera: las direcciones de la app. */
export const RESERVADAS = ["api", "entrar", "cuenta", "acerca", "materias", "correlatividades", "conducta", "moderar", "_astro"];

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
