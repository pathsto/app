#!/usr/bin/env node
// Escribe las versiones de la evaluación de un tramo (evaluacion.lista_posiciones en tramo.json; ver tools/versiones.mjs y
// docs/evaluacion.md). Se corre desde el repo de contenido o con la ruta del tramo:
//
//   node tools/versionar-evaluacion.mjs <carpeta del tramo>
//       Si la evaluación cambió, le suma una versión. Si no, no toca nada. La primera vez empieza en la 1.
//   node tools/versionar-evaluacion.mjs <carpeta del tramo> --antes <commit> [--misma c14,c17] [--sacadas 4,9]
//       La primera vez, cuando hubo otra evaluación antes: la de ese commit es la 1 y la de hoy, la 2. Los intentos que no
//       dicen su versión se leen con la de hoy. Una casilla vieja con otro texto se toma como la que está hoy en su lugar
//       solo si va en --misma. Una que ya no está va en --sacadas, por su posición (--sacadas 4,9). Con las que falten, muestra
//       los dos textos y no escribe nada.
//   node tools/versionar-evaluacion.mjs comparar <carpeta del repo> --contra <commit>
//       No escribe. Falla si cambió o se borró una versión que ese commit ya tenía. Es para el CI de contenido, contra main.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ARCHIVO_TRAMO, ARCHIVO_TRAMO_VIEJO, CARPETA_TRAMOS, CARPETA_TRAMOS_VIEJA, archivoTramo, carpetaTramos, tieneTramo } from "./formato.mjs";
import { estructuraDeLista } from "./casos.mjs";
import { entradaDe, erroresDeHistoria, idsDeAntes, sumarVersion } from "./versiones.mjs";

const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
/** Un archivo en un commit, o null si no estaba. ruta es absoluta. */
function enCommit(dir, commit, ruta) {
  // Git contesta con la carpeta de verdad: si dir llega por un enlace simbólico, la ruta también tiene que ser la de verdad.
  const raiz = realpathSync(git(dir, "rev-parse", "--show-toplevel").trim());
  git(dir, "rev-parse", "--verify", "--quiet", `${commit}^{commit}`); // un commit que no está no es lo mismo que un archivo nuevo
  const donde = `${commit}:${relative(raiz, join(realpathSync(dir), relative(dir, ruta)))}`;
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
  const datos = texto === null ? null : JSON.parse(texto), ev = datos?.evaluacion;
  if (!ev?.lista) return null;
  const en = (archivo) => leer(join(dir, ev.carpeta, archivo));
  const lista = en(ev.lista), banco = ev.verdadero_falso ? en(ev.verdadero_falso.archivo) : null;
  return lista === null ? null : { ev, lista, banco: banco === null ? null : JSON.parse(banco), plan: datos.clases?.map((c) => c.numero) };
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

/** Suma la versión de hoy al tramo de dir. antes: un commit con la evaluación anterior; misma: los ids confirmados; sacadas: las posiciones de las que ya no están. */
export function versionar(dir, { antes, misma = [], sacadas = [] } = {}) {
  const rutaTramo = join(dir, archivoTramo(dir)), hoy = evaluacionCon(enDisco, rutaTramo, dir);
  if (!hoy) throw new Error(`${rutaTramo}: no tiene una evaluación con lista`);
  const sin = estructuraDeLista(hoy.lista).casillas.flatMap((c, i) => (c.id ? [] : [i + 1]));
  if (sin.length) throw new Error(`${join(dir, hoy.ev.carpeta, hoy.ev.lista)}: le falta el id a la casilla ${sin.join(", ")}`);
  const ids = estructuraDeLista(hoy.lista).casillas.map((c) => c.id), repetidos = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  if (repetidos.length) throw new Error(`${join(dir, hoy.ev.carpeta, hoy.ev.lista)}: repite el id ${repetidos.join(", ")}`);
  let posiciones = hoy.ev.lista_posiciones;
  const entrada = entradaDe(hoy.ev, hoy.lista, hoy.banco, { plan: hoy.plan });
  if (antes) {
    if (posiciones) throw new Error(`${rutaTramo}: ya tiene lista_posiciones; --antes es solo para la primera vez`);
    const vieja = evaluacionCon((ruta) => enCommit(dir, antes, ruta), rutaTramo, dir);
    if (!vieja) throw new Error(`${rutaTramo}: en ${antes} no tenía una evaluación con lista`);
    const { ids: deAntes, dudas } = idsDeAntes(vieja.lista, hoy.lista, misma, sacadas);
    if (dudas.length) {
      const mismas = dudas.filter((d) => d.id), solas = dudas.filter((d) => !d.id);
      const lista = (nombre, xs) => (xs.length ? ` --${nombre} ${xs.join(",")}` : "");
      throw new Error(`Hay ${dudas.length === 1 ? "una casilla vieja" : `${dudas.length} casillas viejas`} con un texto que hoy no está. Si es la misma con otro texto, va en --misma. Si ya no está, va en --sacadas, por su posición. Por ejemplo:${lista("misma", [...misma, ...mismas.map((d) => d.id)])}${lista("sacadas", [...sacadas, ...solas.map((d) => d.posicion)])}\n${dudas.map((d) => `\nposición ${d.posicion}${d.id ? `, hoy ${d.id}` : ""}\n  antes: ${d.antes}\n  hoy:   ${d.hoy ?? "-"}`).join("\n")}`);
    }
    posiciones = sumarVersion(undefined, entradaDe(vieja.ev, vieja.lista, vieja.banco, { ids: deAntes, plan: vieja.plan }));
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
  // Los tramos se buscan por su carpeta, con cualquiera de los nombres: cambiar de materias/ a tramos/ no esconde nada.
  const raiz = realpathSync(git(repo, "rev-parse", "--show-toplevel").trim());
  if (raiz !== realpathSync(repo)) throw new Error(`${repo} no es la carpeta de un repo: la de este es ${raiz}`);
  git(raiz, "rev-parse", "--verify", "--quiet", `${commit}^{commit}`);
  const deTramo = new RegExp(`^(?:${CARPETA_TRAMOS}|${CARPETA_TRAMOS_VIEJA})/([^/]+)/(?:${ARCHIVO_TRAMO}|${ARCHIVO_TRAMO_VIEJO})$`);
  const antes = new Map();
  // Si un tramo está con los dos nombres, vale el nuevo, como en tools/formato.mjs.
  const nuevos = (ruta) => Number(ruta.startsWith(`${CARPETA_TRAMOS}/`)) * 2 + Number(ruta.endsWith(`/${ARCHIVO_TRAMO}`));
  for (const ruta of git(raiz, "ls-tree", "-r", "-z", "--name-only", commit).split("\0").sort((a, b) => nuevos(b) - nuevos(a))) {
    const id = deTramo.exec(ruta)?.[1];
    if (id && !antes.has(id)) antes.set(id, JSON.parse(git(raiz, "show", `${commit}:${ruta}`)).evaluacion?.lista_posiciones);
  }
  const carpeta = join(raiz, carpetaTramos(raiz)), hoy = existsSync(carpeta) ? readdirSync(carpeta).filter((id) => tieneTramo(join(carpeta, id))) : [];
  if (!antes.size && !hoy.length) throw new Error(`${repo} no tiene tramos, ni ahora ni en ${commit}`);
  return [...antes].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([id, posiciones]) => {
    const dir = join(carpeta, id), nombre = join(basename(carpeta), id);
    // Si el tramo entero se fue, no quedan páginas que lean sus intentos. Si quedó la carpeta sin su archivo, falta algo.
    if (!hoy.includes(id)) return posiciones && existsSync(dir) ? [`${nombre}: falta ${ARCHIVO_TRAMO}, y tenía versiones publicadas`] : [];
    return erroresDeHistoria(posiciones, JSON.parse(readFileSync(join(dir, archivoTramo(dir)), "utf8")).evaluacion?.lista_posiciones, join(nombre, archivoTramo(dir)));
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
  const antes = opcion("antes"), misma = opcion("misma")?.split(",").filter(Boolean), sacadas = opcion("sacadas")?.split(",").map(Number), contra = opcion("contra");
  const uso = "Uso: node tools/versionar-evaluacion.mjs <carpeta del tramo> [--antes <commit> [--misma c14,c17] [--sacadas 4,9]]\n     node tools/versionar-evaluacion.mjs comparar <carpeta del repo> --contra <commit>";
  try {
    if (args[0] === "comparar") {
      if (args.length !== 2 || !contra || antes || misma || sacadas) salir(uso);
      const errores = comparar(resolve(args[1]), contra);
      if (errores.length) salir(errores.join("\n"));
      console.log(`Las versiones publicadas en ${contra} siguen iguales.`);
    } else {
      if (args.length !== 1 || contra || ((misma || sacadas) && !antes) || sacadas?.some((n) => !Number.isInteger(n) || n < 1)) salir(uso);
      const posiciones = versionar(resolve(args[0]), { antes, misma, sacadas });
      console.log(posiciones ? `Versiones: ${posiciones.versiones.map((v) => v.version).join(", ")}. Los intentos que no dicen la suya se leen con la ${posiciones.sin_version}.` : "La evaluación no cambió: no hace falta otra versión.");
    }
  } catch (e) {
    salir(e.stderr?.toString().trim() || e.message);
  }
}
