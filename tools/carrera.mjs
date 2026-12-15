// Dónde están los repos de las carreras. Lo usan el validador, el sitio y el build de Docker.
// La lista sale de carreras.json, en la raíz de este repo. Dos variables la reemplazan:
//   CARRERAS     varias carpetas separadas por comas
//   CONTENT_DIR  una sola carpeta (la forma de siempre, la usan los tests con tools/ejemplo)
// Las rutas relativas se toman desde la raíz de este repo.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Lo que dice carreras.json: [{ repo, dir, rama }], con dir absoluto. */
export function configuradas(archivo = join(raiz, "carreras.json")) {
  const { carreras } = JSON.parse(readFileSync(archivo, "utf8"));
  return carreras.map(({ repo, dir, rama }) => ({ repo, rama: rama ?? "main", dir: resolve(raiz, dir ?? join("..", basename(repo))) }));
}

/** Las carreras a leer: [{ dir, repo? }]. repo solo está cuando la carpeta sale de carreras.json. */
export function carreras(env = process.env) {
  const lista = env.CARRERAS || env.CONTENT_DIR;
  if (lista) return lista.split(",").map((d) => d.trim()).filter(Boolean).map((d) => ({ dir: resolve(raiz, d) }));
  return configuradas();
}

/** Ids que no puede usar una carrera: las direcciones de la app. */
export const RESERVADAS = ["api", "entrar", "cuenta", "acerca", "materias", "correlatividades", "_astro"];

/** null si en dir hay una carrera; si no, qué hacer para tenerla. */
export function faltaCarrera(dir, repo) {
  if (existsSync(join(dir, "carrera.json"))) return null;
  return [
    `no encuentro la carrera: falta ${join(dir, "carrera.json")}.`,
    ...(repo
      ? ["Cloná el repo de la carrera:", `  git clone https://github.com/${repo} ${dir}`]
      : []),
    "Las carreras se configuran en carreras.json; para usar otra carpeta, indicala con CONTENT_DIR o CARRERAS.",
  ].join("\n");
}
