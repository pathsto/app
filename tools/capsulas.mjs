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
export const REPASO = [1, 3, 7];
/** Las respuestas de repaso se guardan como preguntas repaso-<días>-<id>: una pregunta de la cápsula no puede empezar así. */
export const PREFIJO_REPASO = "repaso-";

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
    idsUnidad.add(u.id);
    if (u.numero !== i + 1) errores.push(`${ruta}: la unidad ${u.id} tiene el número ${u.numero} y es la ${i + 1}.ª; van numeradas en orden desde 1`);
    for (const [j, c] of u.capsulas.entries()) {
      if (c.numero !== j + 1) errores.push(`${ruta}: en la unidad ${u.id}, la cápsula «${c.titulo}» tiene el número ${c.numero} y es la ${j + 1}.ª`);
      if (c.carpeta && Number(c.carpeta.slice(0, 2)) !== c.numero) errores.push(`${ruta}: la carpeta ${c.carpeta} no empieza con el número de la cápsula ${c.numero}`);
    }
  }
  for (const a of avisosDeRitmo(curso)) avisos.push(`${ruta}: ${a}`);

  // Cada cápsula escrita: su capsula.json, su texto.md con el largo justo, sus fuentes y sus preguntas.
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
      if (/^#\s/m.test(frontmatter(texto).cuerpo)) avisos.push(`${rutaTexto}: trae un título con «# »; el título de la cápsula sale de capsula.json, y adentro van «## »`);
      for (const idioma of idiomasDe(curso).slice(1)) {
        const trad = join(dir, rutaTraduccion("texto.md", idioma));
        if (!esArchivo(trad)) continue;
        const m = contarPalabras(readFileSync(trad, "utf8"));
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
    for (const q of c.preguntas) {
      if (ids.has(q.id)) errores.push(`${rutaCapsula}: pregunta repetida ${q.id}`);
      ids.add(q.id);
      if (q.id.startsWith(PREFIJO_REPASO)) errores.push(`${rutaCapsula}: la pregunta ${q.id} empieza con «${PREFIJO_REPASO}», que es para guardar los repasos; cambiale el id`);
      if (q.id.length > 64 - `${PREFIJO_REPASO}${Math.max(...dias)}-`.length) errores.push(`${rutaCapsula}: el id de la pregunta ${q.id} es muy largo`);
      if (q.tipo === "opcion" && q.correcta >= q.opciones.length) errores.push(`${rutaCapsula}: la pregunta ${q.id} marca como correcta una opción que no existe`);
    }
    const medios = revisarMedios(dir);
    errores.push(...medios.errores);
    avisos.push(...medios.avisos);
    if (c.estado !== "publicada") avisos.push(`${rutaCapsula}: estado ${c.estado ?? "borrador"}, falta revisión`);
  }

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
