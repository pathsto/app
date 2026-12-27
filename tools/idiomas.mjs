// Idiomas del contenido. Un solo repo por carrera y los mismos archivos, con una versión por idioma al lado del original:
//   lectura.md      → lectura.en.md        (el Markdown entero, con la huella del original en el frontmatter)
//   clase.json      → clase.en.json        (solo los textos, con la huella del original en "original")
// La estructura (ids, orden, tipos, archivos) vive solo en el original. Una traducción que falta o quedó vieja no rompe
// nada: el sitio muestra el original y el validador avisa. En un atajo con lecciones, que falte un archivo es un error.
// Lo usan el validador, el comando traducir y el sitio. Sin dependencias.
import { sinIds } from "./casos.mjs";
import { archivoLocal, manifiesto } from "./manifiesto-lecciones.mjs";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { normalizarPlan, dirTramo, archivoTramo } from "./formato.mjs";

/** Idiomas por defecto si carrera.json no dice otros. El primero es el del original. */
export const IDIOMAS = ["es", "en"];

/** Los idiomas de la carrera o de la base (carrera.json o base.json → idiomas); el primero es el del original. */
export const idiomasDe = (carrera) => (Array.isArray(carrera?.idiomas) && carrera.idiomas.length ? carrera.idiomas : IDIOMAS);

/** El nombre de un idioma en un idioma: nombreIdioma("en", "es") → "inglés", nombreIdioma("es", "es") → "español". */
export function nombreIdioma(codigo, en = codigo) {
  try {
    return new Intl.DisplayNames([en], { type: "language" }).of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}

/** El nombre de un idioma en ese mismo idioma, con mayúscula: "English", "Español". Para el selector. */
export const autonimo = (codigo) => {
  const n = nombreIdioma(codigo, codigo);
  return n.charAt(0).toLocaleUpperCase(codigo) + n.slice(1);
};

/** lectura.md → lectura.en.md, clase.json → clase.en.json */
export const rutaTraduccion = (ruta, idioma) => ruta.replace(/\.(md|json)$/, `.${idioma}.$1`);

/** ¿Es una traducción? lectura.en.md sí (con en en la lista de idiomas), lectura.md no. */
export const esTraduccion = (ruta, idiomas) => idiomas.slice(1).some((i) => ruta.endsWith(`.${i}.md`) || ruta.endsWith(`.${i}.json`));

const sha = (texto) => createHash("sha256").update(texto).digest("hex").slice(0, 12);
const normalizar = (texto) => texto.replace(/\r\n/g, "\n");

/** Huella de un Markdown original: los primeros 12 caracteres del SHA-256 del archivo, sin los ids de sus casillas: ponerlos no deja vieja la traducción. */
export const huellaMd = (texto) => sha(sinIds(normalizar(texto)));

/** Huella del texto original de un caso (un bloque de partesDeCasos): su título, su enunciado y «Para comparar». Dice qué se resolvió. */
export const huellaDeCaso = ({ titulo, enunciado, comparar }) => sha(JSON.stringify([titulo, enunciado, comparar])).slice(0, 8);

/** Huella de un JSON original: solo de sus textos traducibles, así cambiar la versión o el estado no deja vieja la traducción. */
// En un plan, "tramos" cuenta como "materias" (el nombre de antes): pasar un repo a los nombres nuevos no deja vieja su
// traducción.
const PLANES = new Set(["carrera", "base"]);
export const huellaJson = (tipo, datos) => sha(JSON.stringify(extraer(tipo, PLANES.has(tipo) ? normalizarPlan(datos) : datos)));

/** Una traducción de un plan con la clave de sus tramos como la del original ("tramos" o "materias"). */
function comoElOriginal(tipo, original, traduccion) {
  if (!PLANES.has(tipo) || !traduccion || typeof traduccion !== "object") return traduccion;
  const clave = original && "tramos" in original ? "tramos" : "materias";
  const otra = clave === "tramos" ? "materias" : "tramos";
  if (!(otra in traduccion) || clave in traduccion) return traduccion;
  const { [otra]: tramos, ...resto } = traduccion;
  return { ...resto, [clave]: tramos };
}

/** Separa el frontmatter (--- ... ---) del cuerpo. Solo claves simples "clave: valor", que es lo que usa una traducción. */
export function frontmatter(md) {
  const m = normalizar(md).match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { datos: {}, cuerpo: md };
  const datos = {};
  for (const linea of m[1].split("\n")) {
    const kv = linea.match(/^([A-Za-z_][\w-]*):\s*(.*?)\s*$/);
    if (kv) datos[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  return { datos, cuerpo: normalizar(md).slice(m[0].length) };
}

// --- Qué textos de cada JSON se traducen.
// TEXTO: un string. LISTA: una lista de strings, que se traduce por posición y tiene que tener el mismo largo.
// porId(campo, forma): una lista de objetos, que se traduce por su id (o número), así reordenar o sumar uno no corre los textos.
const TEXTO = "texto";
const LISTA = "lista";
const porId = (campo, forma) => ({ porId: campo, forma });
/** Los objetos de una lista. Lo que no es un objeto lo rechaza el esquema, y acá no se mira. */
const objetos = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

// Las tres preguntas de un tramo o de una clase (docs/formato.md): qué conviene saber antes, qué vas a entender y qué podés
// construir para probarlo, con cómo comprobar que anda.
const TRES_PREGUNTAS = { saber_antes: LISTA, entender: LISTA, construir: { que: TEXTO, comprobar: TEXTO } };

// Un estado de comparacion.json: la palabra que se compara y su frase.
const ESTADO = { estado: TEXTO, texto: TEXTO };

// Un plan trae sus tramos en "tramos" o, con el nombre de antes, en "materias" (tools/formato.mjs): se traducen igual.
export const TEXTOS = {
  carrera: {
    titulo: TEXTO,
    descripcion: TEXTO,
    vertical: { nombre: TEXTO },
    objetivo: TEXTO,
    tramos: porId("id", { titulo: TEXTO, bloque: TEXTO }),
    materias: porId("id", { titulo: TEXTO, bloque: TEXTO }),
  },
  base: { titulo: TEXTO, descripcion: TEXTO, tramos: porId("id", { titulo: TEXTO }), materias: porId("id", { titulo: TEXTO }) },
  materia: {
    ...TRES_PREGUNTAS,
    titulo: TEXTO,
    objetivo: TEXTO,
    objetivo_con_niveles: TEXTO,
    contenidos: LISTA,
    proyecto: TEXTO,
    evaluacion_sin_ia: TEXTO,
    licencia: { texto: TEXTO, codigo: TEXTO },
    clases: porId("numero", { titulo: TEXTO, practica: TEXTO }),
    desafios: porId("numero", { titulo: TEXTO }),
    evaluacion: { verdadero_falso: { criterios: porId("prefijo", { nombre: TEXTO }) } },
  },
  clase: {
    titulo: TEXTO,
    objetivos: LISTA,
    ...TRES_PREGUNTAS,
    bibliografia: porId("ref", { para_que: TEXTO }),
    pasos: porId("id", { titulo: TEXTO, texto: TEXTO, pista: TEXTO, para_que: TEXTO }),
  },
  autoevaluacion: { preguntas: porId("id", { enunciado: TEXTO, explicacion: TEXTO, opciones: LISTA, respuesta_modelo: TEXTO }) },
  recursos: { recursos: porId("id", { titulo: TEXTO, por_que: TEXTO }) },
  desafio: { titulo: TEXTO, objetivos: LISTA },
  // Un curso en cápsulas (tools/capsulas.mjs, docs/capsulas.md): el plan y cada cápsula con sus preguntas.
  capsulas: { titulo: TEXTO, descripcion: TEXTO, unidades: porId("id", { titulo: TEXTO, capsulas: porId("numero", { titulo: TEXTO }) }) },
  capsula: {
    titulo: TEXTO,
    fuentes: porId("ref", { para_que: TEXTO }),
    preguntas: porId("id", { enunciado: TEXTO, explicacion: TEXTO, opciones: LISTA, respuesta_modelo: TEXTO }),
    repaso: porId("id", { enunciado: TEXTO, explicacion: TEXTO, opciones: LISTA, respuesta_modelo: TEXTO }),
  },
  // El caso en cuatro pasos de una cápsula (comparacion.json).
  comparacion: {
    titulo: TEXTO, pide: TEXTO, responde: TEXTO, codigo: TEXTO, inicial: ESTADO, esperado: ESTADO,
    rotulos: { pide: TEXTO, inicial: TEXTO, responde: TEXTO, hizo: TEXTO, esperado: TEXTO, real: TEXTO },
    textos: { pedido: TEXTO, accion: TEXTO, estados: TEXTO, veredicto: TEXTO },
    resultados: porId("id", { nombre: TEXTO, hizo: TEXTO, real: ESTADO, veredicto: TEXTO, cierre: TEXTO, tarjeta: TEXTO }),
    variacion: { responde: TEXTO, esperado: ESTADO, resultados: porId("id", { nombre: TEXTO, real: ESTADO }) },
  },
  // Un atajo con lecciones (tools/atajo.mjs): etapas por id, lecciones por número (sin ceros adelante) y preguntas por id.
  atajo: {
    titulo: TEXTO,
    descripcion: TEXTO,
    nota_tiempo: TEXTO,
    nota_rapida: TEXTO,
    etapas: porId("id", {
      titulo: TEXTO,
      lecciones: porId("numero", { titulo: TEXTO, ficha: { para_que: TEXTO, requisitos: TEXTO, elegilo_si: TEXTO }, preguntas: porId("id", { enunciado: TEXTO, explicacion: TEXTO, opciones: LISTA, respuesta_modelo: TEXTO }) }),
    }),
  },
};

// Los nombres nuevos tienen los textos de los de antes: camino.json es un carrera.json y tramo.json un materia.json.
const ALIAS = { camino: "carrera", tramo: "materia" };

/** Qué esquema le toca a un JSON por su nombre: clase.json → clase, chequeo-1.json → autoevaluacion, camino.json → carrera. */
export const tipoJson = (archivo) => {
  const base = archivo.split("/").at(-1).replace(/\.json$/, "");
  const tipo = ALIAS[base] ?? base;
  return tipo in TEXTOS ? tipo : "autoevaluacion";
};

function extraerForma(forma, datos) {
  const out = {};
  for (const [k, f] of Object.entries(forma)) {
    const v = datos?.[k];
    if (v === undefined || v === null) continue;
    if (f === TEXTO && typeof v === "string") out[k] = v;
    else if (f === LISTA && Array.isArray(v)) out[k] = v.filter((x) => typeof x === "string");
    else if (f.porId && Array.isArray(v)) {
      const items = {};
      for (const item of objetos(v)) {
        const textos = extraerForma(f.forma, item);
        if (Object.keys(textos).length) items[String(item[f.porId])] = textos;
      }
      if (Object.keys(items).length) out[k] = items;
    } else if (typeof f === "object" && !f.porId && typeof v === "object") {
      const sub = extraerForma(f, v);
      if (Object.keys(sub).length) out[k] = sub;
    }
  }
  return out;
}

/** Los textos traducibles de un JSON original, con la forma que tiene su traducción. Sirve de plantilla para traducir. */
export const extraer = (tipo, datos) => extraerForma(TEXTOS[tipo], datos);

function aplicarForma(forma, original, trad) {
  if (!trad || typeof trad !== "object") return original;
  const out = { ...original };
  for (const [k, f] of Object.entries(forma)) {
    const t = trad[k];
    const o = original?.[k];
    if (t === undefined || o === undefined || o === null) continue;
    if (f === TEXTO && typeof t === "string" && typeof o === "string") out[k] = t;
    else if (f === LISTA && Array.isArray(t) && Array.isArray(o) && t.length === o.length && t.every((x) => typeof x === "string")) out[k] = t;
    else if (f.porId && Array.isArray(o) && typeof t === "object" && !Array.isArray(t)) {
      out[k] = o.map((item) => (t[String(item[f.porId])] ? aplicarForma(f.forma, item, t[String(item[f.porId])]) : item));
    } else if (typeof f === "object" && !f.porId && typeof o === "object") out[k] = aplicarForma(f, o, t);
  }
  return out;
}

/** El original con los textos de la traducción encima. Lo que la traducción no trae queda como en el original. */
export const aplicar = (tipo, original, traduccion) => aplicarForma(TEXTOS[tipo], original, comoElOriginal(tipo, original, traduccion));

function revisarForma(forma, original, trad, camino, errores, avisos) {
  if (typeof trad !== "object" || trad === null || Array.isArray(trad)) return errores.push(`${camino || "la traducción"} tendría que ser un objeto`);
  for (const [k, t] of Object.entries(trad)) {
    const f = forma[k];
    const donde = camino ? `${camino}.${k}` : k;
    if (!f) {
      avisos.push(`${donde} no es un texto que se traduzca, y se ignora`);
      continue;
    }
    const o = original?.[k];
    if (f === TEXTO) {
      if (typeof t !== "string") errores.push(`${donde} tendría que ser un texto`);
      else if (o === undefined) avisos.push(`${donde} no está en el original, y se ignora`);
    } else if (f === LISTA) {
      if (!Array.isArray(t) || !t.every((x) => typeof x === "string")) errores.push(`${donde} tendría que ser una lista de textos`);
      else if (!Array.isArray(o)) avisos.push(`${donde} no está en el original, y se ignora`);
      else if (t.length !== o.length) avisos.push(`${donde} tiene ${t.length} textos y el original ${o.length}: se muestra el original hasta que tengan el mismo largo`);
    } else if (f.porId) {
      if (typeof t !== "object" || t === null || Array.isArray(t)) {
        errores.push(`${donde} tendría que ser un objeto con un texto por ${f.porId}`);
        continue;
      }
      const delOriginal = new Map(objetos(o).map((item) => [String(item[f.porId]), item]));
      for (const [id, item] of Object.entries(t)) {
        if (!delOriginal.has(id)) avisos.push(`${donde}.${id}: no hay ${f.porId} ${id} en el original, y se ignora`);
        else revisarForma(f.forma, delOriginal.get(id), item, `${donde}.${id}`, errores, avisos);
      }
    } else revisarForma(f, o, t, donde, errores, avisos);
  }
}

/** Qué está mal en la forma de una traducción de JSON. Errores: tipos equivocados. Avisos: textos que el original no tiene. */
export function revisar(tipo, original, traduccion) {
  const errores = [];
  const avisos = [];
  const { original: _huella, ...textos } = comoElOriginal(tipo, original, traduccion) ?? {};
  revisarForma(TEXTOS[tipo], original, textos, "", errores, avisos);
  return { errores, avisos };
}

// --- Qué archivos se traducen, agrupados por lo que muestra el sitio: la carrera (o la base), cada materia, cada clase, cada desafío y la evaluación de cada materia.

const esArchivo = (ruta) => existsSync(ruta) && statSync(ruta).isFile();
const leerJson = (ruta) => {
  try {
    return JSON.parse(readFileSync(ruta, "utf8"));
  } catch {
    return null;
  }
};

/**
 * El archivo principal de un repo de contenido: carrera.json en una carrera, base.json en una base de materias comunes,
 * capsulas.json en un curso en cápsulas, atajo.json en un atajo con lecciones.
 * { tipo: "carrera" | "base" | "capsulas" | "atajo", archivo, datos }, o null si no hay ninguno que se pueda leer.
 */
export function leerRaiz(contentDir) {
  for (const [tipo, archivo] of [["atajo", "atajo.json"], ["carrera", "camino.json"], ["carrera", "carrera.json"], ["base", "base.json"], ["capsulas", "capsulas.json"]]) {
    if (!esArchivo(join(contentDir, archivo))) continue;
    const datos = leerJson(join(contentDir, archivo));
    return datos ? { tipo, archivo, datos: normalizarPlan(datos) } : null;
  }
  return null;
}

/**
 * Las unidades de traducción de una carrera o de una base: [{ id, nombre, dir, archivos: [archivo relativo a dir] }].
 * Lee lo que haya sin validarlo: lo que no se puede leer simplemente no aparece (el validador ya da el error).
 * Las materias comunes de una carrera (las que tienen "desde") se traducen en su base, no en la carrera.
 */
export function unidadesDeTraduccion(contentDir, conLecciones = true) {
  const unidades = [];
  const r = leerRaiz(contentDir);
  if (!r) return unidades;
  if (r.tipo === "capsulas") return unidadesDeCapsulas(contentDir, r, conLecciones);
  if (r.tipo === "atajo") return unidadesDeAtajo(contentDir, r.datos);
  const extra = r.tipo === "carrera" && esArchivo(join(contentDir, "INICIO.md")) ? ["INICIO.md"] : [];
  unidades.push({ id: r.tipo, tipo: r.tipo, dir: contentDir, archivos: [r.archivo, ...extra] });
  for (const m of r.datos.materias ?? []) {
    if (m.desde) continue;
    const base = dirTramo(contentDir, m.id);
    const archivoMateria = archivoTramo(base);
    const materia = leerJson(join(base, archivoMateria));
    if (!materia) continue;
    unidades.push({ id: m.id, tipo: "materia", dir: base, archivos: [archivoMateria, ...(esArchivo(join(base, "recursos.json")) ? ["recursos.json"] : [])] });
    for (const c of materia.clases ?? []) {
      if (!c.carpeta) continue;
      const dir = join(base, "clases", c.carpeta);
      const clase = leerJson(join(dir, "clase.json"));
      if (!clase) continue;
      const archivos = ["clase.json"];
      for (const p of clase.pasos ?? []) for (const campo of ["archivo", "solucion", "plantilla"]) if (typeof p[campo] === "string" && !archivos.includes(p[campo])) archivos.push(p[campo]);
      unidades.push({ id: `${m.id}/${String(c.numero).padStart(2, "0")}`, tipo: "clase", dir, archivos: archivos.filter((a) => esArchivo(join(dir, a))) });
    }
    for (const u of materia.desafios ?? []) {
      if (!u.carpeta) continue;
      const dir = join(base, "desafios", u.carpeta);
      const d = leerJson(join(dir, "desafio.json"));
      if (!d) continue;
      const textos = d.validacion === "agente" ? ["validador.md", "comparar.md", "autoevaluacion.json"] : [d.escrita?.rubrica ?? "rubrica.md"];
      const archivos = ["desafio.json", "consigna.md", ...textos].filter((a, i, l) => l.indexOf(a) === i && esArchivo(join(dir, a)));
      unidades.push({ id: `${m.id}/desafio-${String(u.numero).padStart(2, "0")}`, tipo: "desafio", dir, archivos });
    }
    // La evaluación de la materia (examinador, casos, lista y verdadero o falso) se traduce como una unidad aparte.
    const ev = materia.evaluacion;
    if (ev && typeof ev.carpeta === "string") {
      const dir = join(base, ev.carpeta);
      const archivos = [ev.examinador, ev.casos?.archivo, ev.lista, ev.verdadero_falso?.archivo].filter((a) => typeof a === "string" && esArchivo(join(dir, a)));
      if (archivos.length) unidades.push({ id: `${m.id}/evaluacion`, tipo: "evaluacion", dir, archivos });
    }
  }
  return unidades;
}

/**
 * Las unidades de traducción de un curso en cápsulas: el curso (capsulas.json, INICIO.md y recursos.json) y cada cápsula
 * escrita (capsula.json y texto.md), con su id <unidad>/<NN>.
 */
function unidadesDeCapsulas(contentDir, r, conLecciones) {
  const raiz = ["capsulas.json", "INICIO.md", "recursos.json"].filter((a) => esArchivo(join(contentDir, a)));
  const unidades = [{ id: "capsulas", tipo: "capsulas", dir: contentDir, archivos: raiz }];
  if (conLecciones) {
    try {
      const { archivos } = manifiesto(contentDir, r.datos);
      if (archivos.size) unidades.push({ id: "lecciones", tipo: "lecciones", dir: contentDir, archivos: [...archivos.keys()] });
    } catch {
      // El validador informa el error de contrato. Nunca enumerar rutas sin validar.
    }
  }
  for (const u of r.datos.unidades ?? []) {
    for (const c of u.capsulas ?? []) {
      if (typeof c.carpeta !== "string") continue;
      const dir = join(contentDir, "unidades", `${String(u.numero).padStart(2, "0")}-${u.id}`, c.carpeta);
      const archivos = ["capsula.json", "texto.md", "comparacion.json"].filter((a) => esArchivo(join(dir, a)));
      if (archivos.includes("capsula.json")) unidades.push({ id: `${u.id}/${String(c.numero).padStart(2, "0")}`, tipo: "capsula", dir, archivos });
    }
  }
  return unidades;
}

/**
 * Las unidades de traducción de un atajo con lecciones: el plan (atajo.json, INICIO.md y recursos.json), cada lección, con
 * su id <etapa>/<NN>, y los Markdown que se ofrecen para bajar. Las demás descargas no se traducen: si hay una versión en
 * inglés, se declara aparte.
 */
function unidadesDeAtajo(contentDir, plan) {
  // Una ruta que no es local, o que ya es una traducción, no se enumera: el error lo da el validador.
  const locales = (rutas) =>
    rutas.filter((ruta) => {
      try {
        return typeof ruta === "string" && !ruta.endsWith(".en.md") && !!archivoLocal(contentDir, ruta, true);
      } catch {
        return false;
      }
    });
  const unidad = (id, tipo, rutas) => ({ id, tipo, dir: contentDir, archivos: locales(rutas) });
  return [
    unidad("atajo", "atajo", ["atajo.json", "INICIO.md", "recursos.json"]),
    ...objetos(plan.etapas).flatMap((e) => objetos(e.lecciones).map((l) => unidad(`${e.id}/${String(l.numero).padStart(2, "0")}`, "leccion", [l.preparacion?.texto, l.lectura, l.practica, l.solucion]))),
    unidad("archivos", "archivos", (Array.isArray(plan.archivos) ? plan.archivos : []).filter((a) => /\.md$/.test(a))),
  ].filter((u) => u.archivos.length);
}

/** La huella que tendría que tener hoy la traducción de un archivo original. null si el original no se puede leer. */
export function huellaDe(rutaOriginal) {
  if (!esArchivo(rutaOriginal)) return null;
  try {
    const texto = readFileSync(rutaOriginal, "utf8");
    if (rutaOriginal.endsWith(".md")) return huellaMd(texto);
    return huellaJson(tipoJson(rutaOriginal), JSON.parse(texto));
  } catch {
    return null;
  }
}

/**
 * Estado de la traducción de un archivo a un idioma:
 * { estado: "falta" | "al-dia" | "desactualizada" | "sin-huella", huella, dice?, errores, avisos }
 * huella es la del original hoy; dice, la que anotó la traducción.
 */
export function estadoArchivo(dir, archivo, idioma) {
  const original = join(dir, archivo);
  const traduccion = join(dir, rutaTraduccion(archivo, idioma));
  const huella = huellaDe(original);
  const r = { archivo, traduccion: rutaTraduccion(archivo, idioma), huella, errores: [], avisos: [] };
  if (!esArchivo(traduccion)) return { ...r, estado: "falta" };
  let texto;
  try {
    texto = readFileSync(traduccion, "utf8");
  } catch (e) {
    return { ...r, estado: "sin-huella", errores: [`no se puede leer (${e.code})`] };
  }
  let dice;
  if (archivo.endsWith(".md")) {
    dice = frontmatter(texto).datos.original;
  } else {
    let datos;
    try {
      datos = JSON.parse(texto);
    } catch (e) {
      return { ...r, estado: "sin-huella", errores: [`no se puede leer como JSON (${e.message})`] };
    }
    dice = typeof datos?.original === "string" ? datos.original : undefined;
    const orig = leerJson(original);
    if (orig) {
      const { errores, avisos } = revisar(tipoJson(archivo), orig, datos);
      r.errores.push(...errores);
      r.avisos.push(...avisos);
    }
  }
  if (!dice) {
    const como = archivo.endsWith(".md") ? `un frontmatter con "original: ${huella}"` : `el campo "original": "${huella}"`;
    r.errores.push(`no dice de qué versión del original sale: le falta ${como}`);
    return { ...r, estado: "sin-huella" };
  }
  return { ...r, dice, estado: dice === huella ? "al-dia" : "desactualizada" };
}

/** Estado de cada unidad en cada idioma que no es el original. */
export function estadoTraducciones(contentDir, idiomas, conLecciones = true) {
  const lista = idiomas ?? idiomasDe(leerRaiz(contentDir)?.datos);
  return unidadesDeTraduccion(contentDir, conLecciones).flatMap((u) =>
    lista.slice(1).filter((i) => u.tipo !== "lecciones" || i === "en").map((idioma) => {
      const archivos = u.archivos.map((a) => estadoArchivo(u.dir, a, idioma));
      const cuenta = (e) => archivos.filter((a) => a.estado === e).length;
      return { ...u, idioma, archivos, alDia: cuenta("al-dia"), desactualizadas: cuenta("desactualizada") + cuenta("sin-huella"), faltan: cuenta("falta") };
    }),
  );
}

/** Resumen de una unidad: "completa", "parcial" (algo traducido) o "ninguna". */
export const cobertura = (u) => (u.faltan === 0 ? "completa" : u.faltan === u.archivos.length ? "ninguna" : "parcial");
