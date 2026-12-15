// Los repos que enlaza el pie del sitio: el de la app, el de cada carrera y el de cada base de materias comunes, en el
// orden de carreras.json. Nada está escrito acá salvo la app: sumar una carrera o una base a carreras.json la suma al pie.
// El repo de cada una es el que dice su carrera.json o base.json; si no lo dice, el de su línea en carreras.json.
// Lo usan el sitio (src/components/Pie.astro), la prueba de navegador y tools/pie.test.mjs.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { carreras as carpetasCarreras, bases as carpetasBases } from "./carrera.mjs";

/** El repo de la app: este. */
export const REPO_APP = "msenatori/gufa";

/**
 * [{ tipo: "app" | "carrera" | "base", repo, titulo? }], sin repetir repos.
 * carreras y bases: lo leído de cada una ({ dir, titulo, repo? }); configuradas: lo que dice carreras.json ({ dir, repo }).
 */
export function reposDelPie({ carreras = [], bases = [], configuradas = [] }) {
  const porDir = new Map(configuradas.filter((c) => c.repo).map((c) => [resolve(c.dir), c.repo]));
  const lista = [{ tipo: "app", repo: REPO_APP }];
  const sumar = (tipo, x) => {
    const repo = x.repo ?? porDir.get(resolve(x.dir));
    if (repo && !lista.some((r) => r.repo === repo)) lista.push({ tipo, repo, titulo: x.titulo });
  };
  for (const c of carreras) sumar("carrera", c);
  for (const b of bases) sumar("base", b);
  return lista;
}

const leer = (dir, archivo) => {
  try {
    return JSON.parse(readFileSync(join(dir, archivo), "utf8"));
  } catch {
    return {}; // falta o no se puede leer: el validador da el error
  }
};

/** Los repos del pie de las carreras y las bases que usa el build (carreras.json, o CARRERAS / CONTENT_DIR y BASES). */
export function reposDelBuild(env = process.env) {
  const cs = carpetasCarreras(env);
  const bs = carpetasBases(env);
  return reposDelPie({
    carreras: cs.map(({ dir }) => ({ dir, ...leer(dir, "carrera.json") })),
    bases: bs.map(({ dir }) => ({ dir, ...leer(dir, "base.json") })),
    configuradas: [...cs, ...bs],
  });
}
