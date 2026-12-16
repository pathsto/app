// Cursos en cápsulas: un repo con capsulas.json (el plan: unidades y cápsulas en orden), INICIO.md, recursos.json y una
// carpeta por cápsula en unidades/<NN>-<unidad>/<NN>-<nombre>/ con capsula.json (título, fuentes y preguntas) y texto.md
// (la idea, en 2 o 3 minutos de lectura). El formato y qué controla el validador: docs/capsulas.md.
// Lo usan el validador (validarCapsulas), el comando traducir (por tools/idiomas.mjs) y el sitio (site/src/lib/capsulas.ts).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { frontmatter, idiomasDe, rutaTraduccion } from "./idiomas.mjs";
import { revisarMedios } from "./medios.mjs";

/** Palabras de texto.md como mucho: unos 2 o 3 minutos de lectura. Una integración puede ser un poco más larga. */
export const PALABRAS_CAPSULA = 450;
export const PALABRAS_INTEGRACION = 900;
/** Preguntas de memoria al final: una o dos en una cápsula, hasta cuatro en una integración. */
export const PREGUNTAS_CAPSULA = 2;
export const PREGUNTAS_INTEGRACION = 4;
/** Cuántas cápsulas van entre dos integraciones. */
export const ENTRE_INTEGRACIONES = [5, 7];
/** A cuántos días de leer una cápsula vuelve una de sus preguntas, si capsulas.json no dice otros. */
export const REPASO = [1, 3, 7, 21];
/** Las respuestas de repaso se guardan como preguntas repaso-<días>-<intento>-<id>: una pregunta de la cápsula no puede empezar así. */
export const PREFIJO_REPASO = "repaso-";
/** Direcciones del curso que no pueden ser el id de una unidad: /capsulas/<curso>/repaso/ y preguntas.json. */
export const UNIDADES_RESERVADAS = ["repaso", "preguntas"];
/** Lo más largo que puede ser el id de una pregunta para que repaso-<días>-<intento>-<id> entre en los 64 de la API. */
export const largoIdPregunta = (dias) => 64 - `${PREFIJO_REPASO}${Math.max(...dias)}-99-`.length;
/** Una correcta más larga que esto, contra el promedio de las otras opciones, se reconoce por el largo. */
export const CORRECTA_LARGA = 1.5;

/**
 * Avisos de cómo están armadas las preguntas de opción de una unidad: la correcta casi siempre en el mismo lugar, o
 * mucho más larga que las otras (se adivina por la forma, sin saber). preguntas: [{ ruta, q }].
 */
export function avisosDeOpciones(unidad, preguntas) {
  const avisos = [];
  const deOpcion = preguntas.filter(({ q }) => q.tipo === "opcion" && Array.isArray(q.opciones) && q.correcta < q.opciones.length);
  for (const { ruta, q } of deOpcion) {
    const otras = q.opciones.filter((_, i) => i !== q.correcta);
    const promedio = otras.reduce((n, o) => n + o.length, 0) / (otras.length || 1);
    if (otras.length && q.opciones[q.correcta].length > CORRECTA_LARGA * promedio)
      avisos.push(`${ruta}: en la pregunta ${q.id} la correcta es mucho más larga que las otras opciones; emparejá los largos para que no se reconozca por la forma`);
  }
  if (deOpcion.length >= 4) {
    const cuenta = new Map();
    for (const { q } of deOpcion) cuenta.set(q.correcta, (cuenta.get(q.correcta) ?? 0) + 1);
    const [lugar, n] = [...cuenta].sort((a, b) => b[1] - a[1])[0];
    if (n > Math.ceil(deOpcion.length / 2))
      avisos.push(`unidad ${unidad.id}: la correcta es la opción ${lugar + 1} en ${n} de ${deOpcion.length} preguntas de opción; variá el lugar`);
  }
  return avisos;
}

const esArchivo = (ruta) => existsSync(ruta) && statSync(ruta).isFile();
const esCarpeta = (ruta) => existsSync(ruta) && statSync(ruta).isDirectory();
const dos = (n) => String(n).padStart(2, "0");

/** La carpeta de una unidad, dentro de unidades/: 01-argumentos. */
export const carpetaUnidad = (u) => `${dos(u.numero)}-${u.id}`;
/** El id de una cápsula, con el que se guarda el avance: argumentos/01. */
export const idCapsula = (u, c) => `${u.id}/${dos(c.numero)}`;
/** Los días de repaso del curso. */
export const repasoDe = (curso) => (Array.isArray(curso?.repaso) && curso.repaso.length ? [...curso.repaso].sort((a, b) => a - b) : REPASO);
/** El tipo de una cápsula del plan: capsula o integracion. */
export const tipoDe = (c) => c.tipo ?? "capsula";

/**
 * Las palabras de un Markdown, como las cuenta quien lee: sin el frontmatter, los comentarios, las direcciones de los
 * enlaces ni el código de los diagramas o las fórmulas aparte.
 */
export function contarPalabras(md) {
  const texto = frontmatter(md)
    .cuerpo.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ");
  return (texto.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).length;
}

/**
 * Las tarjetas de texto de una cápsula: texto.md se corta en cada sección «## ». La primera es lo que va antes de la
 * primera sección (sin título: lleva el de la cápsula); las demás, cada sección con su título. [{ titulo, cuerpo }]
 */
export function partesDe(md) {
  const cuerpo = frontmatter(md).cuerpo.replace(/<!--[\s\S]*?-->/g, "");
  const trozos = cuerpo.split(/^## +/m);
  const partes = [];
  const primera = trozos.shift().trim();
  if (primera) partes.push({ titulo: null, cuerpo: primera });
  for (const t of trozos) {
    const [titulo, ...resto] = t.split("\n");
    partes.push({ titulo: titulo.trim(), cuerpo: resto.join("\n").trim() });
  }
  return partes;
}

/** Palabras por tarjeta de texto, como mucho: que entre en una pantalla de celular (390 × 844) con letra cómoda. */
export const PALABRAS_TARJETA = 120;
/** Tarjetas de texto de una cápsula, como mucho: con más, está pidiendo partirse en dos. */
export const TARJETAS_CAPSULA = 3;

/** El tope de palabras de una cápsula según su tipo. */
export const topePalabras = (tipo) => (tipo === "integracion" ? PALABRAS_INTEGRACION : PALABRAS_CAPSULA);

/**
 * Las cápsulas del plan en orden, con su unidad y su carpeta: [{ unidad, capsula, id, tipo, dir|null }]. dir es la
 * carpeta de la cápsula si la tiene (aunque todavía no exista).
 */
export function enOrden(curso, contentDir) {
  return (curso.unidades ?? []).flatMap((u) =>
    (u.capsulas ?? []).map((c) => ({
      unidad: u,
      capsula: c,
      id: idCapsula(u, c),
      tipo: tipoDe(c),
      dir: c.carpeta ? join(contentDir, "unidades", carpetaUnidad(u), c.carpeta) : null,
    })),
  );
}

/**
 * Las integraciones fuera de ritmo: entre dos integraciones (y antes de la primera) tiene que haber de 5 a 7 cápsulas,
 * y al final no pueden quedar más de 7 sin integrar. Cuenta las planificadas también. Devuelve avisos.
 */
export function avisosDeRitmo(curso) {
  const [min, max] = ENTRE_INTEGRACIONES;
  const avisos = [];
  let desde = 0;
  for (const { unidad, capsula, tipo } of enOrden(curso, "")) {
    if (tipo === "integracion") {
      if (desde < min || desde > max) avisos.push(`la integración ${unidad.numero}.${capsula.numero} («${capsula.titulo}») llega después de ${desde} cápsula(s), y va cada ${min} a ${max}`);
      desde = 0;
    } else desde++;
  }
  if (desde > max) avisos.push(`las últimas ${desde} cápsulas no tienen una integración después, y va una cada ${min} a ${max}`);
  return avisos;
}

/**
 * Valida un curso en cápsulas. compilar(tipo) devuelve el validador Ajv del esquema (capsulas, capsula, recursos);
 * traducciones(idiomas, errores, avisos) revisa las traducciones y devuelve su estado (lo da el validador general).
 */
export function validarCapsulas(contentDir, { compilar, traducciones = () => [], reservadas = [] }) {
  const errores = [];
  const avisos = [];
  const leer = (ruta) => {
    try {
      return JSON.parse(readFileSync(ruta, "utf8"));
    } catch (e) {
      errores.push(`${ruta}: no se puede leer como JSON (${e.message})`);
      return null;
    }
  };
  const chequear = (tipo, ruta, datos) => {
    if (!datos) return false;
    const validar = compilar(tipo);
    if (validar(datos)) return true;
    for (const e of validar.errors) errores.push(`${ruta}${e.instancePath}: ${e.message}${e.keyword === "const" ? ` (${e.params.allowedValue})` : ""}`);
    return false;
  };

  const ruta = join(contentDir, "capsulas.json");
  const curso = leer(ruta);
  if (!chequear("capsulas", ruta, curso)) return { errores, avisos, traducciones: [] };
  if (reservadas.includes(curso.id)) errores.push(`${ruta}: el id ${curso.id} es una dirección de la app; elegí otro`);
  if (idiomasDe(curso).includes(curso.id) || /^[a-z]{2,3}$/.test(curso.id)) errores.push(`${ruta}: el id ${curso.id} parece un código de idioma; elegí otro`);
  if (!esArchivo(join(contentDir, "INICIO.md"))) avisos.push(`${contentDir}: falta INICIO.md, la presentación del curso; el sitio muestra solo la descripción de capsulas.json`);
  const dias = curso.repaso ?? REPASO;
  if (dias.some((d, i) => i > 0 && d <= dias[i - 1])) errores.push(`${ruta}: los días de repaso van de menor a mayor (${dias.join(", ")})`);

  // Las fichas de las fuentes, en la raíz del repo, con el mismo formato que las de una materia.
  const idsRecursos = new Set();
  const rutaRecursos = join(contentDir, "recursos.json");
  if (esArchivo(rutaRecursos)) {
    const r = leer(rutaRecursos);
    if (chequear("recursos", rutaRecursos, r)) {
      for (const x of r.recursos) {
        if (idsRecursos.has(x.id)) errores.push(`${rutaRecursos}: recurso repetido ${x.id}`);
        idsRecursos.add(x.id);
        if (x.revisado === null) avisos.push(`${rutaRecursos}: el recurso ${x.id} todavía no lo revisó una persona`);
      }
    }
  } else errores.push(`${contentDir}: falta recursos.json, con las fichas de las fuentes que citan las cápsulas`);

  // El plan: unidades numeradas de a una, sin ids repetidos; en cada una, cápsulas numeradas de a una.
  const idsUnidad = new Set();
  for (const [i, u] of curso.unidades.entries()) {
    if (idsUnidad.has(u.id)) errores.push(`${ruta}: unidad repetida ${u.id}`);
    if (UNIDADES_RESERVADAS.includes(u.id)) errores.push(`${ruta}: la unidad no puede llamarse ${u.id}: es una página del curso (/capsulas/<curso>/${u.id}/)`);
    idsUnidad.add(u.id);
    if (u.numero !== i + 1) errores.push(`${ruta}: la unidad ${u.id} tiene el número ${u.numero} y es la ${i + 1}.ª; van numeradas en orden desde 1`);
    for (const [j, c] of u.capsulas.entries()) {
      if (c.numero !== j + 1) errores.push(`${ruta}: en la unidad ${u.id}, la cápsula «${c.titulo}» tiene el número ${c.numero} y es la ${j + 1}.ª`);
      if (c.carpeta && Number(c.carpeta.slice(0, 2)) !== c.numero) errores.push(`${ruta}: la carpeta ${c.carpeta} no empieza con el número de la cápsula ${c.numero}`);
    }
  }
  for (const a of avisosDeRitmo(curso)) avisos.push(`${ruta}: ${a}`);

  // Cada cápsula escrita: su capsula.json, su texto.md con el largo justo, sus fuentes y sus preguntas.
  const porUnidad = new Map(curso.unidades.map((u) => [u.id, []]));
  for (const { unidad, capsula, id, tipo, dir } of enOrden(curso, contentDir)) {
    if (!dir) continue;
    const rutaCapsula = join(dir, "capsula.json");
    if (!esArchivo(rutaCapsula)) {
      errores.push(`${ruta}: la cápsula ${id} apunta a ${join("unidades", carpetaUnidad(unidad), capsula.carpeta)}, que no tiene capsula.json`);
      continue;
    }
    const c = leer(rutaCapsula);
    if (!chequear("capsula", rutaCapsula, c)) continue;
    if (c.id !== id) errores.push(`${rutaCapsula}: el id debería ser ${id} y es ${c.id}`);
    if (c.titulo !== capsula.titulo) avisos.push(`${rutaCapsula}: el título («${c.titulo}») no es el del plan en capsulas.json («${capsula.titulo}»)`);
    if (tipo === "capsula" && c.minutos > 3) avisos.push(`${rutaCapsula}: dice ${c.minutos} minutos, y una cápsula se lee en 2 o 3`);
    const rutaTexto = join(dir, "texto.md");
    if (!esArchivo(rutaTexto)) errores.push(`${dir}: falta texto.md, la idea de la cápsula`);
    else {
      const texto = readFileSync(rutaTexto, "utf8");
      const n = contarPalabras(texto);
      const tope = topePalabras(tipo);
      if (!n) errores.push(`${rutaTexto}: está vacío`);
      else if (n > tope) errores.push(`${rutaTexto}: tiene ${n} palabras y ${tipo === "integracion" ? "una integración" : "una cápsula"} tiene como mucho ${tope}; partila en dos o recortala`);
      const partes = partesDe(texto);
      for (const [i, parte] of partes.entries()) {
        const m = contarPalabras(`${parte.titulo ?? ""}\n${parte.cuerpo}`);
        if (m > PALABRAS_TARJETA) errores.push(`${rutaTexto}: la tarjeta ${i + 1} («${parte.titulo ?? "el comienzo"}») tiene ${m} palabras, y en una pantalla de celular entran unas ${PALABRAS_TARJETA}; cortala con otra sección «## »`);
      }
      if (tipo === "capsula" && partes.length > TARJETAS_CAPSULA) avisos.push(`${rutaTexto}: son ${partes.length} tarjetas de texto; con más de ${TARJETAS_CAPSULA}, la cápsula está pidiendo partirse en dos`);
      if (/^#\s/m.test(frontmatter(texto).cuerpo)) avisos.push(`${rutaTexto}: trae un título con «# »; el título de la cápsula sale de capsula.json, y adentro van «## »`);
      for (const idioma of idiomasDe(curso).slice(1)) {
        const trad = join(dir, rutaTraduccion("texto.md", idioma));
        if (!esArchivo(trad)) continue;
        const textoTrad = readFileSync(trad, "utf8");
        for (const [i, parte] of partesDe(textoTrad).entries()) {
          const m = contarPalabras(`${parte.titulo ?? ""}\n${parte.cuerpo}`);
          if (m > PALABRAS_TARJETA + 10) avisos.push(`${trad}: la tarjeta ${i + 1} tiene ${m} palabras, más de las que entran en una pantalla de celular`);
        }
        const m = contarPalabras(textoTrad);
        if (m > tope) avisos.push(`${trad}: tiene ${m} palabras, más que las ${tope} de ${tipo === "integracion" ? "una integración" : "una cápsula"}`);
      }
    }
    const fuentes = new Set();
    for (const f of c.fuentes) {
      if (!idsRecursos.has(f.ref)) errores.push(`${rutaCapsula}: cita la fuente ${f.ref}, que no está en recursos.json`);
      if (fuentes.has(f.ref)) errores.push(`${rutaCapsula}: cita dos veces la fuente ${f.ref}`);
      fuentes.add(f.ref);
    }
    const tope = tipo === "integracion" ? PREGUNTAS_INTEGRACION : PREGUNTAS_CAPSULA;
    if (c.preguntas.length > tope) errores.push(`${rutaCapsula}: tiene ${c.preguntas.length} preguntas y ${tipo === "integracion" ? "una integración" : "una cápsula"} lleva como mucho ${tope}`);
    const ids = new Set();
    for (const q of [...c.preguntas, ...(c.repaso ?? [])]) {
      if (ids.has(q.id)) errores.push(`${rutaCapsula}: pregunta repetida ${q.id} (las de repaso y las de la cápsula no pueden compartir id)`);
      ids.add(q.id);
      if (q.id.startsWith(PREFIJO_REPASO)) errores.push(`${rutaCapsula}: la pregunta ${q.id} empieza con «${PREFIJO_REPASO}», que es para guardar los repasos; cambiale el id`);
      if (q.id.length > largoIdPregunta(dias)) errores.push(`${rutaCapsula}: el id de la pregunta ${q.id} es muy largo (hasta ${largoIdPregunta(dias)} caracteres)`);
      if (q.tipo === "opcion" && q.correcta >= q.opciones.length) errores.push(`${rutaCapsula}: la pregunta ${q.id} marca como correcta una opción que no existe`);
      porUnidad.get(unidad.id).push({ ruta: rutaCapsula, q });
    }
    const medios = revisarMedios(dir);
    errores.push(...medios.errores);
    avisos.push(...medios.avisos);
    if (c.estado !== "publicada") avisos.push(`${rutaCapsula}: estado ${c.estado ?? "borrador"}, falta revisión`);
  }

  for (const u of curso.unidades) for (const a of avisosDeOpciones(u, porUnidad.get(u.id) ?? [])) avisos.push(a);

  // Una carpeta que el plan no nombra no se valida ni se publica.
  const dirUnidades = join(contentDir, "unidades");
  const porCarpeta = new Map(curso.unidades.map((u) => [carpetaUnidad(u), u]));
  for (const d of esCarpeta(dirUnidades) ? readdirSync(dirUnidades) : []) {
    if (!esCarpeta(join(dirUnidades, d))) continue;
    const u = porCarpeta.get(d);
    if (!u) {
      errores.push(`${ruta}: existe unidades/${d}, pero ninguna unidad se llama así (la carpeta de una unidad es <NN>-<id>)`);
      continue;
    }
    const nombradas = new Set(u.capsulas.map((c) => c.carpeta));
    for (const c of readdirSync(join(dirUnidades, d))) {
      if (esCarpeta(join(dirUnidades, d, c)) && !nombradas.has(c)) errores.push(`${ruta}: existe unidades/${d}/${c}, pero ninguna cápsula de ${u.id} la nombra en carpeta`);
    }
  }

  return { errores, avisos, traducciones: traducciones(idiomasDe(curso), errores, avisos) };
}
