#!/usr/bin/env node
// Lo que pedía cada tramo de un camino con los niveles prendidos, hasta que se apagaron (reversiones.json; docs/formato.md, «Apagar los
// niveles de un camino»).
//
//   node tools/reversion.mjs --camino <id> --antes <version.json> --publicado <version.json>
//       Cuando ya se ve publicado con los niveles apagados. Los dos version.json son los que sirvió el sitio, y hay que guardarlos: antes, el
//       del último armado con los niveles prendidos, que dice de qué commit de cada repo se lee lo que se pedía; publicado, el del primero que se
//       publicó sin ellos, que dice cuándo se armó. Cómo conseguirlos y comprobar que son esos: docs/formato.md, «Los dos version.json».
//       Esta herramienta no puede comprobar que publicado haya sido el primero: avisa si caminos.json, entre los dos, hace dudar. Que los
//       niveles estaban prendidos en uno y apagados en el otro sale de caminos.json en el commit de la app que dice cada uno. Los repos de
//       contenido son los clones de caminos.json (dir), con esos commits adentro.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import historicas from "../reversiones.json" with { type: "json" };
import { basesConfiguradas, configuradas, conReposVigentes, repoVigente } from "./carrera.mjs";
import { dirTramo, normalizarConfig, normalizarPlan, planDeCamino, rutaTramo, tieneTramo } from "./formato.mjs";
import { esFecha } from "./programa-historico.mjs";
import { programaDeTramo } from "./tramo-terminado.mjs";

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
export const ARCHIVO_REVERSIONES = join(RAIZ, "reversiones.json");
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const orden = (xs) => [...new Set(xs)].sort((a, b) => a - b);
const COMENTARIO = "$comentario", COMMIT = /^[0-9a-f]{40}$/, NOMBRES = ["caminos.json", "carreras.json"]; // el segundo, el nombre de antes

/**
 * Lo que pidió un tramo cada vez que su camino apagó los niveles, como lo lee el sitio: sin evaluación o con una de solo algunas clases
 * (site/src/lib/terminado.ts y reversiones.ts). REVERSIONES: otro archivo, para las pruebas.
 */
export function reversionesDe(camino, tramo, archivo = process.env.REVERSIONES) {
  const todas = archivo ? leer(archivo) : historicas, suyas = Object.hasOwn(todas, camino) ? todas[camino] : [];
  return suyas.flatMap(({ armado, tramos }) => (Object.hasOwn(tramos, tramo) ? [{ armado, ...tramos[tramo] }] : []));
}

/** Lo mismo, separado: los tramos que no tenían evaluación los lee terminado.ts, y los que tenían una de solo algunas clases, reversiones.ts. */
export function loRevertido(camino, tramo, archivo) {
  const apagados = reversionesDe(camino, tramo, archivo);
  return {
    terminados: apagados.flatMap(({ armado, clases, programa, evaluacion }) => (evaluacion ? [] : [{ armado, clases, programa }])),
    revertidas: apagados.flatMap(({ armado, clases, optativas, evaluacion }) => (evaluacion ? [{ armado, clases, optativas, evaluacion }] : [])),
  };
}

/**
 * Lo que apagar los niveles hace pedir de más en un tramo, si es algo: null si no tiene clases para profundizar, si son todas y no
 * tiene evaluación, que se piden igual, o si su evaluación cubre todo el programa, que lo aprueba sola. Si son todas y la evaluación cubre algunas,
 * alcanzaba con aprobarla, y preguntaba por todas las que cubre: optativas lleva las demás. sinPublicar: clases que había que terminar y no se
 * podía. pasosDe(clase): los de una publicada.
 */
export function tramoRevertido(tramo, pasosDe) {
  const numeros = tramo.clases.map((c) => c.numero), optativas = orden(tramo.clases.filter((c) => c.nivel === "profundizar").map((c) => c.numero));
  if (!optativas.length) return null;
  const { clases, programa, evaluacion } = programaDeTramo(tramo, pasosDe, true), cubre = orden(tramo.evaluacion?.clases ?? []);
  if (evaluacion && (!cubre.length || numeros.every((n) => cubre.includes(n)))) return null;
  const todas = optativas.length === numeros.length;
  if (todas && !evaluacion) return null;
  const demas = todas ? {} : Object.fromEntries(Object.entries(clases).filter(([n]) => !evaluacion || !cubre.includes(Number(n)))), sinPublicar = Object.keys(demas).filter((n) => !demas[n].length).map(Number);
  const version = tramo.evaluacion?.lista_posiciones?.versiones?.at(-1).version;
  return { sinPublicar, clases: demas, programa, optativas: todas ? optativas.filter((n) => !cubre.includes(n)) : optativas, ...(evaluacion ? { evaluacion: { clases: cubre, ...(version ? { version } : {}) } } : {}) };
}

/** Un resumen de lo que dice una entrada, sin importar el orden de sus campos. Va escrito en ella: si algo cambia a mano, se nota. */
export function huellaDe({ huella: _, ...e }) {
  const enOrden = (x) => (Array.isArray(x) ? x.map(enOrden) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, enOrden(x[k])])) : x);
  return createHash("sha256").update(JSON.stringify(enOrden(e))).digest("hex").slice(0, 16);
}

/** Si caminos.json prendía los niveles de un repo, aunque entonces tuviera otro nombre. */
const prendia = (config, repo, cual) => {
  const linea = normalizarConfig(config).carreras?.find((c) => repoVigente(c.repo) === repo);
  if (!linea) throw new Error(`el caminos.json del sitio de --${cual} no tiene ese camino`);
  return linea.niveles === true;
};

/**
 * reversiones.json con una entrada nueva. antes y publicado: { version, config }, el version.json de cada sitio y el caminos.json de la app con que se
 * armó. repo: el del camino. repos y tramos: de qué commits salen y lo que pedía cada tramo (tramoRevertido).
 */
export function conReversion(todas, camino, { antes, publicado, repo, repos, tramos, ahora = Date.now() }) {
  for (const [cual, { version }] of Object.entries({ antes, publicado })) {
    if (!esFecha(version.armado)) throw new Error(`el version.json de --${cual} no dice cuándo se armó el sitio`);
    if (!COMMIT.test(version.app)) throw new Error(`el version.json de --${cual} no dice con qué commit de la app se armó el sitio`);
  }
  if (!prendia(antes.config, repo, "antes")) throw new Error(`el sitio de --antes no tenía prendidos los niveles de ${camino}`);
  if (prendia(publicado.config, repo, "publicado")) throw new Error(`el sitio de --publicado todavía tenía prendidos los niveles de ${camino}`);
  const desde = antes.version.armado, armado = publicado.version.armado;
  if (Date.parse(desde) >= Date.parse(armado)) throw new Error("el version.json de --antes no es anterior al de --publicado");
  if (Date.parse(armado) > ahora) throw new Error(`el version.json de --publicado dice que el sitio se armó en una fecha futura: ${armado}`);
  const ya = todas[camino] ?? [], ultima = ya.at(-1);
  if (ultima && Date.parse(desde) < Date.parse(ultima.armado)) throw new Error(`${camino} ya tiene registrado que se apagaron el ${ultima.armado}, y el version.json de --antes es de antes: van en orden, y una sola vez cada una`);
  if (!Object.keys(tramos).length) throw new Error(`apagar los niveles de ${camino} no hace pedir más en ningún tramo: no hace falta registrar nada`);
  const entrada = { desde, armado, app: { de: antes.version.app, a: publicado.version.app }, repos, tramos };
  return { ...todas, [camino]: [...ya, { ...entrada, huella: huellaDe(entrada) }] };
}

/**
 * Lo que hace dudar de que los dos sitios sean el último prendido y el primero apagado, según caminos.json entre los dos. cambios: los commits
 * que lo tocaron después del de --antes, del más viejo al último: [{ fecha, prendidos }]. → frases, sin ninguna si no se nota nada.
 */
export function avisosDeCiclo(cambios, armado) {
  const apagan = cambios.filter((c, i) => !c.prendidos && (i ? cambios[i - 1].prendidos : true)), avisos = [];
  if (apagan.length > 1) avisos.push(`aviso: entre los dos sitios los niveles se apagaron ${apagan.length} veces (${apagan.map((c) => c.fecha).join(", ")}). Cada una va aparte, con sus dos version.json y en orden. Si alguna llegó a publicarse, esta entrada está mal: sacala`);
  else if (apagan.length && Date.parse(armado) - Date.parse(apagan[0].fecha) > 3600_000) avisos.push(`aviso: los niveles se apagaron en el repo ${apagan[0].fecha} y el sitio de --publicado se armó ${armado}. Puede que no haya sido el primero que se publicó sin ellos. Si no podés verificar que lo fue, no registres el corte: sacá esta entrada`);
  return avisos;
}

/** Lo que está mal en reversiones.json: corta el validador, porque el sitio lo lee tal cual. */
export function erroresDeReversiones(datos, ahora = Date.now()) {
  const objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x), fecha = (x) => esFecha(x) && Date.parse(x) <= ahora;
  const numeros = (x) => Array.isArray(x) && x.length > 0 && x.every((n) => Number.isInteger(n) && n > 0) && orden(x).join() === x.join();
  const tramo = (t) => {
    if (!objeto(t) || !objeto(t.clases) || !numeros(t.programa) || !numeros(t.optativas)) return false;
    // Cada clase del programa se pedía, la cubría la evaluación o era para profundizar: si falta una, se aprobaría sin haberla hecho.
    const pide = Object.keys(t.clases), cubre = t.evaluacion?.clases ?? [], todas = [...pide.map(Number), ...cubre];
    if (!Object.entries(t.clases).every(([n, pasos]) => /^[1-9]\d*$/.test(n) && Array.isArray(pasos) && pasos.length > 0 && pasos.every((x) => typeof x === "string" && x) && new Set(pasos).size === pasos.length)) return false;
    if (t.evaluacion !== undefined && (!objeto(t.evaluacion) || !numeros(cubre) || pide.some((n) => cubre.includes(Number(n))) || ![undefined, "string"].includes(t.evaluacion.version === undefined ? undefined : typeof t.evaluacion.version))) return false;
    return todas.some((n) => !t.optativas.includes(n)) && !pide.some((n) => t.optativas.includes(Number(n))) && [...pide.map(Number), ...t.optativas].every((n) => t.programa.includes(n))
      && t.programa.every((n) => t.optativas.includes(n) || todas.includes(n));
  };
  const queFalla = (e, previa) => {
    if (!objeto(e) || !fecha(e.desde) || !fecha(e.armado) || !(Date.parse(e.desde) < Date.parse(e.armado))) return "desde y armado van en UTC, en ese orden y sin fechas futuras";
    if (previa && Date.parse(e.desde) < Date.parse(previa.armado)) return "van en orden, de la más vieja a la última";
    if (!objeto(e.app) || ![e.app.de, e.app.a].every((x) => COMMIT.test(x)) || e.app.de === e.app.a) return "app lleva los dos commits de la app";
    if (!objeto(e.repos) || !Object.keys(e.repos).length || !Object.entries(e.repos).every(([r, c]) => /^[^/\s]+\/[^/\s]+$/.test(r) && COMMIT.test(c))) return "repos lleva el commit de cada repo de donde sale";
    if (!objeto(e.tramos) || !Object.keys(e.tramos).length) return "falta tramos";
    const mal = Object.keys(e.tramos).filter((id) => !tramo(e.tramos[id]));
    return mal.length ? `${mal.join(", ")}: va clases, cada una que se pedía con sus pasos; programa y optativas, sus números en orden; y evaluacion, si cubría solo algunas. Cada clase del programa va en alguna de las tres` : e.huella === huellaDe(e) ? "" : "cambió después de escribirse, y su huella no coincide";
  };
  return Object.entries(datos).flatMap(([camino, entradas]) => {
    if (camino === COMENTARIO) return [];
    if (!/^[^/\s]+$/.test(camino) || !Array.isArray(entradas) || !entradas.length) return [`reversiones.json: ${camino}: va el id del camino y una lista`];
    return entradas.flatMap((e, i) => { const falla = queFalla(e, entradas[i - 1]); return falla ? [`reversiones.json: ${camino}, entrada ${i + 1}: ${falla}. Se escriben con node tools/reversion.mjs`] : []; });
  });
}

/**
 * Lo que nombra el registro y no está en el contenido: un tramo que no pide el camino, o una versión que no tuvo su evaluación. dirs: las
 * carpetas de los caminos que hay a mano. bases: repo → carpeta. todos: si están todos los de la app, y entonces uno que falta es un error.
 */
export function erroresDeNombres(datos, dirs, bases, todos) {
  const planes = new Map(dirs.map((dir) => { const plan = conReposVigentes(normalizarPlan(leer(join(dir, planDeCamino(dir))))); return [plan.id, { dir, plan }]; }));
  return Object.entries(datos).flatMap(([camino, entradas]) => {
    if (camino === COMENTARIO) return [];
    if (!planes.has(camino)) return todos ? [`reversiones.json: ${camino}: la app no tiene ese camino`] : [];
    const { dir, plan } = planes.get(camino);
    return entradas.flatMap(({ tramos }, i) => Object.entries(tramos).flatMap(([id, { evaluacion }]) => {
      const donde = `reversiones.json: ${camino}, entrada ${i + 1}: ${id}`, m = plan.materias.find((x) => x.id === id);
      if (!m) return [`${donde} no está en el plan del camino`];
      const raiz = m.desde ? bases.get(m.desde) : dir, suya = raiz && dirTramo(raiz, id);
      if (!suya || !tieneTramo(suya) || !evaluacion?.version) return [];
      return leer(rutaTramo(suya)).evaluacion?.lista_posiciones?.versiones?.some((v) => v.version === evaluacion.version) ? [] : [`${donde}: su evaluación no tuvo ninguna versión ${evaluacion.version}`];
    }));
  });
}

/** El control que corre el validador. */
export function revisarReversiones(dirs = [], bases = new Map(), todos = false) {
  const datos = leer(process.env.REVERSIONES || ARCHIVO_REVERSIONES), errores = erroresDeReversiones(datos);
  return errores.length ? errores : erroresDeNombres(datos, dirs, bases, todos);
}

const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });

/** Los archivos .json de un repo en un commit, en una carpeta nueva adentro de tmp. El clon no se toca. */
function enCommit({ repo, dir }, commit, tmp) {
  if (!COMMIT.test(commit)) throw new Error(`el version.json de --antes no dice con qué commit de ${repo} se armó el sitio`);
  const destino = mkdtempSync(join(tmp, "repo-"));
  try {
    const tar = execFileSync("git", ["-C", dir, "archive", commit, "--", ":(glob)**/*.json"], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
    execFileSync("tar", ["-x", "-C", destino], { input: tar });
  } catch {
    throw new Error(`en ${dir} no está el commit ${commit} de ${repo}`);
  }
  return destino;
}

/** Lo que pedía cada tramo del plan de un camino con los niveles prendidos. dirs: la carpeta de cada repo. → { tramos, sinPublicar }. */
export function tramosRevertidos(dirCamino, dirs) {
  const plan = conReposVigentes(normalizarPlan(leer(join(dirCamino, planDeCamino(dirCamino))))), tramos = {}, sinPublicar = [];
  for (const { id, desde } of plan.materias) {
    const raiz = desde ? dirs[desde] : dirCamino;
    if (!raiz) throw new Error(`${id} sale de ${desde}, y ese repo no está en caminos.json`);
    const dir = dirTramo(raiz, id);
    if (!tieneTramo(dir)) continue;
    const suyo = tramoRevertido(leer(rutaTramo(dir)), (c) => leer(join(dir, "clases", c.carpeta, "clase.json")).pasos.map((p) => p.id));
    if (!suyo) continue;
    const { sinPublicar: faltan, ...lo } = suyo;
    if (faltan.length) sinPublicar.push([id, faltan]);
    else tramos[id] = lo;
  }
  return { tramos, sinPublicar, id: plan.id };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const resto = process.argv.slice(2), opcion = (n) => (resto.includes(n) ? resto[resto.indexOf(n) + 1] : undefined);
  const [camino, antes, publicado] = ["--camino", "--antes", "--publicado"].map(opcion);
  if (!camino || !antes || !publicado) {
    console.error("Uso: node tools/reversion.mjs --camino <id> --antes <version.json con los niveles prendidos> --publicado <version.json del primer armado publicado con los niveles apagados>");
    process.exit(2);
  }
  const tmp = mkdtempSync(join(tmpdir(), "reversion-"));
  try {
    const archivo = process.env.REVERSIONES || ARCHIVO_REVERSIONES, app = process.env.REPO_DE_LA_APP || RAIZ;
    const configEn = (commit) => { for (const nombre of NOMBRES) try { return JSON.parse(git(app, "show", `${commit}:${nombre}`)); } catch { /* sigue con el otro nombre */ } };
    const deLaApp = (version, cual) => {
      if (!COMMIT.test(version.app)) throw new Error(`el version.json de --${cual} no dice con qué commit de la app se armó el sitio`);
      const config = configEn(version.app);
      if (!config) throw new Error(`en este repo no está el commit ${version.app} de la app, el de --${cual}`);
      return config;
    };
    const sitios = Object.fromEntries([["antes", antes], ["publicado", publicado]].map(([cual, ruta]) => { const version = leer(ruta); return [cual, { version, config: deLaApp(version, cual) }]; }));
    // Los commits salen de --antes; las carpetas, de los clones de hoy.
    const bases = basesConfiguradas(), commit = (r) => Object.entries(sitios.antes.version.repos ?? {}).find(([x]) => repoVigente(x) === r.repo)?.[1];
    const suyo = configuradas().map((c) => ({ ...c, plan: existsSync(c.dir) && planDeCamino(c.dir) })).find((c) => c.plan && leer(join(c.dir, c.plan)).id === camino);
    if (!suyo) throw new Error(`no está el camino ${camino} entre los de la app (caminos.json), o falta su carpeta`);
    const dirCamino = enCommit(suyo, commit(suyo), tmp), dirs = Object.fromEntries(bases.map((b) => [b.repo, existsSync(b.dir) && commit(b) ? enCommit(b, commit(b), tmp) : undefined]));
    const { tramos, sinPublicar } = tramosRevertidos(dirCamino, dirs), usados = [suyo, ...bases.filter((b) => dirs[b.repo])];
    const nuevas = conReversion(leer(archivo), camino, { ...sitios, repo: suyo.repo, repos: Object.fromEntries(usados.map((r) => [r.repo, commit(r)])), tramos });
    const errores = erroresDeReversiones(nuevas);
    if (errores.length) throw new Error(errores.join("\n"));
    writeFileSync(archivo, `${JSON.stringify(nuevas, null, 2)}\n`);
    const e = nuevas[camino].at(-1);
    console.log(`${camino}: el último sitio con los niveles prendidos se armó ${e.desde}, y el primero sin ellos, ${e.armado}. Tramos: ${Object.keys(e.tramos).join(", ")}`);
    const cambios = git(app, "log", "--first-parent", "--reverse", "--format=%H %cI", `${e.app.de}..${e.app.a}`, "--", ...NOMBRES).split("\n").filter(Boolean).flatMap((x) => {
      const [commit, fecha] = x.split(" ");
      try { return [{ fecha: new Date(fecha).toISOString(), prendidos: prendia(configEn(commit), suyo.repo, "publicado") }]; } catch { return []; }
    });
    for (const a of avisosDeCiclo(cambios, e.armado)) console.warn(a);
    for (const [id, faltan] of sinPublicar) console.warn(`aviso: ${id} no va: con los niveles prendidos pedía clases sin publicar (${faltan.join(", ")}), y nadie lo pudo aprobar`);
    console.log("Esta entrada vale solo si --publicado es el version.json del primer armado publicado con los niveles apagados, y --antes, el del último con los niveles prendidos. La herramienta no lo comprueba, y que no avise nada no lo prueba. Si no podés verificarlo, sacala del registro.");
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
