// Los desafíos que se validan con un asistente ("validacion": "agente" en desafio.json; docs/formato.md): no traen pruebas
// automáticas, sino un texto para pegar en un asistente (validador.md) y otro para comparar sin él (comparar.md).
// Los demás son como siempre, con sus pruebas. No se adivina por los archivos: así a uno de pruebas incompleto le siguen faltando.
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { Marked } from "marked";
import { FORMATOS_IMAGEN } from "./medios.mjs";
import { extraer, frontmatter, tipoJson } from "./idiomas.mjs";
import { conTodoALaVista, leerMarcas, segunNiveles } from "./marcas.mjs";

/** Cómo se valida un desafío. Si no lo dice, con sus pruebas. */
export const VALIDACIONES = ["pruebas", "agente"];
export const conAsistente = (desafio) => desafio?.validacion === "agente";

/** Los textos de un desafío con asistente. Todos se traducen. */
export const TEXTOS_ASISTENTE = ["consigna.md", "validador.md", "comparar.md"];
/** Optativa: preguntas de opción para comprobarse, que no cuentan para nada. */
export const PREGUNTAS = "autoevaluacion.json";
/** Lo que es de los desafíos con pruebas. */
const DE_PRUEBAS = ["rubrica.md", "entorno", "pruebas", "solucion", "trampas"];
/** validador.md se copia entero y se pega en un asistente: más largo, puede no entrar. Se mide lo que se copia, con los niveles prendidos y con los niveles apagados (tools/marcas.mjs). */
export const TOPE_VALIDADOR = 25_000;

/** Lo que puede pesar un archivo de trabajo: se baja de una vez, y Cloudflare no publica uno de más de 25 MiB. */
export const TOPE_ARCHIVO = 5 * 1024 * 1024;

/** papeles.txt → papeles.en.txt. Como las traducciones, con cualquier extensión. */
export const parEn = (archivo, idioma) => archivo.replace(/(\.[^./\\]+)?$/, (extension) => `.${idioma}${extension}`);

/** Cómo se llama un archivo de trabajo. Es el mismo patrón que tiene schemas/desafio.schema.json. */
const NOMBRE = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;
export const COMO_NOMBRAR = "un archivo de trabajo va suelto en la carpeta y se llama con letras sin acento, números, puntos y guiones, sin espacios";

const esArchivo = (ruta) => existsSync(ruta) && statSync(ruta).isFile();

/**
 * Por qué no se puede ofrecer para bajar, o null. Un enlace simbólico puede llevar a un archivo de afuera del repo, también si el
 * enlace es una de sus carpetas: <repo>/tramos/<tramo>/desafios/<desafío>. La del repo sí puede serlo.
 */
function problemaDeArchivo(ruta) {
  const datos = lstatSync(ruta);
  if (datos.isSymbolicLink()) return "es un enlace simbólico, y va el archivo";
  const carpetas = [1, 2, 3, 4].map((n) => resolve(ruta, ...Array(n).fill("..")));
  const enlace = carpetas.find((c) => lstatSync(c).isSymbolicLink());
  if (enlace) return `la carpeta ${basename(enlace)} es un enlace simbólico, y va la carpeta`;
  if (datos.size > TOPE_ARCHIVO) return `pesa ${(datos.size / 1024 / 1024).toFixed(1)} MB, y el tope es ${TOPE_ARCHIVO / 1024 / 1024}`;
  return /\.html?$/i.test(ruta) ? "es una página web: Cloudflare le saca la extensión al bajarla" : null;
}

/** Los archivos de trabajo que se pueden bajar: los que nombra desafio.json y su par en cada idioma. Uno que no se puede ofrecer frena el armado. */
export function archivosParaBajar(dir, desafio, idiomas) {
  return (desafio.archivos ?? []).flatMap((f) => [f, ...idiomas.map((i) => parEn(f, i))]).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (!NOMBRE.test(nombre)) throw new Error(`${ruta}: ${COMO_NOMBRAR}`);
    if (!esArchivo(ruta)) return [];
    const problema = problemaDeArchivo(ruta);
    if (problema) throw new Error(`${ruta}: ${problema}`);
    return [{ nombre, ruta }];
  });
}

/** Los enlaces y las imágenes de un Markdown, sin los que están en código. */
function destinos(texto) {
  const lista = [];
  const marked = new Marked({ gfm: true });
  marked.walkTokens(marked.lexer(texto), (t) => {
    if (t.type === "link" || t.type === "image") lista.push({ imagen: t.type === "image", href: t.href });
    // El HTML a mano también puede traerlos.
    if (t.type === "html") for (const [, atributo, href] of t.text.matchAll(/\s(href|src)\s*=\s*["']([^"']*)["']/gi)) lista.push({ imagen: atributo.toLowerCase() === "src", href });
  });
  return lista;
}
const esRelativo = (href) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href);

/**
 * Los errores de la carpeta de un desafío con asistente, sin los del esquema ni los de las preguntas. idiomas: los de las
 * traducciones. leer: lee un archivo de texto. repo: la carpeta del repo, de donde no puede salir un enlace.
 */
export function erroresConAsistente(dir, desafio, idiomas, leer, repo) {
  const errores = [];
  const ruta = join(dir, "desafio.json");
  const con = (archivo) => [archivo, ...idiomas.map((i) => parEn(archivo, i))];
  for (const f of TEXTOS_ASISTENTE) if (!esArchivo(join(dir, f))) errores.push(`${dir}: falta ${f}`);
  for (const f of DE_PRUEBAS) if (existsSync(join(dir, f))) errores.push(`${dir}: se valida con un asistente y trae ${f}${f.endsWith(".md") ? "" : "/"}, que es de los desafíos con pruebas`);

  const imagenes = new Set();
  for (const archivo of TEXTOS_ASISTENTE.flatMap(con)) {
    const rutaMd = join(dir, archivo);
    if (!esArchivo(rutaMd)) continue;
    const texto = frontmatter(leer(rutaMd)).cuerpo;
    if (!texto.trim()) errores.push(`${rutaMd}: está vacío`);
    const paraCopiar = archivo.startsWith("validador.");
    for (const { imagen, href } of destinos(conTodoALaVista(texto))) {
      if (paraCopiar && (imagen || esRelativo(href))) errores.push(`${rutaMd}: tiene ${imagen ? "una imagen" : "un enlace relativo"} (${href}), y se copia como texto: en un asistente no anda`);
      if (paraCopiar || !esRelativo(href)) continue;
      let destino = href.split(/[?#]/)[0];
      try { destino = decodeURIComponent(destino); } catch { /* se busca como está escrito */ }
      const absoluta = resolve(dirname(rutaMd), destino);
      if (imagen) imagenes.add(absoluta); // que exista lo mira tools/medios.mjs
      else if (isAbsolute(destino) || relative(repo, absoluta).startsWith("..")) errores.push(`${rutaMd}: enlaza a ${href}, que queda fuera del repo`);
      else if (!existsSync(absoluta)) errores.push(`${rutaMd}: enlaza a ${href}, que no existe`);
    }
    const [prendido, apagado] = leerMarcas(texto).errores.length ? [texto, texto] : [true, false].map((si) => segunNiveles(texto, si));
    const [largo, cuando] = [[prendido, " con los niveles prendidos"], [apagado, " con los niveles apagados"]].map(([x, c]) => [[...x].length, prendido === apagado ? "" : c]).sort(([a], [b]) => b - a)[0];
    if (paraCopiar && largo > TOPE_VALIDADOR) errores.push(`${rutaMd}: tiene ${largo} caracteres${cuando}, y el tope es ${TOPE_VALIDADOR}: más largo puede no entrar en un asistente`);
  }

  // Los archivos de trabajo se declaran, para que ninguno quede publicado sin querer ni se nombre uno que no está.
  const declarados = desafio.archivos ?? [];
  const propios = new Set(["desafio.json", PREGUNTAS, ...TEXTOS_ASISTENTE].flatMap(con));
  const enOtroIdioma = (f) => idiomas.find((i) => f.replace(/\.[^.]+$/, "").endsWith(`.${i}`));
  const sinIdioma = (f) => f.replace(`.${enOtroIdioma(f)}`, "");
  for (const f of declarados) {
    if (enOtroIdioma(f)) errores.push(`${ruta}: archivos nombra ${f}, que es una traducción: se nombra ${sinIdioma(f)}, y la traducción va al lado`);
    else if (propios.has(f) || DE_PRUEBAS.includes(f)) errores.push(`${ruta}: archivos nombra ${f}, que no es un archivo de trabajo`);
    else if (!esArchivo(join(dir, f))) errores.push(`${ruta}: archivos nombra ${f}, que no existe`);
    else for (const x of con(f).filter((x) => esArchivo(join(dir, x)))) {
      const problema = problemaDeArchivo(join(dir, x));
      if (problema) errores.push(`${join(dir, x)}: ${problema}`);
    }
  }
  const conocidos = new Set([...propios, ...declarados.flatMap(con)]);
  for (const f of existsSync(dir) ? readdirSync(dir, { recursive: true }).map(String).sort() : []) {
    const absoluta = join(dir, f);
    const partes = f.split(/[\\/]/);
    if (partes.some((p) => p.startsWith("."))) continue; // .DS_Store y otros ocultos
    if (!esArchivo(absoluta) || DE_PRUEBAS.includes(partes[0]) || conocidos.has(f)) continue;
    if (imagenes.has(resolve(absoluta)) && FORMATOS_IMAGEN[extname(f).toLowerCase()]) continue;
    if (partes.length > 1) errores.push(`${dir}: hay ${f}, y los archivos de trabajo van sueltos en la carpeta del desafío`);
    else if (!NOMBRE.test(f)) errores.push(`${dir}: hay ${f}, y ${COMO_NOMBRAR}`);
    else if (enOtroIdioma(f)) errores.push(`${dir}: hay ${f}, y ${declarados.includes(sinIdioma(f)) || esArchivo(join(dir, sinIdioma(f))) ? `desafio.json no nombra ${sinIdioma(f)} en archivos` : `falta ${sinIdioma(f)}, del que es la traducción`}`);
    else errores.push(`${dir}: hay ${f} y desafio.json no lo nombra en archivos`);
  }
  return errores;
}

/** Los errores de las preguntas de un desafío con asistente. Cuántas son y su forma los mira el esquema. */
export function erroresDePreguntas(ruta, { preguntas }) {
  const errores = [];
  const vistos = new Set();
  for (const q of preguntas) {
    if (vistos.has(q.id)) errores.push(`${ruta}: la pregunta ${q.id} está repetida`);
    vistos.add(q.id);
    if (q.tipo !== "opcion") errores.push(`${ruta}: la pregunta ${q.id} no es de opción`);
    else if (q.correcta >= q.opciones.length) errores.push(`${ruta}: la pregunta ${q.id} marca como correcta una opción que no existe`);
  }
  return errores;
}

/**
 * Los errores de una traducción de las preguntas que no tiene los mismos ids que el original, en cualquier orden: el sitio mostraría
 * esa pregunta en el idioma original, sin decirlo. También en un borrador. Que falte el archivo entero, o que no se pueda leer, lo miran
 * las traducciones.
 */
export function erroresDeIds(dir, { preguntas }, idiomas) {
  const suyos = [...new Set(preguntas.map((q) => q.id))];
  return idiomas.flatMap((idioma) => {
    const ruta = join(dir, parEn(PREGUNTAS, idioma));
    let otra;
    try { otra = JSON.parse(readFileSync(ruta, "utf8")); } catch { return []; }
    if (!esObjeto(otra) || (otra.preguntas !== undefined && !esObjeto(otra.preguntas))) return [];
    const ids = Object.keys(otra.preguntas ?? {}), faltan = suyos.filter((id) => !ids.includes(id)), ajenos = ids.filter((id) => !suyos.includes(id));
    if (!faltan.length && !ajenos.length) return [];
    return [`${ruta}: no tiene las mismas preguntas que ${PREGUNTAS}${faltan.length ? `; faltan los ids ${nombrar(faltan)}` : ""}${ajenos.length ? `; no son del original los ids ${nombrar(ajenos)}` : ""}`];
  });
}
/** Entre comillas si se confunde: vacío, con espacios o con una coma. */
const nombrar = (ids) => ids.map((id) => (/^[^\s,"]+$/.test(id) ? id : JSON.stringify(id))).join(", ");
const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);

/** Los errores de las traducciones de un desafío con asistente ya publicado: en un borrador, lo mismo es un aviso. archivos: los de estadoTraducciones. */
export const erroresDeTraduccion = (dir, archivos, idioma) =>
  archivos.flatMap((a) => {
    const que = a.estado === "falta" ? `falta el ${idioma}` : a.estado === "desactualizada" ? `el ${idioma} quedó viejo` : incompleta(dir, a) ? `el ${idioma} está incompleto` : null;
    return que ? [`${join(dir, a.archivo)}: ${que} (${basename(a.traduccion)}), y el desafío está publicado`] : [];
  });

/** Si a la traducción de un JSON le falta algún texto. */
function incompleta(dir, { archivo, traduccion }) {
  if (!archivo.endsWith(".json")) return false;
  try {
    const [original, otra] = [archivo, traduccion].map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
    return !estaTodo(extraer(tipoJson(archivo), original), otra);
  } catch {
    return false; // el error ya lo dan las traducciones
  }
}
const estaTodo = (original, otra) =>
  typeof original === "string" ? typeof otra === "string" && otra.trim() !== ""
  : Array.isArray(original) ? Array.isArray(otra) && otra.length === original.length && original.every((x, i) => estaTodo(x, otra[i]))
  : !!otra && typeof otra === "object" && Object.entries(original).every(([k, x]) => estaTodo(x, otra[k]));
