// Los repos que enlaza el pie del sitio: el de la app, el de cada carrera, el de cada base de materias comunes y el de cada
// curso en cápsulas, en el
// orden de carreras.json. Nada está escrito acá salvo la app: sumar una carrera o una base a carreras.json la suma al pie.
// El repo de cada una es el que dice su carrera.json o base.json; si no lo dice, el de su línea en carreras.json.
// Lo usan el sitio (internal/sitio/plantillas/Pie.html), la prueba de navegador y tools/pie.test.mjs.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { carreras as carpetasCarreras, bases as carpetasBases, cursos as carpetasCapsulas, repoVigente } from "./carrera.mjs";
import { planDeCamino, planDeCurso } from "./formato.mjs";

/** El repo de la app: este. */
export const REPO_APP = "pathsto/app";

/**
 * [{ tipo: "app" | "carrera" | "base" | "capsulas", repo, titulo? }], sin repetir repos.
 * carreras, bases y capsulas: lo leído de cada una ({ dir, titulo, repo? }); configuradas: lo que dice carreras.json ({ dir, repo }).
 */
export function reposDelPie({ carreras = [], bases = [], capsulas = [], configuradas = [] }) {
  const porDir = new Map(configuradas.filter((c) => c.repo).map((c) => [resolve(c.dir), c.repo]));
  const lista = [{ tipo: "app", repo: REPO_APP }];
  const sumar = (tipo, x) => {
    const repo = repoVigente(x.repo ?? porDir.get(resolve(x.dir)));
    if (repo && !lista.some((r) => r.repo === repo)) lista.push({ tipo, repo, titulo: x.titulo });
  };
  for (const c of carreras) sumar("carrera", c);
  for (const b of bases) sumar("base", b);
  for (const c of capsulas) sumar("capsulas", c);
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
  const ks = carpetasCapsulas(env);
  return reposDelPie({
    carreras: cs.map(({ dir }) => ({ dir, ...leer(dir, planDeCamino(dir) ?? "camino.json") })),
    bases: bs.map(({ dir }) => ({ dir, ...leer(dir, "base.json") })),
    capsulas: ks.map(({ dir }) => ({ dir, ...leer(dir, planDeCurso(dir) ?? "capsulas.json") })),
    configuradas: [...cs, ...bs, ...ks],
  });
}

// La licencia del material: la dice cada carrera y cada base en su carrera.json o base.json ("licencia", SPDX) o, si no,
// la primera línea de su LICENSE. La app no supone ninguna.
const POR_TITULO = [
  [/^Creative Commons Attribution-ShareAlike (\d\.\d)/i, "CC-BY-SA-$1"],
  [/^Creative Commons Attribution-NonCommercial-ShareAlike (\d\.\d)/i, "CC-BY-NC-SA-$1"],
  [/^Creative Commons Attribution-NonCommercial-NoDerivatives (\d\.\d)/i, "CC-BY-NC-ND-$1"],
  [/^Creative Commons Attribution-NonCommercial (\d\.\d)/i, "CC-BY-NC-$1"],
  [/^Creative Commons Attribution-NoDerivatives (\d\.\d)/i, "CC-BY-ND-$1"],
  [/^Creative Commons Attribution (\d\.\d)/i, "CC-BY-$1"],
  [/^(Creative Commons )?CC0 1\.0/i, "CC0-1.0"],
  [/^MIT License/i, "MIT"],
];

/** El identificador SPDX de la licencia de una carrera o base: el de su json o el que se reconoce en su LICENSE; si no, null. */
export function licenciaDelRepo(dir, declarada) {
  if (declarada) return declarada;
  for (const nombre of ["LICENSE", "LICENSE.md", "LICENSE.txt"]) {
    const ruta = join(dir, nombre);
    if (!existsSync(ruta)) continue;
    const primera = readFileSync(ruta, "utf8").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
    for (const [re, id] of POR_TITULO) if (re.test(primera)) return primera.replace(re, id).match(/^[A-Za-z0-9.+-]+/)[0];
    return null;
  }
  return null;
}

/** "CC-BY-SA-4.0" → { id, nombre: "CC BY-SA 4.0", url } (url al texto de Creative Commons en el idioma, o null). */
export function licenciaEnlazable(id, idioma = "es") {
  const cc = /^CC-(BY(?:-[A-Z]{2})*)-(\d\.\d)$/.exec(id);
  if (cc) return { id, nombre: `CC ${cc[1]} ${cc[2]}`, url: `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2]}/deed.${idioma}` };
  if (id === "CC0-1.0") return { id, nombre: "CC0 1.0", url: `https://creativecommons.org/publicdomain/zero/1.0/deed.${idioma}` };
  return { id, nombre: id, url: null };
}

/**
 * Las licencias del material del sitio, sin repetir: [{ id, nombre, url }], y sinDato si alguna carrera o base no dice
 * la suya (el pie lo aclara). lista: [{ dir, licencia? }], lo leído de cada carrera y cada base.
 */
export function licenciasDelMaterial(lista, idioma = "es") {
  const ids = lista.map(({ dir, licencia, coleccion, individual }) => licenciaDelRepo(coleccion === "atajos" && !individual ? dirname(dirname(dir)) : dir, licencia));
  return { licencias: [...new Set(ids.filter(Boolean))].map((id) => licenciaEnlazable(id, idioma)), sinDato: ids.some((id) => !id) };
}
