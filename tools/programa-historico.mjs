#!/usr/bin/env node
// Lo que pedía un tramo en un camino antes de ampliar su evaluación (programas-historicos.json; docs/evaluacion.md, «El aprobado
// combinado»). Se corre después de publicar el cambio, con el contenido de antes en otra carpeta:
//
//   node tools/programa-historico.mjs <carpeta del tramo, como estaba> --camino <id> --hasta <fecha ISO> [--con-niveles]
//       Suma la entrada. hasta es cuándo el sitio empezó a dar el cambio, no el campo armado de version.json, que es de antes.
//       Si varios caminos piden ese tramo, va una vez por cada uno.
//       --con-niveles, si ese camino los tenía prendidos: entonces las clases para profundizar no se pedían.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import historicos from "../programas-historicos.json" with { type: "json" };
import { archivoTramo } from "./formato.mjs";

const ARCHIVO = join(dirname(dirname(fileURLToPath(import.meta.url))), "programas-historicos.json");
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

/** Las entradas de un tramo en un camino, para el build del sitio. PROGRAMAS_HISTORICOS: otro archivo, para las pruebas. */
export function programasHistoricos(camino, tramo, archivo = process.env.PROGRAMAS_HISTORICOS) {
  const todos = archivo ? leer(archivo) : historicos, clave = `${camino}/${tramo}`;
  return Object.hasOwn(todos, clave) ? todos[clave] : undefined;
}

/** Qué pedía el tramo de esa carpeta. Tira si la evaluación no decía qué clases cubría, o si pedía una sin publicar: nadie pudo aprobarlo. */
export function programaDe(dir, hasta, conNiveles = false) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(hasta) || !Number.isFinite(Date.parse(hasta))) throw new Error(`--hasta tiene que ser una fecha con hora en UTC, como 2026-12-27T04:42:03Z: ${hasta}`);
  const { clases, evaluacion } = leer(join(dir, archivoTramo(dir))), cubria = evaluacion?.clases;
  if (!cubria?.length) throw new Error(`${dir}: su evaluación no cubría solo algunas clases`);
  const conNivel = clases.map((c) => ({ ...c, profunda: conNiveles && c.nivel === "profundizar" }));
  const pedia = conNivel.filter((c) => !cubria.includes(c.numero) && !c.profunda);
  const sin = pedia.filter((c) => !c.carpeta).map((c) => c.numero);
  if (sin.length) throw new Error(`${dir}: pedía clases sin publicar (${sin.join(", ")}): nadie pudo aprobarlo`);
  const pasos = (c) => leer(join(dir, "clases", c.carpeta, "clase.json")).pasos.map((p) => p.id);
  return { hasta, evaluadas: [...cubria].sort((a, b) => a - b), clases: Object.fromEntries(pedia.map((c) => [c.numero, pasos(c)])) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...resto] = process.argv.slice(2), opcion = (n) => (resto.includes(n) ? resto[resto.indexOf(n) + 1] : undefined);
  const camino = opcion("--camino"), hasta = opcion("--hasta");
  if (!dir || !existsSync(dir) || !camino || !hasta) {
    console.error("Uso: node tools/programa-historico.mjs <carpeta del tramo, como estaba> --camino <id> --hasta <fecha ISO> [--con-niveles]");
    process.exit(2);
  }
  try {
    const carpeta = resolve(dir), entrada = programaDe(carpeta, hasta, resto.includes("--con-niveles")), todos = leer(ARCHIVO), { id } = leer(join(carpeta, archivoTramo(carpeta)));
    // Una clave que no es de ningún tramo no la lee nadie, y no se nota.
    const plan = join(dirname(dirname(carpeta)), "camino.json"), clave = `${camino}/${id}`;
    if (existsSync(plan) && leer(plan).id !== camino) throw new Error(`esa carpeta es del camino ${leer(plan).id}, no de ${camino}`);
    if (todos[clave]?.some((e) => e.hasta === hasta)) throw new Error(`${clave} ya tiene una entrada hasta ${hasta}`);
    todos[clave] = [...(todos[clave] ?? []), entrada];
    writeFileSync(ARCHIVO, `${JSON.stringify(todos, null, 2)}\n`);
    console.log(`${clave}: evaluaba ${entrada.evaluadas.join(", ")} y pedía además ${Object.keys(entrada.clases).join(", ") || "ninguna"}, hasta ${hasta}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
