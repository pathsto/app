#!/usr/bin/env node
// Lo que pedía un tramo en un camino antes de ampliar su evaluación (programas-historicos.json; docs/evaluacion.md, «Ampliar una
// evaluación»). Va en dos partes:
//
//   node tools/programa-historico.mjs <carpeta del tramo, como está> --camino <id> --provisoria <fecha ISO> [--con-niveles] [--a <versión>]
//       Antes de publicar la ampliación. Suma la entrada con lo que se pide hoy y una fecha provisoria, que no puede ser futura:
//       todo lo anterior a ella es seguro de antes del cambio. Si varios caminos piden ese tramo, va una vez por cada uno.
//       --con-niveles, si ese camino los tiene prendidos: entonces las clases para profundizar no se piden.
//       --a, si entre esta versión y la que amplía hay otra; si no, es la que sigue.
//
//   node tools/programa-historico.mjs <carpeta del tramo ampliado> --camino <id> --efectiva <fecha ISO> --publicado <version.json>
//       Cuando ya se ve publicada. version.json es el que sirve el sitio, bajado en ese momento, y efectiva, cuándo se bajó. La
//       carpeta es la del repo en el commit que dice ese archivo.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import historicos from "../programas-historicos.json" with { type: "json" };
import { archivoTramo, planDeCamino } from "./formato.mjs";

export const ARCHIVO_PROGRAMAS = join(dirname(dirname(fileURLToPath(import.meta.url))), "programas-historicos.json");
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

/** Las entradas de un tramo en un camino, para el build del sitio. PROGRAMAS_HISTORICOS: otro archivo, para las pruebas. */
export function programasHistoricos(camino, tramo, archivo = process.env.PROGRAMAS_HISTORICOS) {
  const todos = archivo ? leer(archivo) : historicos, clave = `${camino}/${tramo}`;
  return Object.hasOwn(todos, clave) ? todos[clave] : undefined;
}

const esFecha = (x) => /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(x) && Number.isFinite(Date.parse(x));
function fechaPasada(opcion, x, ahora) {
  if (!esFecha(x)) throw new Error(`--${opcion} tiene que ser una fecha con hora en UTC, como 2026-12-27T04:42:03Z: ${x}`);
  if (Date.parse(x) > ahora) throw new Error(`--${opcion} no puede ser una fecha futura: ${x}`);
}

/** Qué pide el tramo de esa carpeta. Tira si la evaluación no dice qué clases cubre, si no tiene versiones, o si pide una clase sin publicar: nadie pudo aprobarlo. */
export function programaDe(dir, hasta, conNiveles = false, a) {
  if (!esFecha(hasta)) throw new Error(`va una fecha con hora en UTC, como 2026-12-27T04:42:03Z: ${hasta}`);
  const { clases, evaluacion } = leer(join(dir, archivoTramo(dir))), cubre = evaluacion?.clases;
  if (!cubre?.length) throw new Error(`${dir}: su evaluación no cubría solo algunas clases`);
  const de = evaluacion.lista_posiciones?.versiones.at(-1).version;
  if (!de) throw new Error(`${dir}: su evaluación no tiene versiones; van antes, con node tools/versionar-evaluacion.mjs`);
  const conNivel = clases.map((c) => ({ ...c, profunda: conNiveles && c.nivel === "profundizar" }));
  const pide = conNivel.filter((c) => !cubre.includes(c.numero) && !c.profunda);
  const sin = pide.filter((c) => !c.carpeta).map((c) => c.numero);
  if (sin.length) throw new Error(`${dir}: pedía clases sin publicar (${sin.join(", ")}): nadie pudo aprobarlo`);
  const pasos = (c) => leer(join(dir, "clases", c.carpeta, "clase.json")).pasos.map((p) => p.id);
  return { de, a: a ?? String(Number(de) + 1), hasta, evaluadas: [...cubre].sort((x, y) => x - y), clases: Object.fromEntries(pide.map((c) => [c.numero, pasos(c)])) };
}

/** programas-historicos.json con una entrada provisoria más. */
export function conProvisoria(todos, clave, dir, fecha, { conNiveles = false, a, ahora = Date.now() } = {}) {
  fechaPasada("provisoria", fecha, ahora);
  const { hasta, ...programa } = programaDe(dir, fecha, conNiveles, a), ya = todos[clave] ?? [];
  if (ya.some((e) => e.de === programa.de && e.a === programa.a)) throw new Error(`${clave} ya tiene la ampliación de la versión ${programa.de} a la ${programa.a}`);
  return { ...todos, [clave]: [...ya, { de: programa.de, a: programa.a, hasta, provisoria: true, evaluadas: programa.evaluadas, clases: programa.clases }] };
}

/**
 * programas-historicos.json con la fecha efectiva de la última versión del tramo. publicado: el version.json del sitio; repo y
 * commit: los de la carpeta. Tira si ese sitio no es el que publicó la ampliación: la hora del merge no alcanza.
 */
export function conEfectiva(todos, clave, dir, fecha, { publicado, repo, commit, ahora = Date.now() }) {
  fechaPasada("efectiva", fecha, ahora);
  const a = leer(join(dir, archivoTramo(dir))).evaluacion?.lista_posiciones?.versiones.at(-1).version;
  const suyas = (todos[clave] ?? []).filter((e) => e.a === a && e.provisoria);
  if (!suyas.length) throw new Error(`${clave} no tiene una fecha provisoria para la versión ${a}, que es la de esa carpeta`);
  if (!publicado?.repos?.[repo]) throw new Error(`version.json no dice con qué commit de ${repo} se armó el sitio`);
  if (publicado.repos[repo] !== commit) throw new Error(`el sitio salió con el commit ${publicado.repos[repo]} de ${repo}, y la carpeta está en ${commit}`);
  if (!esFecha(publicado.armado)) throw new Error("version.json no dice cuándo se armó el sitio");
  if (Date.parse(fecha) < Date.parse(publicado.armado)) throw new Error(`el sitio se armó ${publicado.armado}, después de ${fecha}: van el version.json y la hora de la misma consulta`);
  const tarde = suyas.find((e) => Date.parse(fecha) < Date.parse(e.hasta));
  if (tarde) throw new Error(`la fecha efectiva no puede ser anterior a la provisoria (${tarde.hasta})`);
  return { ...todos, [clave]: todos[clave].map((e) => { if (!suyas.includes(e)) return e; const { provisoria: _, ...x } = e; return { ...x, hasta: fecha }; }) };
}

const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } }).trim();

/** El repo de contenido de una carpeta, como lo dice version.json, y su commit. Tira si el tramo tiene cambios sin guardar. */
function repoDe(carpeta) {
  const raiz = dirname(dirname(carpeta)), plan = planDeCamino(raiz) ?? "base.json";
  if (git(carpeta, "status", "--porcelain", "--", ".")) throw new Error(`${carpeta} tiene cambios sin guardar en Git`);
  return { repo: leer(join(raiz, plan)).repo, commit: git(carpeta, "rev-parse", "HEAD") };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...resto] = process.argv.slice(2), opcion = (n) => (resto.includes(n) ? resto[resto.indexOf(n) + 1] : undefined);
  const camino = opcion("--camino"), provisoria = opcion("--provisoria"), efectiva = opcion("--efectiva"), publicado = opcion("--publicado");
  if (!dir || !existsSync(dir) || !camino || !provisoria === !efectiva || !efectiva !== !publicado) {
    console.error("Uso: node tools/programa-historico.mjs <carpeta del tramo, como está> --camino <id> --provisoria <fecha ISO> [--con-niveles] [--a <versión>]\n     node tools/programa-historico.mjs <carpeta del tramo ampliado> --camino <id> --efectiva <fecha ISO> --publicado <version.json>");
    process.exit(2);
  }
  try {
    const archivo = process.env.PROGRAMAS_HISTORICOS || ARCHIVO_PROGRAMAS, carpeta = resolve(dir), todos = leer(archivo), { id } = leer(join(carpeta, archivoTramo(carpeta)));
    // Una clave que no es de ningún tramo no la lee nadie, y no se nota.
    const raiz = dirname(dirname(carpeta)), plan = planDeCamino(raiz), clave = `${camino}/${id}`;
    if (plan && leer(join(raiz, plan)).id !== camino) throw new Error(`esa carpeta es del camino ${leer(join(raiz, plan)).id}, no de ${camino}`);
    const nuevos = provisoria ? conProvisoria(todos, clave, carpeta, provisoria, { conNiveles: resto.includes("--con-niveles"), a: opcion("--a") }) : conEfectiva(todos, clave, carpeta, efectiva, { publicado: leer(publicado), ...repoDe(carpeta) });
    writeFileSync(archivo, `${JSON.stringify(nuevos, null, 2)}\n`);
    const e = nuevos[clave].at(-1);
    console.log(`${clave}, de la versión ${e.de} a la ${e.a}: evaluaba ${e.evaluadas.join(", ")} y pedía además ${Object.keys(e.clases).join(", ") || "ninguna"}. ${provisoria ? "Fecha provisoria" : "Fecha efectiva"}: ${provisoria ?? efectiva}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
