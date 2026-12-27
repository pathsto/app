#!/usr/bin/env node
// Lo que pedía un tramo en un camino antes de ampliar su evaluación (programas-historicos.json; docs/evaluacion.md, «Ampliar una
// evaluación»). Va en dos partes:
//
//   node tools/programa-historico.mjs <carpeta del tramo, como está> --camino <id> --provisoria <fecha ISO> [--con-niveles]
//       Antes de publicar la ampliación. Suma la entrada con lo que se pide hoy y una fecha provisoria, que no puede ser futura:
//       todo lo anterior a ella es seguro de antes del cambio. Si varios caminos piden ese tramo, va una vez por cada uno.
//       --con-niveles, si ese camino los tiene prendidos: entonces las clases para profundizar no se piden.
//       La ampliación es la versión que sigue: si antes sale otra, se borra la entrada y se hace de nuevo.
//
//   node tools/programa-historico.mjs <carpeta del tramo ampliado> --camino <id> --efectiva <fecha ISO> --publicado <version.json> [--a <versión>]
//       Cuando ya se ve publicada. version.json es el que sirve el sitio, bajado en ese momento, y efectiva, cuándo se bajó. La
//       carpeta es la del repo en el commit que dice ese archivo. Sirve también si después salió otra versión: con --a se elige cuál,
//       si hay más de una ampliación con la fecha provisoria.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import historicos from "../programas-historicos.json" with { type: "json" };
import { exigeClases } from "./alcance-historico.mjs";
import { ampliaciones, ARCHIVO_PROGRAMAS, loDemas, proximas } from "./ampliaciones.mjs";
import { conReposVigentes } from "./carrera.mjs";
import { archivoTramo, planDeCamino } from "./formato.mjs";

const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

/** Las entradas de un tramo en un camino, para el build del sitio. PROGRAMAS_HISTORICOS: otro archivo, para las pruebas. */
export function programasHistoricos(camino, tramo, archivo = process.env.PROGRAMAS_HISTORICOS) {
  const todos = archivo ? leer(archivo) : historicos, clave = `${camino}/${tramo}`;
  return Object.hasOwn(todos, clave) ? todos[clave] : undefined;
}

export const esFecha = (x) => /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(x) && Number.isFinite(Date.parse(x));
export function fechaPasada(opcion, x, ahora) {
  if (!esFecha(x)) throw new Error(`--${opcion} tiene que ser una fecha con hora en UTC, como 2026-12-27T04:42:03Z: ${x}`);
  if (Date.parse(x) > ahora) throw new Error(`--${opcion} no puede ser una fecha futura: ${x}`);
}

/** El id del camino o de la base donde está escrito un tramo. Vacío si la carpeta no es de ninguno. */
const ambitoDe = (dir) => { const raiz = dirname(dirname(resolve(dir))), plan = join(raiz, planDeCamino(raiz) ?? "base.json"); return existsSync(plan) ? leer(plan).id : ""; };

/**
 * Qué pide el tramo de esa carpeta, por cada evaluación parcial suya que deja de alcanzar si la próxima versión amplía: casi siempre
 * una, la de hoy, que va última. Tira si la de hoy no dice qué clases cubre o si no tiene versiones. ambito: el del tramo.
 */
export function programasDe(dir, hasta, conNiveles = false, ambito = ambitoDe(dir)) {
  if (!esFecha(hasta)) throw new Error(`va una fecha con hora en UTC, como 2026-12-27T04:42:03Z: ${hasta}`);
  const { id = "", clases, evaluacion } = leer(join(dir, archivoTramo(dir))), cubre = [...(evaluacion?.clases ?? [])].sort((x, y) => x - y);
  if (!cubre.length) throw new Error(`${dir}: su evaluación no cubría solo algunas clases`);
  const versiones = evaluacion.lista_posiciones?.versiones, de = versiones?.at(-1).version;
  if (!de) throw new Error(`${dir}: su evaluación no tiene versiones; van antes, con node tools/versionar-evaluacion.mjs`);
  const plan = clases.map((c) => c.numero), exige = exigeClases(ambito, id), son = (x) => x.evaluadas.join() === cubre.join();
  if (ampliaciones(versiones, plan, exige).some(son)) throw new Error(`${dir}: esas clases ya se ampliaron una vez y se volvió atrás; no se pueden ampliar de nuevo (docs/evaluacion.md, «Ampliar una evaluación»)`);
  const van = proximas(versiones, plan, exige), deHoy = van.find(son);
  if (!deHoy) throw new Error(`${dir}: su evaluación cubría el tramo entero: esa aprobación se conserva sola y no hace falta registrar nada`);
  return [...van.filter((x) => !son(x)), deHoy].map((x) => ({ de: x.de, a: x.a, ambito, hasta, evaluadas: x.evaluadas, clases: loDemas(dir, clases, x.evaluadas, conNiveles) }));
}

/** La de la evaluación de hoy. */
export const programaDe = (...args) => programasDe(...args).at(-1);

/** programas-historicos.json con las entradas provisorias de la próxima ampliación. */
export function conProvisoria(todos, clave, dir, fecha, { conNiveles = false, ambito, ahora = Date.now() } = {}) {
  fechaPasada("provisoria", fecha, ahora);
  const ya = todos[clave] ?? [], van = programasDe(dir, fecha, conNiveles, ambito), nuevas = van.filter((x) => !ya.some((e) => e.de === x.de && e.a === x.a));
  if (!nuevas.length) throw new Error(`${clave} ya tiene la ampliación de la versión ${van.at(-1).de} a la ${van.at(-1).a}`);
  return { ...todos, [clave]: [...ya, ...nuevas.map(({ de, a, ambito: suyo, hasta, ...x }) => ({ de, a, ambito: suyo, hasta, provisoria: true, ...x }))] };
}

/**
 * programas-historicos.json con la fecha efectiva de una ampliación que está en el mapa de la carpeta: la que tiene la fecha
 * provisoria, o la versión `a` si hay más de una. publicado: el version.json del sitio; repo y commit: los de la carpeta. Tira si
 * ese sitio no es el que tiene la ampliación: la hora del merge no alcanza.
 */
export function conEfectiva(todos, clave, dir, fecha, { publicado, repo, commit, a, ahora = Date.now() }) {
  fechaPasada("efectiva", fecha, ahora);
  const enElMapa = (leer(join(dir, archivoTramo(dir))).evaluacion?.lista_posiciones?.versiones ?? []).map((v) => v.version);
  const suyas = (todos[clave] ?? []).filter((e) => e.provisoria && enElMapa.includes(e.a) && (!a || e.a === a)), cuales = [...new Set(suyas.map((e) => e.a))];
  if (!suyas.length) throw new Error(`${clave} no tiene una fecha provisoria para ${a ? `la versión ${a}` : "ninguna versión del mapa de esa carpeta"}`);
  if (cuales.length > 1) throw new Error(`${clave} tiene una fecha provisoria para las versiones ${cuales.join(" y ")}: va --a con la que se comprobó`);
  if (!publicado?.repos?.[repo]) throw new Error(`version.json no dice con qué commit de ${repo} se armó el sitio`);
  if (publicado.repos[repo] !== commit) throw new Error(`el sitio salió con el commit ${publicado.repos[repo]} de ${repo}, y la carpeta está en ${commit}`);
  if (!esFecha(publicado.armado)) throw new Error("version.json no dice cuándo se armó el sitio");
  if (Date.parse(fecha) < Date.parse(publicado.armado)) throw new Error(`el sitio se armó ${publicado.armado}, después de ${fecha}: van el version.json y la hora de la misma consulta`);
  const tarde = suyas.find((e) => Date.parse(fecha) < Date.parse(e.hasta));
  if (tarde) throw new Error(`la fecha efectiva no puede ser anterior a la provisoria (${tarde.hasta})`);
  return { ...todos, [clave]: todos[clave].map((e) => { if (!suyas.includes(e)) return e; const { provisoria: _, ...x } = e; return { ...x, hasta: fecha }; }) };
}

export const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } }).trim();

/** El repo de contenido de una carpeta, como lo dice version.json, y su commit. Tira si el tramo tiene cambios sin guardar. */
export function repoDe(carpeta) {
  const raiz = dirname(dirname(carpeta)), plan = planDeCamino(raiz) ?? "base.json";
  if (git(carpeta, "status", "--porcelain", "--", ".")) throw new Error(`${carpeta} tiene cambios sin guardar en Git`);
  return { repo: conReposVigentes(leer(join(raiz, plan))).repo, commit: git(carpeta, "rev-parse", "HEAD") };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...resto] = process.argv.slice(2), opcion = (n) => (resto.includes(n) ? resto[resto.indexOf(n) + 1] : undefined);
  const camino = opcion("--camino"), provisoria = opcion("--provisoria"), efectiva = opcion("--efectiva"), publicado = opcion("--publicado");
  if (!dir || !existsSync(dir) || !camino || !provisoria === !efectiva || !efectiva !== !publicado) {
    console.error("Uso: node tools/programa-historico.mjs <carpeta del tramo, como está> --camino <id> --provisoria <fecha ISO> [--con-niveles]\n     node tools/programa-historico.mjs <carpeta del tramo ampliado> --camino <id> --efectiva <fecha ISO> --publicado <version.json> [--a <versión>]");
    process.exit(2);
  }
  try {
    const archivo = process.env.PROGRAMAS_HISTORICOS || ARCHIVO_PROGRAMAS, carpeta = resolve(dir), todos = leer(archivo), { id } = leer(join(carpeta, archivoTramo(carpeta)));
    // Una clave que no es de ningún tramo no la lee nadie, y no se nota.
    const raiz = dirname(dirname(carpeta)), plan = planDeCamino(raiz), suyo = leer(join(raiz, plan ?? "base.json")).id, clave = `${camino}/${id}`;
    if (plan && suyo !== camino) throw new Error(`esa carpeta es del camino ${suyo}, no de ${camino}`);
    const nuevos = provisoria ? conProvisoria(todos, clave, carpeta, provisoria, { conNiveles: resto.includes("--con-niveles"), ambito: suyo }) : conEfectiva(todos, clave, carpeta, efectiva, { publicado: leer(publicado), a: opcion("--a"), ...repoDe(carpeta) });
    writeFileSync(archivo, `${JSON.stringify(nuevos, null, 2)}\n`);
    for (const e of nuevos[clave].filter((x) => !(todos[clave] ?? []).includes(x))) {
      const sin = Object.keys(e.clases).filter((n) => !e.clases[n].length);
      console.log(`${clave}, de la versión ${e.de} a la ${e.a}: evaluaba ${e.evaluadas.join(", ")} y pedía además ${Object.keys(e.clases).join(", ") || "ninguna"}. ${provisoria ? "Fecha provisoria" : "Fecha efectiva"}: ${e.hasta}${provisoria && sin.length ? `\nSin publicar: ${sin.join(", ")}. Mientras falten, nadie puede tener aprobado el tramo. Si se publican antes de ampliar, se borra esta entrada y se hace de nuevo` : ""}`);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
