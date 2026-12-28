#!/usr/bin/env node
// Los pasos que se le sumaron a una clase publicada (clases-ampliadas.json; docs/formato.md, «Sumar pasos a una clase publicada»). Quien ya la
// había terminado la conserva terminada, y los pasos nuevos se le ofrecen sin darlos por hechos.
//
//   node tools/clase-ampliada.mjs <carpeta del tramo, con el cambio> --clase <número> --antes <version.json> --publicado <version.json> [--en-la-prueba]
//       Cuando el cambio ya se ve publicado. Los dos version.json son los que sirvió el sitio: antes, el último bajado sin el cambio, que dice de
//       qué commit se lee lo que pedía la clase; publicado, el del primer armado que se publicó con el cambio, que dice cuándo se armó. Hay que
//       conservar ese archivo: la herramienta no puede comprobar que haya sido el primero. La carpeta es la del repo en el commit que dice
//       publicado. --en-la-prueba, si la evaluación del tramo pregunta por lo que enseñan los pasos nuevos: a quien no la aprobó se le dice.
//       Va una sola vez, aunque varios caminos pidan el tramo.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import registradas from "../clases-ampliadas.json" with { type: "json" };
import { archivoTramo, normalizarPlan, planDeCamino } from "./formato.mjs";
import { esFecha, git, repoDe } from "./programa-historico.mjs";
import { avisoDeOtroArmado, commitDe, SOLO_EL_PRIMERO } from "./tramo-terminado.mjs";

export const ARCHIVO_AMPLIADAS = join(dirname(dirname(fileURLToPath(import.meta.url))), "clases-ampliadas.json");
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const COMENTARIO = "$comentario", dos = (n) => String(n).padStart(2, "0");
const partes = (v) => v.split(".").map(Number);
/** Si una versión (1.2.3) es posterior a otra. */
export const esPosterior = (a, b) => { const [x, y] = [partes(a), partes(b)], i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; };
const esVersion = (v) => typeof v === "string" && /^\d+\.\d+\.\d+$/.test(v);

// Importado y no leído: al armar el sitio, este archivo va a otra carpeta.
const todasLasAmpliadas = (archivo) => { const { [COMENTARIO]: _, ...todas } = archivo ? leer(archivo) : registradas; return todas; };

/**
 * Lo que lee el navegador: por "<ámbito>/<tramo>/<clase>", cada cambio con su corte, los pasos que pedía y los que sumó. CLASES_AMPLIADAS: otro
 * archivo, para las pruebas.
 */
export const clasesAmpliadas = (archivo = process.env.CLASES_AMPLIADAS) =>
  Object.fromEntries(Object.entries(todasLasAmpliadas(archivo)).map(([clave, xs]) => [clave, xs.map(({ armado, pasos, nuevos, prueba }) => ({ armado, pasos, nuevos, ...(prueba ? { prueba } : {}) }))]));

/**
 * clases-ampliadas.json con la entrada de un cambio publicado. antes y hoy: la clase (su clase.json) sin el cambio y con él. anterior y
 * publicado: el version.json del sitio sin el cambio y con él. a: el commit de la carpeta.
 */
export function conAmpliada(todas, clave, antes, hoy, { anterior, publicado, repo, a, prueba, ahora = Date.now() }) {
  const de = commitDe(anterior, repo, "antes"), suyo = commitDe(publicado, repo, "publicado");
  if (suyo !== a) throw new Error(`el sitio salió con el commit ${suyo} de ${repo}, y la carpeta está en ${a}`);
  if (Date.parse(anterior.armado) >= Date.parse(publicado.armado)) throw new Error("el version.json de --antes no es anterior al de --publicado");
  if (Date.parse(publicado.armado) > ahora) throw new Error(`el version.json de --publicado dice que el sitio se armó en una fecha futura: ${publicado.armado}`);
  const pasos = antes.pasos.map((p) => p.id), nuevos = hoy.pasos.filter((p) => !pasos.includes(p.id)), faltan = pasos.filter((id) => !hoy.pasos.some((p) => p.id === id));
  if (faltan.length) throw new Error(`${clave} ya no tiene ${faltan.join(", ")}, que estaba en ${de}: al sumar pasos no se saca ni se renombra ninguno`);
  if (!nuevos.length) throw new Error(`${clave} no tiene ningún paso que no estuviera en ${de}: quien la terminó la sigue teniendo, y no hace falta registrar nada`);
  if (!esPosterior(hoy.version, antes.version)) throw new Error(`${clave} suma pasos y sigue en la versión ${hoy.version}: antes estaba en la ${antes.version}`);
  const mal = nuevos.filter((p) => p.agregado !== hoy.version);
  if (mal.length) throw new Error(`${clave}: falta "agregado": "${hoy.version}" en ${mal.map((p) => p.id).join(", ")}. Si entraron en otra versión que también se publicó, son dos cambios, y van en orden con los version.json de cada uno`);
  const ya = todas[clave] ?? [], ultima = ya.at(-1);
  if (ultima && Date.parse(anterior.armado) < Date.parse(ultima.armado)) throw new Error(`${clave} ya tiene un cambio del ${ultima.armado}, y el version.json de --antes es de antes de ese: van en orden`);
  return { ...todas, [clave]: [...ya, { version: { de: antes.version, a: hoy.version }, pasos, nuevos: nuevos.map((p) => p.id), ...(prueba ? { prueba: true } : {}), repo, de, a, desde: anterior.armado, armado: publicado.armado }] };
}

/** Lo que está mal en clases-ampliadas.json: corta el validador, porque el sitio lo lee tal cual. */
export function erroresDeAmpliadas(datos, ahora = Date.now()) {
  const errores = [], objeto = (x) => !!x && typeof x === "object" && !Array.isArray(x), fecha = (x) => esFecha(x) && Date.parse(x) <= ahora;
  const lista = (x) => Array.isArray(x) && x.length > 0 && x.every((id) => typeof id === "string" && /^[a-z0-9-]+$/.test(id)) && new Set(x).size === x.length;
  const queFalla = (e, previa) => {
    if (!objeto(e) || !fecha(e.armado) || !fecha(e.desde) || !(Date.parse(e.desde) < Date.parse(e.armado))) return "desde y armado van en UTC, en ese orden y sin fechas futuras";
    if (!lista(e.pasos) || !lista(e.nuevos) || e.nuevos.some((id) => e.pasos.includes(id))) return "pasos lleva los que pedía y nuevos los que sumó, sin repetir ninguno";
    if (!objeto(e.version) || !esVersion(e.version.de) || !esVersion(e.version.a) || !esPosterior(e.version.a, e.version.de)) return "version lleva la de antes (de) y la que sumó los pasos (a)";
    if (![undefined, true].includes(e.prueba)) return "prueba va en true o no va";
    if (typeof e.repo !== "string" || !/^[^/\s]+\/[^/\s]+$/.test(e.repo) || ![e.de, e.a].every((x) => /^[0-9a-f]{40}$/.test(x)) || e.de === e.a) return "faltan el repo o los dos commits";
    if (!previa) return "";
    if (Date.parse(e.desde) < Date.parse(previa.armado) || esPosterior(previa.version?.a ?? e.version.de, e.version.de)) return "van en orden, de la más vieja a la última";
    return [...previa.pasos, ...previa.nuevos].every((id) => e.pasos.includes(id)) ? "" : "pasos tiene que llevar todos los de la entrada anterior, con los que sumó";
  };
  for (const [clave, entradas] of Object.entries(datos)) {
    if (clave === COMENTARIO) continue;
    if (!/^[^/]+\/[^/]+\/\d\d$/.test(clave) || !Array.isArray(entradas) || !entradas.length) { errores.push(`clases-ampliadas.json: ${clave}: va "<id del camino o de la base>/<tramo>/<clase>" y una lista`); continue; }
    entradas.some((e, i) => { const falla = queFalla(e, entradas[i - 1]); if (falla) errores.push(`clases-ampliadas.json: ${clave}, entrada ${i + 1}: ${falla}. Se escriben con node tools/clase-ampliada.mjs`); return falla; });
  }
  return errores;
}

/** El control que corre el validador. */
export const revisarAmpliadas = () => erroresDeAmpliadas(leer(process.env.CLASES_AMPLIADAS || ARCHIVO_AMPLIADAS));

/**
 * Si los «agregado» de una clase coinciden con lo registrado. Un registro de una versión que esta copia del contenido todavía no tiene no se
 * mira. Un «agregado» sin registro es un aviso: se anota recién cuando el cambio se ve publicado.
 */
export function revisarAgregados(ambito, clase, todas = todasLasAmpliadas(process.env.CLASES_AMPLIADAS)) {
  const errores = [], avisos = [], clave = `${ambito}/${clase.id}`, entradas = Array.isArray(todas[clave]) ? todas[clave] : [], suyo = new Map(clase.pasos.map((p) => [p.id, p.agregado]));
  for (const p of clase.pasos) if (p.agregado && esPosterior(p.agregado, clase.version)) errores.push(`el paso ${p.id} dice que se agregó en la versión ${p.agregado}, y la clase está en la ${clase.version}`);
  const agregados = clase.pasos.filter((p) => p.agregado).map((p) => p.id);
  if (agregados.length === clase.pasos.length) errores.push('todos los pasos dicen "agregado": va solo en los que se sumaron después de publicar la clase');
  const vistos = new Set();
  for (const e of entradas) {
    if (!esVersion(e?.version?.a) || esPosterior(e.version.a, clase.version)) continue;
    const faltan = [...e.pasos, ...e.nuevos].filter((id) => !suyo.has(id));
    if (faltan.length) errores.push(`no tiene ${faltan.join(", ")}, y clases-ampliadas.json dice que la versión ${e.version.a} lo tenía: quien lo hizo lo tiene guardado con ese id`);
    for (const id of e.nuevos) { vistos.add(id); if (suyo.has(id) && suyo.get(id) !== e.version.a) errores.push(`el paso ${id} se sumó en la versión ${e.version.a} (clases-ampliadas.json): le falta "agregado": "${e.version.a}"`); }
  }
  const sin = agregados.filter((id) => !vistos.has(id));
  if (sin.length) avisos.push(`${sin.join(", ")}: ${sin.length === 1 ? "se agregó" : "se agregaron"} después de publicar la clase y no está en clases-ampliadas.json. Cuando el cambio se vea publicado, se registra con node tools/clase-ampliada.mjs: hasta entonces, quien la había terminado la ve sin terminar`);
  return { errores, avisos };
}

/** El clase.json de una clase del tramo, en la carpeta o en un commit de su repo. */
function claseDe(dir, numero, commit) {
  const ver = (ruta) => (commit ? JSON.parse(git(dir, "show", `${commit}:./${ruta}`)) : leer(join(dir, ruta))), hay = (ruta) => (commit ? git(dir, "ls-tree", "--name-only", commit, `./${ruta}`) !== "" : existsSync(join(dir, ruta)));
  const archivo = ["tramo.json", "materia.json"].find(hay), carpeta = archivo && ver(archivo).clases.find((c) => c.numero === numero)?.carpeta;
  if (!carpeta) throw new Error(`${commit ? `en ${commit}` : dir} no está publicada la clase ${numero}`);
  return ver(join("clases", carpeta, "clase.json"));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...resto] = process.argv.slice(2), opcion = (n) => (resto.includes(n) ? resto[resto.indexOf(n) + 1] : undefined);
  const [clase, antes, publicado] = ["--clase", "--antes", "--publicado"].map(opcion), numero = Number(clase);
  if (!dir || !existsSync(dir) || !Number.isInteger(numero) || numero < 1 || !antes || !publicado) {
    console.error("Uso: node tools/clase-ampliada.mjs <carpeta del tramo, con el cambio> --clase <número> --antes <version.json> --publicado <version.json del primer armado publicado con el cambio> [--en-la-prueba]");
    process.exit(2);
  }
  try {
    const archivo = process.env.CLASES_AMPLIADAS || ARCHIVO_AMPLIADAS, carpeta = resolve(dir), raiz = dirname(dirname(carpeta)), { repo, commit: a } = repoDe(carpeta);
    const ambito = normalizarPlan(leer(join(raiz, planDeCamino(raiz) ?? "base.json"))).id, clave = `${ambito}/${leer(join(carpeta, archivoTramo(carpeta))).id}/${dos(numero)}`;
    const anterior = leer(antes), de = commitDe(anterior, repo, "antes");
    try { git(carpeta, "merge-base", "--is-ancestor", de, a); } catch { throw new Error(`${de} no es anterior a ${a} en ${repo}`); }
    const vieja = claseDe(carpeta, numero, de), hoy = claseDe(carpeta, numero), todas = conAmpliada(leer(archivo), clave, vieja, hoy, { anterior, publicado: leer(publicado), repo, a, prueba: resto.includes("--en-la-prueba") });
    const errores = [...erroresDeAmpliadas(todas), ...revisarAgregados(ambito, hoy, todas).errores];
    if (errores.length) throw new Error(errores.join("\n"));
    writeFileSync(archivo, `${JSON.stringify(todas, null, 2)}\n`);
    const e = todas[clave].at(-1), ids = (c) => c.pasos.map((p) => p.id).sort().join();
    console.log(`${clave}: pedía ${e.pasos.length} pasos, como en ${e.de}, y sumó ${e.nuevos.join(", ")}. El sitio de antes se armó ${e.desde}, y el que tiene el cambio, ${e.armado}`);
    console.log(SOLO_EL_PRIMERO);
    const en = (c) => { try { return ids(claseDe(carpeta, numero, c)); } catch { return ""; } }, commits = git(carpeta, "log", "--first-parent", "--reverse", "--format=%H %cI", `${de}..${a}`).split("\n").filter(Boolean).map((x) => x.split(" "));
    const entro = commits.find(([c]) => en(c) === ids(hoy))?.[1], aviso = entro && avisoDeOtroArmado(e, new Date(entro).toISOString());
    if (aviso) console.warn(aviso);
    const medio = commits.filter(([c]) => ![ids(vieja), ids(hoy)].includes(en(c)));
    if (medio.length) console.warn(`aviso: entre los dos commits la clase tuvo otros pasos (${medio.map(([c]) => c.slice(0, 7)).join(", ")}). Si eso llegó a publicarse, son dos cambios, y van los version.json de cada uno`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
