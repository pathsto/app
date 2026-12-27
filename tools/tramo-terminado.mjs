#!/usr/bin/env node
// Lo que pedía un tramo sin evaluación en un camino antes de un cambio que lo hace pedir más: una clase nueva, un paso, una que
// pasó a esencial o una evaluación (tramos-terminados.json; docs/formato.md, «Un tramo aprobado sigue aprobado»).
//
//   node tools/tramo-terminado.mjs <carpeta del tramo, con el cambio> --camino <id> --antes <commit> --efectiva <fecha ISO> --publicado <version.json> [--con-niveles]
//       Cuando el cambio ya se ve publicado. antes: el commit que tenía el sitio hasta entonces, de donde se lee lo que pedía.
//       version.json es el que sirve el sitio, bajado en ese momento, y efectiva, cuándo se bajó. La carpeta es la del repo en
//       el commit que dice ese archivo. Va una vez por cada camino que pide el tramo.
//       --con-niveles, si ese camino los tiene prendidos: entonces las clases para profundizar no se piden.
//
//   node tools/tramo-terminado.mjs <carpeta del tramo, con el cambio> --camino <id> --vuelta <fecha ISO> [--con-niveles]
//       Antes de publicar un cambio que vuelve a pedir lo mismo que antes. Desde esa fecha, terminarlo vuelve a valer.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import historicos from "../tramos-terminados.json" with { type: "json" };
import { conReposVigentes } from "./carrera.mjs";
import { archivoTramo, dirTramo, normalizarPlan, planDeCamino, rutaTramo, tieneTramo } from "./formato.mjs";
import { fechaPasada, git, repoDe } from "./programa-historico.mjs";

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

const nombra = (p) => `${orden(Object.keys(p.clases).map(Number)).join()}|${orden(p.programa).join()}`;
const pide = (p) => JSON.stringify([orden(Object.keys(p.clases).map(Number)).map((n) => [n, [...p.clases[n]].sort()]), !!p.evaluacion]);
/** Si nombran las mismas clases: la marca que guarda el navegador no los distingue. */
export const mismasClases = (a, b) => nombra(a) === nombra(b);
const pideMas = (hoy, antes) => (hoy.evaluacion && !antes.evaluacion) || Object.entries(hoy.clases).some(([n, pasos]) => !antes.clases[n] || pasos.some((x) => !antes.clases[n].includes(x)));

/**
 * Las entradas de un tramo en un camino, como las lee el sitio (site/src/lib/terminado.ts). hoy(): lo que pide hoy (programaDeTramo).
 * tarde: si no vale una marca de esas clases guardada desde el cambio. Si el cambio dejó las mismas clases, y solo sumó un paso o una
 * evaluación, mientras el tramo siga como quedó. TRAMOS_TERMINADOS: otro archivo, para las pruebas.
 */
export function terminadosHistoricos(camino, tramo, hoy, archivo = process.env.TRAMOS_TERMINADOS) {
  const todos = archivo ? leer(archivo) : historicos, clave = `${camino}/${tramo}`;
  if (!Object.hasOwn(todos, clave)) return undefined;
  return todos[clave].map(({ hasta, vuelta, clases, programa, despues }) => ({ hasta, ...(vuelta ? { vuelta } : {}), clases, programa, ...(!mismasClases({ clases, programa }, despues) || despues.evaluacion || pide(hoy()) === pide(despues) ? { tarde: true } : {}) }));
}

const enCarpeta = (dir, conNiveles) => programaDeTramo(leer(join(dir, archivoTramo(dir))), (c) => leer(join(dir, "clases", c.carpeta, "clase.json")).pasos.map((p) => p.id), conNiveles);

/** tramos-terminados.json con la entrada de un cambio publicado. antes y hoy: lo que pedía y lo que pide (programaDeTramo). */
export function conTerminado(todos, clave, antes, hoy, fecha, { publicado, repo, de, a, ahora = Date.now() }) {
  fechaPasada("efectiva", fecha, ahora);
  if (antes.evaluacion) throw new Error(`${clave} ya tenía una evaluación en ${de}: ampliarla se registra con tools/programa-historico.mjs`);
  const sin = Object.keys(antes.clases).filter((n) => !antes.clases[n].length);
  if (!Object.keys(antes.clases).length || sin.length) throw new Error(`${clave} pedía clases sin publicar en ${de}${sin.length ? ` (${sin.join(", ")})` : ""}: nadie lo pudo terminar`);
  if (!pideMas(hoy, antes)) throw new Error(`${clave} no pide nada más que en ${de}: quien lo terminó lo sigue teniendo, y no hace falta registrar nada`);
  if (!publicado?.repos?.[repo]) throw new Error(`version.json no dice con qué commit de ${repo} se armó el sitio`);
  if (publicado.repos[repo] !== a) throw new Error(`el sitio salió con el commit ${publicado.repos[repo]} de ${repo}, y la carpeta está en ${a}`);
  if (!Number.isFinite(Date.parse(publicado.armado))) throw new Error("version.json no dice cuándo se armó el sitio");
  if (Date.parse(fecha) < Date.parse(publicado.armado)) throw new Error(`el sitio se armó ${publicado.armado}, después de ${fecha}: van el version.json y la hora de la misma consulta`);
  const ya = todos[clave] ?? [], ultima = ya.at(-1);
  if (ultima && Date.parse(fecha) <= Date.parse(ultima.hasta)) throw new Error(`${clave} ya tiene un cambio del ${ultima.hasta}: van en orden`);
  const abierta = ya.find((e) => mismasClases(e, antes) && !mismasClases(e, e.despues) && !e.vuelta);
  if (abierta) throw new Error(`${clave} ya había dejado de pedir eso el ${abierta.hasta}: falta registrar cuándo volvió, con --vuelta`);
  return { ...todos, [clave]: [...ya, { hasta: fecha, clases: antes.clases, programa: antes.programa, despues: hoy, repo, de, a }] };
}

/** Las entradas cerradas por un cambio que hoy se deshizo: el tramo vuelve a pedir esas clases, sin evaluación. */
const vuelven = (entradas, hoy) => entradas.filter((e) => !e.vuelta && !hoy.evaluacion && mismasClases(e, hoy) && (!mismasClases(e, e.despues) || e.despues.evaluacion));

export function conVuelta(todos, clave, hoy, fecha, ahora = Date.now()) {
  fechaPasada("vuelta", fecha, ahora);
  const suyas = vuelven(todos[clave] ?? [], hoy);
  if (!suyas.length) throw new Error(`${clave} no vuelve a pedir nada de lo registrado`);
  if (suyas.some((e) => Date.parse(fecha) <= Date.parse(e.hasta))) throw new Error("la vuelta no puede ser anterior al cambio");
  return { ...todos, [clave]: todos[clave].map((e) => (suyas.includes(e) ? { ...e, vuelta: fecha } : e)) };
}

/** Lo que le falta a tramos-terminados.json. */
export function erroresDeTerminados(datos) {
  const errores = [], numeros = (x) => Array.isArray(x) && x.length > 0 && x.every(Number.isInteger), fecha = (x) => typeof x === "string" && Number.isFinite(Date.parse(x));
  const programa = (p) => !!p?.clases && typeof p.clases === "object" && !Array.isArray(p.clases) && Object.entries(p.clases).every(([n, pasos]) => /^[1-9]\d*$/.test(n) && Array.isArray(pasos) && pasos.every((x) => typeof x === "string")) && numeros(p.programa);
  for (const [clave, entradas] of Object.entries(datos)) {
    if (clave === COMENTARIO) continue;
    if (!/^[^/]+\/[^/]+$/.test(clave) || !Array.isArray(entradas)) { errores.push(`tramos-terminados.json: ${clave}: va "<id del camino>/<tramo>" y una lista`); continue; }
    for (const e of entradas) if (!fecha(e?.hasta) || (e.vuelta !== undefined && !(fecha(e.vuelta) && Date.parse(e.vuelta) > Date.parse(e.hasta))) || !programa(e) || !programa(e.despues) || !Object.keys(e.clases).length || Object.values(e.clases).some((x) => !x.length)) errores.push(`tramos-terminados.json: ${clave}: a una entrada le falta hasta, clases con sus pasos, programa o despues, o vuelta no es posterior; se escriben con node tools/tramo-terminado.mjs`);
  }
  return errores;
}

/** El control que corre el validador. caminos: { dir, niveles }; bases: las de leerBases(). */
export function revisarTerminados(caminos, bases, datos = leer(process.env.TRAMOS_TERMINADOS || ARCHIVO_TERMINADOS)) {
  const errores = erroresDeTerminados(datos);
  if (errores.length) return errores;
  for (const { dir, niveles } of caminos) {
    const archivo = planDeCamino(dir);
    if (!archivo) continue;
    const plan = normalizarPlan(leer(join(dir, archivo)));
    for (const m of plan.materias) {
      const clave = `${plan.id}/${m.id}`, base = m.desde ? bases.find((b) => b.repo === m.desde) : null, suya = dirTramo(base?.dir ?? dir, m.id);
      if (!Object.hasOwn(datos, clave) || (m.desde && !base) || !existsSync(suya) || !tieneTramo(suya)) continue;
      for (const e of vuelven(datos[clave], enCarpeta(suya, niveles))) errores.push(`${rutaTramo(suya)}: en ${plan.id} vuelve a pedir lo que pedía hasta ${e.hasta}. Antes de publicarlo va la vuelta, para que terminarlo de nuevo valga: node tools/tramo-terminado.mjs ${suya} --camino ${plan.id} --vuelta <fecha>`);
    }
  }
  return errores;
}

/** Lo que pedía el tramo en un commit anterior del mismo repo, leído de Git. */
function enCommit(dir, commit, conNiveles) {
  const ver = (ruta) => { try { return JSON.parse(git(dir, "show", `${commit}:./${ruta}`)); } catch { return null; } };
  const tramo = ver("tramo.json") ?? ver("materia.json");
  if (!tramo) throw new Error(`en ${commit} no está el tramo en esa carpeta`);
  return programaDeTramo(tramo, (c) => ver(join("clases", c.carpeta, "clase.json"))?.pasos.map((p) => p.id) ?? [], conNiveles);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...resto] = process.argv.slice(2), opcion = (n) => (resto.includes(n) ? resto[resto.indexOf(n) + 1] : undefined);
  const camino = opcion("--camino"), antes = opcion("--antes"), efectiva = opcion("--efectiva"), publicado = opcion("--publicado"), vuelta = opcion("--vuelta");
  if (!dir || !existsSync(dir) || !camino || (vuelta ? antes || efectiva || publicado : !(antes && efectiva && publicado))) {
    console.error("Uso: node tools/tramo-terminado.mjs <carpeta del tramo, con el cambio> --camino <id> --antes <commit> --efectiva <fecha ISO> --publicado <version.json> [--con-niveles]\n     node tools/tramo-terminado.mjs <carpeta del tramo, con el cambio> --camino <id> --vuelta <fecha ISO> [--con-niveles]");
    process.exit(2);
  }
  try {
    const archivo = process.env.TRAMOS_TERMINADOS || ARCHIVO_TERMINADOS, carpeta = resolve(dir), todos = leer(archivo), niveles = resto.includes("--con-niveles");
    const raiz = dirname(dirname(carpeta)), plan = planDeCamino(raiz), suyo = conReposVigentes(leer(join(raiz, plan ?? "base.json"))).id, clave = `${camino}/${leer(join(carpeta, archivoTramo(carpeta))).id}`;
    if (plan && suyo !== camino) throw new Error(`esa carpeta es del camino ${suyo}, no de ${camino}`);
    const hoy = enCarpeta(carpeta, niveles);
    let nuevos;
    if (vuelta) nuevos = conVuelta(todos, clave, hoy, vuelta);
    else {
      const { repo, commit: a } = repoDe(carpeta), de = git(carpeta, "rev-parse", `${antes}^{commit}`);
      try { git(carpeta, "merge-base", "--is-ancestor", de, a); } catch { throw new Error(`${de} no es anterior a ${a}`); }
      nuevos = conTerminado(todos, clave, enCommit(carpeta, de, niveles), hoy, efectiva, { publicado: leer(publicado), repo, de, a });
    }
    writeFileSync(archivo, `${JSON.stringify(nuevos, null, 2)}\n`);
    const e = nuevos[clave].at(-1);
    console.log(vuelta ? `${clave}: desde ${vuelta} vuelve a pedir lo de antes` : `${clave}: hasta ${efectiva} pedía las clases ${Object.keys(e.clases).join(", ")}, como en ${e.de}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
