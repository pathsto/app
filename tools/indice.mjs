#!/usr/bin/env node
// El índice de un repo de contenido (una carrera o una base de materias comunes): el árbol que el sitio necesita para
// armar los menús, los mapas y la portada sin abrir cada archivo. Tipo, id, repo, commit, idiomas, títulos por idioma y
// las materias del plan, cada una con sus clases (número, carpeta, títulos y una huella del contenido de su carpeta).
// Las materias que una carrera toma de una base («desde») van con su paso y sus correlativas, sin sus clases: esas están
// en el índice de la base. El formato está en docs/indice.md y lo valida schemas/indice.schema.json.
//
// Lo usan el validador (que lo genera, lo valida con el esquema y, si el repo trae su indice.json, avisa si quedó viejo)
// y el sitio (src/lib/indice.ts), que por ahora lo genera al armarse. Solo lee los JSON del plan, de las materias y de las
// clases, y los bytes de cada carpeta de clase para la huella; no convierte ningún Markdown.
//
// Uso: node tools/indice.mjs [carpeta…]            escribe <carpeta>/indice.json (lo que haría el CI de cada repo)
//      node tools/indice.mjs --revisar [carpeta…]  falla si el indice.json de la carpeta no está al día
//      node tools/indice.mjs --salida - <carpeta>  lo imprime en vez de escribirlo
// Sin carpetas, cada base y cada carrera de carreras.json (o $BASES y $CARRERAS o $CONTENT_DIR).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { idiomasDe, aplicar, rutaTraduccion, tipoJson } from "./idiomas.mjs";
import { planDeCamino, normalizarPlan, dirTramo, tieneTramo, rutaTramo } from "./formato.mjs";

/** La versión del formato. Cambia solo si un cambio rompe a quien lo lee. */
export const FORMATO = 1;
export const ARCHIVO = "indice.json";

const esArchivo = (ruta) => existsSync(ruta) && statSync(ruta).isFile();
const leerJson = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

/** Un JSON leído en cada idioma: el original con los textos de su traducción encima, si la hay. */
function enIdiomas(ruta, idiomas) {
  const original = leerJson(ruta);
  const por = { [idiomas[0]]: original };
  for (const i of idiomas.slice(1)) {
    const trad = rutaTraduccion(ruta, i);
    por[i] = esArchivo(trad) ? aplicar(tipoJson(ruta), original, leerJson(trad)) : original;
  }
  return por;
}

/** { es: "…", en: "…" } con lo que da f en cada idioma. Sin valor en el original, undefined. */
function textos(por, f) {
  const [original] = Object.keys(por);
  if (f(por[original]) === undefined) return undefined;
  return Object.fromEntries(Object.entries(por).map(([i, d]) => [i, f(d) ?? f(por[original])]));
}

/** Los archivos de una carpeta, con su ruta relativa con «/», ordenados: lo que entra en la huella. */
function archivosDe(dir) {
  return readdirSync(dir, { recursive: true })
    .map(String)
    .filter((f) => esArchivo(join(dir, f)))
    .map((f) => f.split(sep).join("/"))
    .sort();
}

/**
 * La huella de una carpeta: los primeros 16 caracteres del SHA-256 de cada archivo (ruta y bytes, en orden). Cambia si
 * cambia cualquier archivo de la clase, la traducción incluida; sirve para saber qué clase volver a armar o a revisar.
 */
export function huellaCarpeta(dir) {
  const h = createHash("sha256");
  for (const f of archivosDe(dir)) h.update(f).update("\0").update(readFileSync(join(dir, f))).update("\0");
  return h.digest("hex").slice(0, 16);
}

/**
 * El commit del contenido: el último que tocó la carpeta (en un repo de contenido, su HEAD). null si no es un repo de git
 * o no hay git. No dice si hay cambios sin commitear: para eso está la huella de cada clase.
 */
export function commitDe(dir) {
  try {
    const c = execFileSync("git", ["-C", dir, "log", "-1", "--format=%H", "--", "."], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return /^[0-9a-f]{40}$/.test(c) ? c : null;
  } catch {
    return null;
  }
}

/** Las clases y los desafíos de una materia con carpeta, leídos de su materia.json y de cada clase.json. */
function materiaConMaterial(dirMateria, idiomas) {
  const por = enIdiomas(rutaTramo(dirMateria), idiomas);
  const m = por[idiomas[0]];
  const clases = (m.clases ?? []).map((c, i) => {
    const titulos = textos(por, (d) => d.clases?.[i]?.titulo);
    const x = { numero: c.numero, ...(c.carpeta ? { carpeta: c.carpeta } : {}), ...(c.nivel ? { nivel: c.nivel } : {}), titulos };
    if (!c.carpeta) return x;
    const dir = join(dirMateria, "clases", c.carpeta);
    const clase = leerJson(join(dir, "clase.json"));
    return { ...x, version: clase.version, pasos: clase.pasos.length, huella: huellaCarpeta(dir) };
  });
  const desafios = (m.desafios ?? []).map((d, i) => ({ numero: d.numero, ...(d.carpeta ? { carpeta: d.carpeta } : {}), titulos: textos(por, (x) => x.desafios?.[i]?.titulo) }));
  return {
    material: true,
    version: m.version,
    ...(m.evaluacion ? { evaluacion: true } : {}),
    clases,
    ...(desafios.length ? { desafios } : {}),
  };
}

/**
 * El índice de la carrera o la base que está en dir. repo: el de carreras.json, si el archivo del plan no dice el suyo.
 * El contenido tiene que haber pasado el validador: acá se confía en su forma.
 */
export function generarIndice(dir, { repo } = {}) {
  const archivoPlan = planDeCamino(dir);
  const tipo = archivoPlan ? "carrera" : esArchivo(join(dir, "base.json")) ? "base" : null;
  if (!tipo) throw new Error(`${dir}: no hay camino.json (ni carrera.json) ni base.json`);
  const rutaDelPlan = join(dir, archivoPlan ?? "base.json");
  const original = normalizarPlan(leerJson(rutaDelPlan));
  const idiomas = idiomasDe(original);
  const por = Object.fromEntries(Object.entries(enIdiomas(rutaDelPlan, idiomas)).map(([k, v]) => [k, normalizarPlan(v)]));
  const materias = original.materias.map((m, i) => {
    const plan = {
      id: m.id,
      ...(m.numero !== undefined ? { numero: m.numero } : {}),
      ...(tipo === "carrera" ? { paso: m.paso } : {}),
      requiere: m.requiere ?? [],
      ...(m.requiere_con_niveles ? { requiere_con_niveles: m.requiere_con_niveles } : {}),
      ...(m.con_niveles ? { con_niveles: m.con_niveles } : {}),
      ...(m.junto_con ? { junto_con: m.junto_con } : {}),
      titulos: textos(por, (d) => d.materias[i].titulo),
      ...(m.bloque ? { bloques: textos(por, (d) => d.materias[i].bloque) } : {}),
    };
    if (m.desde) return { ...plan, desde: m.desde };
    const dirMateria = dirTramo(dir, m.id);
    return tieneTramo(dirMateria) ? { ...plan, ...materiaConMaterial(dirMateria, idiomas) } : plan;
  });
  return {
    formato: FORMATO,
    tipo,
    id: original.id,
    repo: original.repo ?? repo ?? null,
    commit: commitDe(dir),
    idiomas,
    titulos: textos(por, (d) => d.titulo),
    ...(original.descripcion ? { descripciones: textos(por, (d) => d.descripcion) } : {}),
    ...(original.vertical ? { vertical: { id: original.vertical.id, nombres: textos(por, (d) => d.vertical?.nombre) } } : {}),
    materias,
  };
}

/** El índice como queda en el archivo: JSON con dos espacios y un fin de línea. */
export const comoTexto = (indice) => `${JSON.stringify(indice, null, 2)}\n`;

/**
 * Si el indice.json de dir está al día: null si coincide con el que se generaría hoy (sin contar el commit, que en un
 * índice commiteado es el del commit anterior) o si el repo no trae ninguno; si no, el error.
 */
export function revisarIndice(dir, generado = generarIndice(dir)) {
  const ruta = join(dir, ARCHIVO);
  if (!esArchivo(ruta)) return null;
  let guardado;
  try {
    guardado = JSON.parse(readFileSync(ruta, "utf8"));
  } catch (e) {
    return `${ruta}: no se puede leer (${e.message})`;
  }
  const sinCommit = (x) => JSON.stringify({ ...x, commit: null });
  return sinCommit(guardado) === sinCommit(generado) ? null : `${ruta}: no está al día con el contenido. Generalo de nuevo con node tools/indice.mjs ${dir}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const revisar = args.includes("--revisar");
  const iSalida = args.indexOf("--salida");
  const salida = iSalida >= 0 ? args[iSalida + 1] : null;
  const carpetas = args.filter((a, i) => !a.startsWith("--") && (iSalida < 0 || i !== iSalida + 1));
  const { carreras, bases } = await import("./carrera.mjs");
  const lista = carpetas.length ? carpetas.map((d) => ({ dir: resolve(d) })) : [...bases(), ...carreras()];
  let fallo = false;
  for (const { dir, repo } of lista) {
    const indice = generarIndice(dir, { repo });
    if (revisar) {
      const error = revisarIndice(dir, indice) ?? (esArchivo(join(dir, ARCHIVO)) ? null : `${join(dir, ARCHIVO)}: no está`);
      if (error) {
        console.error(`error: ${error}`);
        fallo = true;
      } else console.log(`${relative(process.cwd(), join(dir, ARCHIVO)) || ARCHIVO}: al día.`);
    } else if (salida === "-") process.stdout.write(comoTexto(indice));
    else {
      const ruta = salida ? resolve(salida) : join(dir, ARCHIVO);
      writeFileSync(ruta, comoTexto(indice));
      const clases = indice.materias.reduce((n, m) => n + (m.clases?.filter((c) => c.carpeta).length ?? 0), 0);
      console.log(`${ruta}: ${indice.tipo} ${indice.id}, ${indice.materias.length} materias, ${clases} clases publicadas.`);
    }
  }
  if (fallo) process.exit(1);
}
