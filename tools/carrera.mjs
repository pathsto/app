// Dónde están los repos de los caminos y los de los tramos comunes (las bases). Lo usan el validador, el sitio y el
// build de Docker. La lista sale de caminos.json, en la raíz de este repo: "caminos" y "bases" (o, con los nombres de
// antes, carreras.json con "carreras"; ver tools/formato.mjs). CAMINOS_JSON (o CARRERAS_JSON) usa otro archivo con la
// misma forma (lo usa la prueba de sumar un camino, tools/fixtures/sumar-carrera/). Estas variables reemplazan la lista
// por carpetas sueltas:
//   CAMINOS      varias carpetas de caminos separadas por comas (antes CARRERAS, que sigue andando)
//   CONTENT_DIR  una sola carpeta de camino (la forma de siempre, la usan los tests con tools/ejemplo)
//   BASES        las carpetas de las bases separadas por comas (vacía: ninguna). Si no está, las de caminos.json.
//   CAPSULAS     las carpetas de los cursos en cápsulas separadas por comas (vacía: ninguno). Si no está, los de caminos.json
//                (o ninguno, si están CAMINOS, CARRERAS o CONTENT_DIR).
//   ATAJOS       las raíces de las colecciones de atajos, con las mismas reglas que CAPSULAS.
// Los dir de caminos.json se toman desde la carpeta de ese archivo (la raíz de este repo, para el de siempre); las rutas
// de las variables, desde la raíz de este repo.
// Los niveles de las clases (docs/formato.md) se prenden camino por camino, con "niveles": true en su línea de caminos.json.
//   NIVELES_DE_PRUEBA  las carpetas de caminos con los niveles prendidos, separadas por comas. Es solo para las pruebas: anda
//                      con carpetas sueltas y corta el armado si la lista sale de caminos.json, como en el despliegue.
// Adentro de la app los caminos se siguen llamando «carreras» y los tramos «materias»: son los nombres del código.
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EXAMEN_CON_NIVELES } from "./niveles.mjs";
import { CONFIG, CONFIG_VIEJA, esCamino, rutaPlan, planDeCurso, normalizarConfig, normalizarPlan } from "./formato.mjs";

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Las carpetas de caminos sueltas de las variables: CAMINOS, o las de antes, CARRERAS y CONTENT_DIR. */
const sueltas = (env) => env.CAMINOS || env.CARRERAS || env.CONTENT_DIR;

/** El archivo con la lista: CAMINOS_JSON o CARRERAS_JSON (desde la raíz de este repo), o caminos.json (o carreras.json). */
export const archivoConfig = (env = process.env) => {
  const elegido = env.CAMINOS_JSON || env.CARRERAS_JSON;
  if (elegido) return resolve(raiz, elegido);
  return resolve(raiz, existsSync(resolve(raiz, CONFIG)) || !existsSync(resolve(raiz, CONFIG_VIEJA)) ? CONFIG : CONFIG_VIEJA);
};

/**
 * Si una línea de caminos.json prende los niveles. Solo vale true o false. Prender un camino corta todo mientras
 * EXAMEN_CON_NIVELES esté en false (tools/niveles.mjs).
 */
export function nivelesPrendidos({ repo, niveles }, examen = EXAMEN_CON_NIVELES) {
  if (niveles === undefined || niveles === false) return false;
  if (niveles !== true) throw new Error(`caminos.json: "niveles" de ${repo} tiene que ser true o false, y es ${JSON.stringify(niveles)}`);
  if (!examen) throw new Error(`caminos.json: ${repo} prende los niveles, y los niveles todavía no se pueden prender (EXAMEN_CON_NIVELES, en tools/niveles.mjs). Sacá "niveles" de su línea`);
  return true;
}

const leerConfig = (archivo) => {
  const config = normalizarConfig(JSON.parse(readFileSync(archivo, "utf8")));
  const desde = dirname(archivo);
  const repoADir = ({ repo, dir, rama }) => ({ repo, rama: rama ?? "main", dir: resolve(desde, dir ?? join("..", basename(repo))) });
  return { carreras: (config.carreras ?? []).map((c) => ({ ...repoADir(c), ...(nivelesPrendidos(c) ? { niveles: true } : {}) })), bases: (config.bases ?? []).map(repoADir), capsulas: (config.capsulas ?? []).map(repoADir), atajos: (config.atajos ?? []).map((a) => ({ ...repoADir(a), estado: a.estado })) };
};

/**
 * Los nombres de antes de los repos → el de ahora, de "antes" en cada línea de caminos.json (por ejemplo, un repo que se
 * mudó de dueño o cambió de nombre: { "repo": "dueno/nuevo", "antes": ["otro/viejo"] }). Un repo de contenido que todavía
 * dice el nombre de antes (su "repo" o el "desde" de un tramo común) sigue andando: la app usa siempre el de ahora, y el
 * validador avisa qué renombrar. Se lee una vez por archivo (mientras no cambie). Las páginas del sitio, que se arman
 * empaquetadas y no encuentran caminos.json desde acá, lo reciben de astro.config.mjs en GUFA_RENOMBRES.
 */
const cacheRenombres = new Map();
export function renombres(archivo) {
  if (archivo === undefined && process.env.GUFA_RENOMBRES) return new Map(JSON.parse(process.env.GUFA_RENOMBRES));
  archivo ??= archivoConfig();
  let mtime = 0;
  try {
    mtime = statSync(archivo).mtimeMs;
  } catch {
    return new Map();
  }
  const hecho = cacheRenombres.get(archivo);
  if (hecho && hecho.mtime === mtime) return hecho.mapa;
  const config = normalizarConfig(JSON.parse(readFileSync(archivo, "utf8")));
  const mapa = new Map();
  for (const x of [...(config.carreras ?? []), ...(config.bases ?? []), ...(config.capsulas ?? []), ...(config.atajos ?? [])])
    for (const viejo of x.antes ?? []) mapa.set(viejo, x.repo);
  cacheRenombres.set(archivo, { mtime, mapa });
  return mapa;
}

/** El nombre de ahora de un repo (owner/nombre): si caminos.json lo tiene como nombre de antes, el nuevo; si no, el mismo. */
export const repoVigente = (repo, mapa = renombres()) => (repo ? (mapa.get(repo) ?? repo) : repo);

/**
 * Un plan (camino, base o curso, ya normalizado) con los repos de ahora: su "repo" y el "desde" de cada tramo común.
 * No toca el objeto que recibe.
 */
export function conReposVigentes(plan, mapa = renombres()) {
  if (!plan || typeof plan !== "object" || !mapa.size) return plan;
  const salida = { ...plan };
  if (plan.repo) salida.repo = repoVigente(plan.repo, mapa);
  for (const k of ["materias", "tramos"])
    if (Array.isArray(plan[k])) salida[k] = plan[k].map((m) => (m && m.desde ? { ...m, desde: repoVigente(m.desde, mapa) } : m));
  return salida;
}

/** Avisos para un plan que todavía nombra un repo con su nombre de antes: qué poner en su lugar. ruta: el archivo del plan. */
export function avisosDeRepos(ruta, plan, mapa = renombres()) {
  if (!plan || typeof plan !== "object" || !mapa.size) return [];
  const viejos = [plan.repo, ...[...(plan.materias ?? []), ...(plan.tramos ?? [])].map((m) => m?.desde)].filter((r) => r && mapa.has(r));
  return [...new Set(viejos)].map((r) => `${ruta}: nombra el repo ${r}, que ahora es ${mapa.get(r)}; cambialo (el nombre de antes se acepta por ahora, por "antes" en caminos.json)`);
}

/** Lo que dice caminos.json en "carreras": [{ repo, dir, rama, niveles? }], con dir absoluto. niveles, si los tiene prendidos. */
export function configuradas(archivo = archivoConfig()) {
  return leerConfig(archivo).carreras;
}

/** Lo que dice caminos.json en "bases", los repos de tramos comunes: [{ repo, dir, rama }], con dir absoluto. */
export function basesConfiguradas(archivo = archivoConfig()) {
  return leerConfig(archivo).bases;
}

/** Lo que dice caminos.json en "capsulas", los cursos en cápsulas: [{ repo, dir, rama }], con dir absoluto. */
export function capsulasConfiguradas(archivo = archivoConfig()) {
  return leerConfig(archivo).capsulas;
}

const carpetas = (lista) => lista.split(",").map((d) => d.trim()).filter(Boolean).map((d) => ({ dir: resolve(raiz, d) }));

/**
 * Las carreras a leer: [{ dir, repo?, niveles? }]. repo solo está cuando la carpeta sale de caminos.json. Una carpeta suelta
 * prende los niveles si los prende la línea con el nombre de su clon (tools/traer-carreras.mjs) o si está en NIVELES_DE_PRUEBA.
 */
export function carreras(env = process.env) {
  const lista = sueltas(env);
  const dePrueba = carpetas(env.NIVELES_DE_PRUEBA ?? "").map((c) => c.dir);
  if (!lista) {
    if (dePrueba.length) throw new Error("NIVELES_DE_PRUEBA es solo para probar carpetas sueltas (CAMINOS, CARRERAS o CONTENT_DIR). Los caminos de caminos.json se prenden en su línea");
    return configuradas(archivoConfig(env));
  }
  const elegidas = carpetas(lista);
  for (const dir of dePrueba) if (!elegidas.some((c) => c.dir === dir)) throw new Error(`NIVELES_DE_PRUEBA nombra ${dir}, que no está entre los caminos elegidos`);
  const lineas = existsSync(archivoConfig(env)) ? configuradas(archivoConfig(env)) : [];
  return elegidas.map((c) => (dePrueba.includes(c.dir) || lineas.some((l) => l.niveles && basename(l.repo) === basename(c.dir)) ? { ...c, niveles: true } : c));
}

/** Las bases a leer: [{ dir, repo? }]. BASES, aunque esté vacía, reemplaza a las de caminos.json. */
export function bases(env = process.env) {
  if (env.BASES !== undefined) return carpetas(env.BASES);
  return basesConfiguradas(archivoConfig(env));
}

/**
 * Los cursos en cápsulas a leer: [{ dir, repo? }]. CAPSULAS, aunque esté vacía, reemplaza a los de caminos.json. Con
 * carreras sueltas (CAMINOS, CARRERAS o CONTENT_DIR) y sin CAPSULAS no hay ninguno: se está probando otra cosa.
 */
export function capsulas(env = process.env) {
  if (env.CAPSULAS !== undefined) return carpetas(env.CAPSULAS);
  if (sueltas(env)) return [];
  return capsulasConfiguradas(archivoConfig(env));
}

export function atajosConfigurados(archivo = archivoConfig()) {
  return leerConfig(archivo).atajos;
}

const ESTADOS = ["borrador", "publicado"];

/** El índice da el orden y el estado. Cada plan da los títulos en los distintos idiomas.
 * Las carpetas nuevas también se descubren antes de agregarlas al índice. */
export function descubrirAtajos({ dir, repo, estado, enLista }) {
  const deLaApp = estado && { estado };
  if (estado !== undefined && !ESTADOS.includes(estado)) throw new Error(`caminos.json: el estado de ${repo ?? basename(dir)} tiene que ser borrador o publicado`);
  if (!existsSync(dir)) throw new Error(`No encuentro el repo de atajos en ${dir}. Revisá ATAJOS o cloná ${repo ?? "el repo"}.`);
  // En un repo de un solo atajo, la carpeta del clon puede llamarse distinto del id.
  // Con el estado escrito en la app, el repo no puede publicarse después cambiando de archivo.
  if (enLista && !estado && planDeCurso(dir) === "atajo.json") throw new Error(`caminos.json: ${repo ?? basename(dir)} tiene atajo.json en la raíz. Agregá "estado": "borrador" (o "publicado") en su línea`);
  if (planDeCurso(dir)) return [{ dir, repo, atajo: "individual", ...deLaApp }];
  const raizAtajos = join(dir, "atajos");
  if (lstatSync(raizAtajos, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${raizAtajos}: no puede ser un enlace simbólico`);
  const ruta = join(dir, "atajos.json");
  const indice = existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")).atajos : [];
  const entradas = new Map();
  for (const item of indice) {
    if (!/^[a-z0-9-]+$/.test(item.id) || item.carpeta !== item.id || entradas.has(item.id) || !ESTADOS.includes(item.estado))
      throw new Error(`${ruta}: entrada inválida o repetida para ${item.id}`);
    entradas.set(item.id, item.estado);
  }
  const carpetas = existsSync(raizAtajos) ? readdirSync(raizAtajos, { withFileTypes: true }) : [];
  const nombres = carpetas.filter((e) => e.isDirectory() && !e.name.startsWith(".") && planDeCurso(join(raizAtajos, e.name))).map((e) => e.name).sort();
  for (const nombre of entradas.keys())
    if (!nombres.includes(nombre)) throw new Error(`${ruta}: falta atajos/${nombre}/atajo.json (o capsulas.json)`);
  for (const nombre of nombres)
    if (!entradas.has(nombre)) entradas.set(nombre, "borrador");
  return [...entradas].map(([nombre, estado]) => ({ dir: join(raizAtajos, nombre), repo, atajo: estado, ...deLaApp }));
}

/**
 * Si un curso que da cursos() se muestra como borrador. Manda el "estado" de su línea en caminos.json: el repo de contenido
 * no puede publicarse solo. Sin estado, una colección hace caso a su índice; un atajo.json en la raíz de una carpeta suelta,
 * sin línea, es un borrador. null si lo dicen las cápsulas, en un repo propio con capsulas.json.
 */
export function esBorrador({ atajo, estado }, plan) {
  if (estado === "borrador") return true;
  if (atajo !== "individual") return atajo === "borrador";
  return plan.etapas ? estado !== "publicado" : null;
}

/** Cada atajo usa el mismo plan, validador y lector de traducciones que un curso en cápsulas. */
export function cursos(env = process.env) {
  // De una carpeta suelta, el estado sale de la línea con el nombre de su clon (tools/traer-carreras.mjs), nunca de su plan.
  const deLaLinea = (dir) => {
    const linea = atajosConfigurados(archivoConfig(env)).find((a) => basename(a.repo) === basename(dir));
    return linea && { estado: linea.estado, enLista: true };
  };
  const repos = env.ATAJOS !== undefined ? carpetas(env.ATAJOS).map((a) => ({ ...a, ...deLaLinea(a.dir) })) : sueltas(env) ? [] : atajosConfigurados(archivoConfig(env)).map((a) => ({ ...a, enLista: true }));
  const enCapsulas = capsulas(env);
  for (const { dir } of enCapsulas) if (planDeCurso(dir) === "atajo.json") throw new Error(`${dir}: un atajo.json va en "atajos" de caminos.json, no en "capsulas"`);
  return [...enCapsulas, ...repos.flatMap(descubrirAtajos)];
}

/** null si en dir hay un curso en cápsulas; si no, qué hacer para tenerlo. */
export function faltaCapsulas(dir, repo) {
  if (planDeCurso(dir)) return null;
  return [
    `no encuentro el curso: falta ${join(dir, "atajo.json")} (o capsulas.json).`,
    ...(repo ? ["Cloná el repo del curso:", `  git clone https://github.com/${repo} ${dir}`] : []),
    "Los cursos en cápsulas se configuran en caminos.json (\"capsulas\"); para usar otra carpeta, indicala con CAPSULAS.",
  ].join("\n");
}

/** Ids que no puede usar una carrera: las direcciones de la app. */
export const RESERVADAS = ["api", "entrar", "cuenta", "acerca", "materias", "tramos", "correlatividades", "_astro", "medios", "capsulas", "atajos", "explorar"];

/** null si en dir hay un camino (camino.json o, de antes, carrera.json); si no, qué hacer para tenerlo. */
export function faltaCarrera(dir, repo) {
  if (esCamino(dir)) return null;
  if (existsSync(join(dir, "base.json"))) return `${dir} tiene tramos comunes (base.json), no un camino: va en "bases" de caminos.json o en BASES.`;
  return [
    `no encuentro el camino: falta ${rutaPlan(dir)}.`,
    ...(repo
      ? ["Cloná el repo del camino:", `  git clone https://github.com/${repo} ${dir}`]
      : []),
    "Los caminos se configuran en caminos.json; para usar otra carpeta, indicala con CONTENT_DIR o CAMINOS.",
  ].join("\n");
}

/** null si en dir hay una base de tramos comunes; si no, qué hacer para tenerla. */
export function faltaBase(dir, repo) {
  if (existsSync(join(dir, "base.json"))) return null;
  return [
    `no encuentro los tramos comunes: falta ${join(dir, "base.json")}.`,
    ...(repo ? ["Cloná el repo de los tramos comunes:", `  git clone https://github.com/${repo} ${dir}`] : []),
    "Las bases se configuran en caminos.json (\"bases\"); para usar otra carpeta, indicala con BASES.",
  ].join("\n");
}

/**
 * Las bases que se pueden leer: [{ dir, repo, base }], donde base es su base.json y repo el que dice ese archivo
 * (o, si no dice, el de caminos.json). Una carrera nombra la base de una materia común por ese repo ("desde").
 * Las que faltan no aparecen: quien las necesita da el error con faltaBase().
 */
export function leerBases(lista = bases()) {
  return lista.flatMap(({ dir, repo }) => {
    try {
      const base = conReposVigentes(normalizarPlan(JSON.parse(readFileSync(join(dir, "base.json"), "utf8"))));
      return [{ dir, repo: base.repo ?? repo, base }];
    } catch {
      return []; // falta o no se puede leer: el validador de la base da el error
    }
  });
}
