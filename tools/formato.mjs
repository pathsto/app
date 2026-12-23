// Los nombres de los archivos y carpetas de un repo de contenido. Desde que «carrera» pasó a «camino» y «materia» a
// «tramo» (docs/formato.md), un repo puede estar escrito con los nombres nuevos o con los de antes, y la app lee los dos:
//
//   nuevo                         de antes
//   camino.json                   carrera.json
//   camino.<idioma>.json          carrera.<idioma>.json
//   "tramos" (en el plan)         "materias"
//   tramos/<id>/                  materias/<id>/
//   tramos/<id>/tramo.json        materias/<id>/materia.json
//   caminos.json (de la app)      carreras.json, con "caminos" en vez de "carreras"
//
// Si están los dos, gana el nuevo. Adentro de la app los datos se siguen llamando como antes (el plan trae `materias`),
// así el resto del código no cambia: normalizarPlan() pasa "tramos" a "materias" al leer. El validador avisa, sin fallar,
// cuando un repo usa los nombres de antes (avisosDeFormato), así se pueden pasar de a uno sin romper el sitio.
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

const esArchivo = (ruta) => existsSync(ruta) && statSync(ruta).isFile();
const esCarpeta = (ruta) => existsSync(ruta) && statSync(ruta).isDirectory();

/** El plan de un camino: camino.json o, en un repo de antes, carrera.json. */
export const PLAN_CAMINO = "camino.json";
export const PLAN_CAMINO_VIEJO = "carrera.json";
/** El archivo de un tramo: tramo.json o, en un repo de antes, materia.json. */
export const ARCHIVO_TRAMO = "tramo.json";
export const ARCHIVO_TRAMO_VIEJO = "materia.json";
/** La carpeta de los tramos: tramos/ o, en un repo de antes, materias/. */
export const CARPETA_TRAMOS = "tramos";
export const CARPETA_TRAMOS_VIEJA = "materias";
/** La lista de la app: caminos.json o carreras.json. */
export const CONFIG = "caminos.json";
export const CONFIG_VIEJA = "carreras.json";

/** El nombre del plan de un camino en dir: "camino.json", "carrera.json" o null si no hay ninguno. */
export function planDeCamino(dir) {
  if (esArchivo(join(dir, PLAN_CAMINO))) return PLAN_CAMINO;
  if (esArchivo(join(dir, PLAN_CAMINO_VIEJO))) return PLAN_CAMINO_VIEJO;
  return null;
}

/** ¿Hay un camino en dir (con cualquiera de los dos nombres)? */
export const esCamino = (dir) => planDeCamino(dir) !== null;

/** La ruta del plan de un camino. Si no hay ninguno, la del nombre nuevo (para los mensajes de error). */
export const rutaPlan = (dir) => join(dir, planDeCamino(dir) ?? PLAN_CAMINO);

/** La carpeta de los tramos de un repo (camino o base): tramos/ si existe, si no materias/. */
export function carpetaTramos(dir) {
  if (esCarpeta(join(dir, CARPETA_TRAMOS))) return CARPETA_TRAMOS;
  if (esCarpeta(join(dir, CARPETA_TRAMOS_VIEJA))) return CARPETA_TRAMOS_VIEJA;
  return CARPETA_TRAMOS;
}

/** La carpeta de un tramo: <repo>/tramos/<id> o <repo>/materias/<id>. */
export const dirTramo = (dir, id) => join(dir, carpetaTramos(dir), id);

/** El nombre del archivo de un tramo en su carpeta: "tramo.json" o "materia.json" (el nuevo si no hay ninguno). */
export function archivoTramo(dirDelTramo) {
  if (esArchivo(join(dirDelTramo, ARCHIVO_TRAMO))) return ARCHIVO_TRAMO;
  if (esArchivo(join(dirDelTramo, ARCHIVO_TRAMO_VIEJO))) return ARCHIVO_TRAMO_VIEJO;
  return ARCHIVO_TRAMO;
}

/** La ruta del archivo de un tramo. */
export const rutaTramo = (dirDelTramo) => join(dirDelTramo, archivoTramo(dirDelTramo));

/** ¿Tiene material el tramo (su carpeta con tramo.json o materia.json)? */
export const tieneTramo = (dirDelTramo) => esArchivo(join(dirDelTramo, ARCHIVO_TRAMO)) || esArchivo(join(dirDelTramo, ARCHIVO_TRAMO_VIEJO));

/**
 * El plan de un camino o de una base con los nombres de adentro de la app: "tramos" pasa a "materias". Si trae los dos,
 * gana "tramos". No toca el objeto que recibe.
 */
export function normalizarPlan(plan) {
  if (!plan || typeof plan !== "object" || !("tramos" in plan)) return plan;
  const { tramos, materias: _viejas, ...resto } = plan;
  return { ...resto, materias: tramos };
}

/** El plan de un atajo o de un curso en cápsulas: atajo.json (docs/atajos.md) o capsulas.json. null si no hay. */
export const planDeCurso = (dir) => ["atajo.json", "capsulas.json"].find((n) => existsSync(join(dir, n))) ?? null;

/** La lista de la app con los nombres de adentro: "caminos" pasa a "carreras". */
export function normalizarConfig(config) {
  if (!config || typeof config !== "object" || !("caminos" in config)) return config;
  const { caminos, carreras: _viejas, ...resto } = config;
  return { ...resto, carreras: caminos };
}

/**
 * Avisos para un repo de contenido escrito con los nombres de antes: qué archivo o carpeta renombrar. Uno por cosa (no
 * uno por tramo), para no tapar los demás avisos.
 */
export function avisosDeFormato(dir, plan) {
  const avisos = [];
  const mover = "(docs/formato.md; los nombres de antes se aceptan por ahora)";
  if (planDeCamino(dir) === PLAN_CAMINO_VIEJO) avisos.push(`${join(dir, PLAN_CAMINO_VIEJO)}: formato de antes, renombralo a ${PLAN_CAMINO} ${mover}`);
  if (esArchivo(join(dir, PLAN_CAMINO_VIEJO)) && esArchivo(join(dir, PLAN_CAMINO)))
    avisos.push(`${dir}: tiene ${PLAN_CAMINO} y ${PLAN_CAMINO_VIEJO}; se usa ${PLAN_CAMINO} y el otro se ignora`);
  if (plan && typeof plan === "object" && "materias" in plan && !("tramos" in plan))
    avisos.push(`${join(dir, planDeCamino(dir) ?? "base.json")}: usa "materias"; el nombre nuevo es "tramos" ${mover}`);
  if (carpetaTramos(dir) === CARPETA_TRAMOS_VIEJA) avisos.push(`${join(dir, CARPETA_TRAMOS_VIEJA)}: carpeta de antes, renombrala a ${CARPETA_TRAMOS}/ ${mover}`);
  const viejos = [];
  for (const m of plan?.tramos ?? plan?.materias ?? []) {
    if (m?.desde || typeof m?.id !== "string") continue;
    const d = dirTramo(dir, m.id);
    if (archivoTramo(d) === ARCHIVO_TRAMO_VIEJO) viejos.push(m.id);
  }
  if (viejos.length) avisos.push(`${join(dir, carpetaTramos(dir))}: ${viejos.join(", ")} con ${ARCHIVO_TRAMO_VIEJO}; el nombre nuevo es ${ARCHIVO_TRAMO} ${mover}`);
  return avisos;
}
