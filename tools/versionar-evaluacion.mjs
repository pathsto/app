#!/usr/bin/env node
// Escribe las versiones de la evaluación de un tramo (evaluacion.lista_posiciones en tramo.json; ver tools/versiones.mjs y
// docs/evaluacion.md). Se corre desde el repo de contenido o con la ruta del tramo:
//
//   node tools/versionar-evaluacion.mjs <carpeta del tramo>
//       Si la evaluación cambió, le suma una versión. Si no, no toca nada. La primera vez empieza en la 1.
//   node tools/versionar-evaluacion.mjs <carpeta del tramo> --antes <commit> [--misma c14,c17]
//       La primera vez, cuando hubo otra evaluación antes: la de ese commit es la 1 y la de hoy, la 2. Los intentos que no
//       dicen su versión se leen con la de hoy. Una casilla vieja con otro texto se toma como la que está hoy en su lugar
//       solo si va en --misma. Con las que falten, muestra los dos textos y no escribe nada.
//   node tools/versionar-evaluacion.mjs comparar <carpeta del repo> --contra <commit>
//       No escribe. Falla si cambió o se borró una versión que ese commit ya tenía. Es para el CI de contenido, contra main.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { archivoTramo, carpetaTramos } from "./formato.mjs";
import { estructuraDeLista } from "./casos.mjs";
import { entradaDe, erroresDeHistoria, idsDeAntes, sumarVersion } from "./versiones.mjs";

const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
/** Un archivo en un commit, o null si no estaba. ruta es absoluta. */
function enCommit(dir, commit, ruta) {
  const raiz = git(dir, "rev-parse", "--show-toplevel").trim();
  git(dir, "rev-parse", "--verify", "--quiet", `${commit}^{commit}`); // un commit que no está no es lo mismo que un archivo nuevo
  const donde = `${commit}:${relative(raiz, ruta)}`;
  try {
    git(dir, "cat-file", "-e", donde);
  } catch {
    return null;
  }
  return git(dir, "show", donde);
}

/** La evaluación de un tramo, leída con leer(ruta absoluta), que devuelve el texto o null. */
function evaluacionCon(leer, rutaTramo, dir) {
  const texto = leer(rutaTramo);
  const ev = texto === null ? null : JSON.parse(texto).evaluacion;
  if (!ev?.lista) return null;
  const en = (archivo) => leer(join(dir, ev.carpeta, archivo));
  const lista = en(ev.lista), banco = ev.verdadero_falso ? en(ev.verdadero_falso.archivo) : null;
  return lista === null ? null : { ev, lista, banco: banco === null ? null : JSON.parse(banco) };
}
const enDisco = (ruta) => (existsSync(ruta) ? readFileSync(ruta, "utf8") : null);

/** Un JSON con una entrada por renglón, para que un cambio se lea en el diff. */
const comoTexto = (p, sangria) => {
  const linea = (v) => JSON.stringify(v).replace(/":/g, '": ').replace(/,"/g, ', "');
  return `{\n${sangria}  "sin_version": ${JSON.stringify(p.sin_version)},\n${sangria}  "versiones": [\n${p.versiones.map((v) => `${sangria}    ${linea(v)}`).join(",\n")}\n${sangria}  ]\n${sangria}}`;
};

/** El texto de tramo.json con lista_posiciones, sin tocar nada más. Va después de lista, o donde estaba. */
export function escribirPosiciones(texto, posiciones) {
  const datos = JSON.parse(texto), quiere = structuredClone(datos);
  quiere.evaluacion.lista_posiciones = posiciones;
  // Se prueba cada lugar posible y vale el que da justo eso: así no importa dónde más aparezcan esos nombres.
  const actual = datos.evaluacion.lista_posiciones !== undefined;
  const busca = actual ? /([ \t]*)"lista_posiciones"\s*:\s*/g : /([ \t]*)"lista"\s*:\s*"[^"]*"/g;
  for (const m of texto.matchAll(busca)) {
    const desde = m.index + m[0].length;
    const nuevo = actual ? texto.slice(0, desde) + comoTexto(posiciones, m[1]) + texto.slice(finDeObjeto(texto, desde)) : `${texto.slice(0, desde)},\n${m[1]}"lista_posiciones": ${comoTexto(posiciones, m[1])}${texto.slice(desde)}`;
    try {
      if (JSON.stringify(JSON.parse(nuevo).evaluacion.lista_posiciones) === JSON.stringify(posiciones) && Object.keys(datos).every((k) => k === "evaluacion" || JSON.stringify(JSON.parse(nuevo)[k]) === JSON.stringify(datos[k]))) return nuevo;
    } catch {
      // No era ese lugar.
    }
  }
  return `${JSON.stringify(quiere, null, 2)}\n`;
}

/** Dónde termina el objeto que empieza en i, sin contar las llaves de adentro de un texto. */
function finDeObjeto(texto, i) {
  let nivel = 0, enTexto = false;
  for (; i < texto.length; i++) {
    const x = texto[i];
    if (enTexto) {
      if (x === "\\") i++;
      else if (x === '"') enTexto = false;
    } else if (x === '"') enTexto = true;
    else if (x === "{") nivel++;
    else if (x === "}" && --nivel === 0) return i + 1;
  }
  return texto.length;
}

/** Suma la versión de hoy al tramo de dir. antes: un commit con la evaluación anterior; misma: los ids confirmados. */
export function versionar(dir, { antes, misma = [] } = {}) {
  const rutaTramo = join(dir, archivoTramo(dir)), hoy = evaluacionCon(enDisco, rutaTramo, dir);
  if (!hoy) throw new Error(`${rutaTramo}: no tiene una evaluación con lista`);
  const sin = estructuraDeLista(hoy.lista).casillas.flatMap((c, i) => (c.id ? [] : [i + 1]));
  if (sin.length) throw new Error(`${join(dir, hoy.ev.carpeta, hoy.ev.lista)}: le falta el id a la casilla ${sin.join(", ")}`);
  let posiciones = hoy.ev.lista_posiciones;
  const entrada = entradaDe(hoy.ev, hoy.lista, hoy.banco);
  if (antes) {
    if (posiciones) throw new Error(`${rutaTramo}: ya tiene lista_posiciones; --antes es solo para la primera vez`);
    const vieja = evaluacionCon((ruta) => enCommit(dir, antes, ruta), rutaTramo, dir);
    if (!vieja) throw new Error(`${rutaTramo}: en ${antes} no tenía una evaluación con lista`);
    const { ids, dudas } = idsDeAntes(vieja.lista, hoy.lista, misma);
    if (dudas.length) {
      throw new Error(`${dudas.length === 1 ? "Una casilla vieja tiene" : `${dudas.length} casillas viejas tienen`} otro texto. Si ${dudas.length === 1 ? "sigue" : "siguen"} pidiendo lo mismo, corré de nuevo con --misma ${[...misma, ...dudas.map((d) => d.id).filter(Boolean)].join(",") || "<ids>"}\n${dudas.map((d) => `\n${d.id ?? `posición ${d.posicion}, sin una casilla hoy en su lugar`}\n  antes: ${d.antes}\n  hoy:   ${d.hoy ?? "-"}`).join("\n")}`);
    }
    posiciones = sumarVersion(undefined, entradaDe(vieja.ev, vieja.lista, vieja.banco, ids));
    const conHoy = sumarVersion(posiciones, entrada);
    if (conHoy === posiciones) throw new Error(`${rutaTramo}: en ${antes} la evaluación decía lo mismo que hoy`);
    posiciones = { ...conHoy, sin_version: conHoy.versiones.at(-1).version };
  } else {
    const nuevas = sumarVersion(posiciones, entrada);
    if (nuevas === posiciones) return null;
    posiciones = nuevas;
  }
  writeFileSync(rutaTramo, escribirPosiciones(readFileSync(rutaTramo, "utf8"), posiciones));
  return posiciones;
}

/** Los errores de cambiar versiones que un commit ya tenía, en todos los tramos de un repo. */
export function comparar(repo, commit) {
  const tramos = join(repo, carpetaTramos(repo));
  git(repo, "rev-parse", "--verify", "--quiet", `${commit}^{commit}`);
  const vistos = new Set(existsSync(tramos) ? readdirSync(tramos) : []);
  return [...vistos].sort().flatMap((id) => {
    const ruta = join(tramos, id, archivoTramo(join(tramos, id))), ahora = enDisco(ruta), antes = enCommit(repo, commit, ruta);
    if (ahora === null || antes === null) return []; // un tramo nuevo, o uno que ya no está
    return erroresDeHistoria(JSON.parse(antes).evaluacion?.lista_posiciones, JSON.parse(ahora).evaluacion?.lista_posiciones, join(basename(tramos), id, basename(ruta)));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opcion = (nombre) => {
    const i = args.indexOf(`--${nombre}`);
    if (i < 0) return undefined;
    const [, valor] = args.splice(i, 2);
    if (!valor || valor.startsWith("--")) salir(`Falta el valor de --${nombre}`);
    return valor;
  };
  function salir(texto) {
    console.error(texto);
    process.exit(1);
  }
  const antes = opcion("antes"), misma = opcion("misma")?.split(",").filter(Boolean), contra = opcion("contra");
  const uso = "Uso: node tools/versionar-evaluacion.mjs <carpeta del tramo> [--antes <commit> [--misma c14,c17]]\n     node tools/versionar-evaluacion.mjs comparar <carpeta del repo> --contra <commit>";
  try {
    if (args[0] === "comparar") {
      if (args.length !== 2 || !contra || antes || misma) salir(uso);
      const errores = comparar(resolve(args[1]), contra);
      if (errores.length) salir(errores.join("\n"));
      console.log(`Las versiones publicadas en ${contra} siguen iguales.`);
    } else {
      if (args.length !== 1 || contra || (misma && !antes)) salir(uso);
      const posiciones = versionar(resolve(args[0]), { antes, misma });
      console.log(posiciones ? `Versiones: ${posiciones.versiones.map((v) => v.version).join(", ")}. Los intentos que no dicen la suya se leen con la ${posiciones.sin_version}.` : "La evaluación no cambió: no hace falta otra versión.");
    }
  } catch (e) {
    salir(e.stderr?.toString().trim() || e.message);
  }
}
