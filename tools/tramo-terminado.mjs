#!/usr/bin/env node
// Lo que pedía un tramo sin evaluación en un camino antes de un cambio que lo hace pedir más: una clase nueva, un paso, una que
// pasó a esencial o una evaluación (tramos-terminados.json; docs/formato.md, «Un tramo aprobado sigue aprobado»).
//
//   node tools/tramo-terminado.mjs <carpeta del tramo, con el cambio> --camino <id> --antes <version.json> --publicado <version.json>
//       Cuando el cambio ya se ve publicado. Los dos version.json son los que sirvió el sitio: antes, el último bajado sin el
//       cambio, que dice de qué commit se lee lo que pedía; publicado, el del primer armado que se publicó con el cambio, que dice cuándo se
//       armó. Hay que conservar ese archivo. Si no se puede verificar que fue el primero, no se registra: esta herramienta no lo
//       comprueba, y no alcanza con un armado posterior ni con que no salga el aviso de la hora. La carpeta es la del repo en el commit que dice publicado. Va una vez por cada camino que ya pedía el tramo antes del cambio; el camino, y si
//       tiene los niveles prendidos, salen de caminos.json.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import historicos from "../tramos-terminados.json" with { type: "json" };
import { carreras, conReposVigentes } from "./carrera.mjs";
import { archivoTramo, normalizarPlan, planDeCamino } from "./formato.mjs";
import { esFecha, git, repoDe } from "./programa-historico.mjs";

export const ARCHIVO_TERMINADOS = join(dirname(dirname(fileURLToPath(import.meta.url))), "tramos-terminados.json");
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const orden = (xs) => [...new Set(xs)].sort((a, b) => a - b);
const COMENTARIO = "$comentario";

/**
 * Lo que pide un tramo para aprobarlo por sus clases: número → los ids de sus pasos. Una sin publicar va vacía. pasosDe(clase): los de
 * una publicada. Es la misma cuenta que loQuePide y marcaDe (site/src/lib/terminado.ts).
 */
export function programaDeTramo({ clases, evaluacion }, pasosDe, conNiveles) {
  const profunda = (c) => conNiveles && c.nivel === "profundizar", todas = clases.length > 0 && clases.every(profunda);
  const conEvaluacion = !!evaluacion?.verdadero_falso || !!evaluacion?.casos?.pares?.length;
  return {
    clases: Object.fromEntries(clases.filter((c) => todas || !profunda(c)).map((c) => [c.numero, c.carpeta ? pasosDe(c) : []])),
    programa: orden(clases.filter((c) => c.carpeta || profunda(c)).map((c) => c.numero)),
    ...(conEvaluacion ? { evaluacion: true } : {}),
  };
}

const pideMas = (hoy, antes) => (!!hoy.evaluacion && !antes.evaluacion) || Object.entries(hoy.clases).some(([n, pasos]) => !antes.clases[n] || pasos.some((x) => !antes.clases[n].includes(x)));
const igual = (a, b) => !pideMas(a, b) && !pideMas(b, a) && a.programa.join() === b.programa.join();

/**
 * Lo que pidió un tramo en un camino, como lo lee el sitio (site/src/lib/terminado.ts): lo de cada entrada, cuándo se armó el sitio con su
 * cambio y los pasos que recién ahí empezaron a existir. TRAMOS_TERMINADOS: otro archivo, para las pruebas.
 */
export function terminadosHistoricos(camino, tramo, archivo = process.env.TRAMOS_TERMINADOS) {
  const todos = archivo ? leer(archivo) : historicos, clave = `${camino}/${tramo}`;
  if (!Object.hasOwn(todos, clave) || !todos[clave].length) return undefined;
  return todos[clave].map(({ armado, clases, programa, despues }, i, entradas) => {
    const nuevos = pasosNuevos([...entradas.slice(0, i + 1), ...entradas.slice(0, i).map((e) => e.despues)], despues);
    return { armado, clases, programa, ...(Object.keys(nuevos).length ? { nuevos } : {}) };
  });
}

/** Los pasos que pide el de después y no pedía ninguno de antes. De una clase que ya estaba y no se pedía, para profundizar, no se sabe. */
function pasosNuevos(antes, despues) {
  const nuevos = {};
  for (const [n, pasos] of Object.entries(despues.clases)) {
    if (antes.some((p) => p.programa.includes(Number(n)) && !p.clases[n])) continue;
    const suyos = pasos.filter((x) => !antes.some((p) => p.clases[n]?.includes(x)));
    if (suyos.length) nuevos[n] = suyos;
  }
  return nuevos;
}

/** El commit de un repo con el que se armó el sitio, según su version.json. */
export function commitDe(version, repo, cual) {
  const commit = version?.repos?.[repo];
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`el version.json de --${cual} no dice con qué commit de ${repo} se armó el sitio`);
  if (!esFecha(version.armado)) throw new Error(`el version.json de --${cual} no dice cuándo se armó el sitio`);
  return commit;
}

/**
 * tramos-terminados.json con la entrada de un cambio publicado. antes y hoy: lo que pedía y lo que pide (programaDeTramo). anterior y
 * publicado: el version.json del sitio sin el cambio y con él. a: el commit de la carpeta.
 */
export function conTerminado(todos, clave, antes, hoy, { anterior, publicado, repo, a, ahora = Date.now() }) {
  const de = commitDe(anterior, repo, "antes"), suyo = commitDe(publicado, repo, "publicado");
  if (suyo !== a) throw new Error(`el sitio salió con el commit ${suyo} de ${repo}, y la carpeta está en ${a}`);
  if (Date.parse(anterior.armado) >= Date.parse(publicado.armado)) throw new Error("el version.json de --antes no es anterior al de --publicado");
  if (Date.parse(publicado.armado) > ahora) throw new Error(`el version.json de --publicado dice que el sitio se armó en una fecha futura: ${publicado.armado}`);
  if (antes.evaluacion) throw new Error(`${clave} ya tenía una evaluación en ${de}: ampliarla se registra con tools/programa-historico.mjs`);
  const sin = Object.keys(antes.clases).filter((n) => !antes.clases[n].length);
  if (!Object.keys(antes.clases).length || sin.length) throw new Error(`${clave} pedía clases sin publicar en ${de}${sin.length ? ` (${sin.join(", ")})` : ""}: nadie lo pudo terminar`);
  const ya = todos[clave] ?? [], ultima = ya.at(-1);
  // Con algo ya registrado, también va uno que pide menos o que vuelve a lo de antes: así se sabe qué se pidió en cada momento.
  if (ultima ? igual(hoy, antes) : !pideMas(hoy, antes)) throw new Error(`${clave} no pide nada más que en ${de}: quien lo terminó lo sigue teniendo, y no hace falta registrar nada`);
  if (ultima && Date.parse(anterior.armado) < Date.parse(ultima.armado)) throw new Error(`${clave} ya tiene un cambio del ${ultima.armado}, y el version.json de --antes es de antes de ese: van en orden`);
  return { ...todos, [clave]: [...ya, { clases: antes.clases, programa: antes.programa, despues: hoy, repo, de, a, desde: anterior.armado, armado: publicado.armado }] };
}

/** Lo que cambió entre la última entrada y una nueva sin quedar registrado: conviene mirarlo antes de guardar. */
export const sinRegistrar = (entradas) => { const [previa, ultima] = entradas.slice(-2); return !!ultima && !igual(previa.despues, ultima); };

/** Lo que está mal en tramos-terminados.json: corta el validador, porque el sitio lo lee tal cual. */
export function erroresDeTerminados(datos, ahora = Date.now()) {
  const errores = [], objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x), fecha = (x) => esFecha(x) && Date.parse(x) <= ahora;
  const programa = (p) => objeto(p) && objeto(p.clases) && Object.entries(p.clases).every(([n, pasos]) => /^[1-9]\d*$/.test(n) && Array.isArray(pasos) && pasos.every((x) => typeof x === "string" && x) && new Set(pasos).size === pasos.length)
    && Array.isArray(p.programa) && p.programa.every(Number.isInteger) && orden(p.programa).join() === p.programa.join() && Object.keys(p.clases).every((n) => !p.clases[n].length || p.programa.includes(Number(n)));
  const queFalla = (e, previa) => {
    if (!objeto(e) || !fecha(e.armado) || !fecha(e.desde) || !(Date.parse(e.desde) < Date.parse(e.armado))) return "desde y armado van en UTC, en ese orden y sin fechas futuras";
    if (!programa(e) || !Object.keys(e.clases).length || Object.values(e.clases).some((x) => !x.length) || e.evaluacion !== undefined) return "clases lleva cada clase que pedía con sus pasos, y programa los números de todas, en orden y sin evaluación";
    if (!programa(e.despues) || ![undefined, true].includes(e.despues.evaluacion) || (previa ? igual(e.despues, e) : !pideMas(e.despues, e))) return "despues lleva lo que pide desde el cambio, que en la primera entrada tiene que ser más";
    if (!/^[^/\s]+\/[^/\s]+$/.test(e.repo) || ![e.de, e.a].every((x) => /^[0-9a-f]{40}$/.test(x)) || e.de === e.a) return "faltan el repo o los dos commits";
    return previa && Date.parse(e.desde) < Date.parse(previa.armado) ? "van en orden, de la más vieja a la última" : "";
  };
  for (const [clave, entradas] of Object.entries(datos)) {
    if (clave === COMENTARIO) continue;
    if (!/^[^/]+\/[^/]+$/.test(clave) || !Array.isArray(entradas) || !entradas.length) { errores.push(`tramos-terminados.json: ${clave}: va "<id del camino>/<tramo>" y una lista`); continue; }
    entradas.forEach((e, i) => { const falla = queFalla(e, entradas[i - 1]); if (falla) errores.push(`tramos-terminados.json: ${clave}, entrada ${i + 1}: ${falla}. Se escriben con node tools/tramo-terminado.mjs`); });
  }
  return errores;
}

/** El control que corre el validador. */
export const revisarTerminados = () => erroresDeTerminados(leer(process.env.TRAMOS_TERMINADOS || ARCHIVO_TERMINADOS));

const enCarpeta = (dir, conNiveles) => programaDeTramo(leer(join(dir, archivoTramo(dir))), (c) => leer(join(dir, "clases", c.carpeta, "clase.json")).pasos.map((p) => p.id), conNiveles);

/** Lo que pedía el tramo en un commit anterior del mismo repo, leído de Git. */
function enCommit(dir, commit, conNiveles) {
  const hay = (ruta) => git(dir, "ls-tree", "--name-only", commit, `./${ruta}`) !== "", ver = (ruta) => JSON.parse(git(dir, "show", `${commit}:./${ruta}`));
  const archivo = ["tramo.json", "materia.json"].find(hay);
  if (!archivo) throw new Error(`en ${commit} no está el tramo en esa carpeta`);
  return programaDeTramo(ver(archivo), (c) => ver(join("clases", c.carpeta, "clase.json")).pasos.map((p) => p.id), conNiveles);
}

/** Los commits del medio en los que el tramo pedía otra cosa que antes y que después: pueden haber salido publicados. */
const delMedio = (dir, de, a, conNiveles, antes, hoy) => git(dir, "log", "--format=%H", `${de}..${a}`, "--", ".").split("\n").filter(Boolean).filter((c) => { try { const p = enCommit(dir, c, conNiveles); return !igual(p, antes) && !igual(p, hoy); } catch { return true; } });

/** Si el sitio se armó más de una hora después de que entró el cambio: pudo haber otro armado antes. Es una ayuda para mirar: que no salga no prueba
 *  que haya sido el primero. */
export const avisoDeOtroArmado = (e, entro) => (Date.parse(e.armado) - Date.parse(entro) > 3600_000 ? `aviso: el cambio entró al repo ${entro} y el sitio de --publicado se armó ${e.armado}. Puede que no haya sido el primero que se publicó con el cambio. Si no podés verificar que lo fue, no registres el corte: sacá esta entrada` : "");

/** Lo que la herramienta no puede saber. Sale siempre, con aviso o sin él. */
export const SOLO_EL_PRIMERO = "Esta entrada vale solo si --publicado es el version.json del primer armado publicado con el cambio. La herramienta no lo comprueba, y que no avise nada no lo prueba. Si no podés verificarlo, sacala del registro.";

/** Cuándo entró el cambio: la fecha del primer commit del repo que ya pide lo de hoy. */
const cuandoEntro = (dir, de, a, conNiveles, hoy) => { const c = git(dir, "log", "--first-parent", "--reverse", "--format=%H %cI", `${de}..${a}`).split("\n").filter(Boolean).find((x) => { try { return igual(enCommit(dir, x.split(" ")[0], conNiveles), hoy); } catch { return false; } }); return c && new Date(c.split(" ")[1]).toISOString(); };

/** El camino, de los que muestra la app (caminos.json), si pide ese tramo del repo: { niveles }. */
function caminoConTramo(id, tramo, repo) {
  for (const { dir, niveles } of carreras()) {
    const archivo = existsSync(dir) && planDeCamino(dir);
    if (!archivo) continue;
    const plan = conReposVigentes(normalizarPlan(leer(join(dir, archivo))));
    if (plan.id !== id) continue;
    if (!plan.materias.some((m) => m.id === tramo && (m.desde ?? plan.repo) === repo)) throw new Error(`el camino ${id} no pide el tramo ${tramo} de ${repo}`);
    return { niveles: !!niveles };
  }
  throw new Error(`no está el camino ${id} entre los de la app (caminos.json), o falta su carpeta`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...resto] = process.argv.slice(2), opcion = (n) => (resto.includes(n) ? resto[resto.indexOf(n) + 1] : undefined);
  const [camino, antes, publicado] = ["--camino", "--antes", "--publicado"].map(opcion);
  if (!dir || !existsSync(dir) || !camino || !antes || !publicado) {
    console.error("Uso: node tools/tramo-terminado.mjs <carpeta del tramo, con el cambio> --camino <id> --antes <version.json> --publicado <version.json del primer armado publicado con el cambio>");
    process.exit(2);
  }
  try {
    const archivo = process.env.TRAMOS_TERMINADOS || ARCHIVO_TERMINADOS, carpeta = resolve(dir), todos = leer(archivo);
    const { repo, commit: a } = repoDe(carpeta), { id } = leer(join(carpeta, archivoTramo(carpeta))), clave = `${camino}/${id}`, { niveles } = caminoConTramo(camino, id, repo);
    const anterior = leer(antes), de = commitDe(anterior, repo, "antes");
    try { git(carpeta, "merge-base", "--is-ancestor", de, a); } catch { throw new Error(`${de} no es anterior a ${a} en ${repo}`); }
    const pedia = enCommit(carpeta, de, niveles), hoy = enCarpeta(carpeta, niveles), nuevos = conTerminado(todos, clave, pedia, hoy, { anterior, publicado: leer(publicado), repo, a });
    const errores = erroresDeTerminados(nuevos);
    if (errores.length) throw new Error(errores.join("\n"));
    writeFileSync(archivo, `${JSON.stringify(nuevos, null, 2)}\n`);
    const e = nuevos[clave].at(-1);
    console.log(`${clave}: pedía las clases ${Object.keys(e.clases).join(", ")}, como en ${e.de}. El sitio de antes se armó ${e.desde}, y el que tiene el cambio, ${e.armado}`);
    console.log(SOLO_EL_PRIMERO);
    const entro = cuandoEntro(carpeta, de, a, niveles, hoy);
    if (entro && avisoDeOtroArmado(e, entro)) console.warn(avisoDeOtroArmado(e, entro));
    const medio = delMedio(carpeta, de, a, niveles, pedia, hoy);
    if (medio.length) console.warn(`aviso: entre los dos commits el tramo pidió otra cosa (${medio.map((c) => c.slice(0, 7)).join(", ")}). Si eso llegó a publicarse, son dos cambios, y van los version.json de cada uno`);
    if (sinRegistrar(nuevos[clave])) console.warn("aviso: entre el cambio anterior y este hubo otro que no está registrado. Si se puede registrar, su entrada va antes que esta (no se puede si el tramo tenía una evaluación o una clase sin publicar)");
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
