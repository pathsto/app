// Dónde está el repo de la carrera. Lo usan el validador y el sitio.
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** CONTENT_DIR, o gufa_ciberseguridad al lado de este repo. Si es relativa, se toma desde la raíz de este repo. */
export const dirCarrera = () => resolve(raiz, process.env.CONTENT_DIR || "../gufa_ciberseguridad");

/** null si en dir hay una carrera; si no, qué hacer para tenerla. */
export function faltaCarrera(dir) {
  if (existsSync(join(dir, "carrera.json"))) return null;
  return [
    `no encuentro la carrera: falta ${join(dir, "carrera.json")}.`,
    "Cloná el repo de la carrera al lado de la carpeta de gufa:",
    "  git clone https://github.com/msenatori/gufa_ciberseguridad ../gufa_ciberseguridad",
    "Si lo tenés en otro lado, indicalo con CONTENT_DIR.",
  ].join("\n");
}
