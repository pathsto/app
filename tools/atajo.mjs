// Un atajo con lecciones: atajo.json, con etapas y lecciones en el orden en que se muestran, en la raíz de un repo o en
// atajos/<id>/. Reemplaza a capsulas.json y lecciones.json; los atajos que ya usan esos archivos siguen igual.
// Acá están las reglas que un esquema no puede controlar. La forma del plan está en schemas/atajo.schema.json.
import { lstatSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { largoIdPregunta, PREFIJO_REPASO, REPASO, UNIDADES_RESERVADAS } from "./capsulas.mjs";
import { avisosDeRepos } from "./carrera.mjs";
import { extraer, frontmatter, idiomasDe, tipoJson } from "./idiomas.mjs";
import { archivoDe, archivoLocal, PARTES_LECCION } from "./manifiesto-lecciones.mjs";
import { sinTraducir } from "./traducir.mjs";

export const PLAN_ATAJO = "atajo.json";
/** Lo que se puede ofrecer para bajar: solo texto, que el sitio nunca ejecuta. */
export const EXTENSIONES_DESCARGA = [".md", ".txt", ".csv", ".json", ".jsonl", ".py"];
/** Otros planes: no pueden estar al lado de atajo.json. */
const OTROS_PLANES = ["capsulas.json", "lecciones.json", "base.json", "camino.json", "carrera.json"];

/** El texto de un archivo local. Un binario, aunque se llame .txt, no es texto. La marca BOM se conserva: en un JSON es un error. */
function textoLocal(dir, ruta) {
  const bytes = readFileSync(archivoLocal(dir, ruta));
  try {
    if (bytes.includes(0)) throw new Error();
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error(`${ruta} no es un archivo de texto en UTF-8`);
  }
}

/** Las preguntas de una lección: como las de una clase, con ids que sirvan de clave del repaso. */
function erroresDePreguntas(preguntas) {
  const errores = [];
  const ids = new Set();
  for (const q of preguntas) {
    if (ids.has(q.id)) errores.push(`pregunta repetida ${q.id}`);
    ids.add(q.id);
    if (q.id.startsWith(PREFIJO_REPASO)) errores.push(`la pregunta ${q.id} empieza con «${PREFIJO_REPASO}», que es para guardar los repasos`);
    if (q.id.length > largoIdPregunta(REPASO)) errores.push(`el id de la pregunta ${q.id} es muy largo (hasta ${largoIdPregunta(REPASO)} caracteres)`);
    if (q.tipo === "opcion" && q.correcta >= q.opciones.length) errores.push(`la pregunta ${q.id} marca como correcta una opción que no existe`);
  }
  return errores;
}

/** El recorrido rápido: una parte del completo, que se puede terminar, con lo que le falta de lo que saltea. */
function erroresDelRapido(plan) {
  const lecciones = plan.etapas.flatMap((e) => e.lecciones.map((l) => ({ ...l, id: `${e.id}/${String(l.numero).padStart(2, "0")}` })));
  if (!lecciones.some((l) => l.rapida)) return plan.nota_rapida ? ["nota_rapida va solo si alguna lección tiene rapida"] : [];
  const errores = [];
  if (lecciones.every((l) => l.rapida || l.optativa)) errores.push("el recorrido rápido tiene que saltear alguna lección que no sea optativa");
  for (const grupo of new Set(lecciones.flatMap((l) => l.grupo_eleccion ?? [])))
    if (!lecciones.some((l) => l.grupo_eleccion === grupo && l.rapida)) errores.push(`del grupo de elección ${grupo} no hay ninguna lección con rapida: el recorrido rápido no se podría terminar`);
  for (const [i, { id, preparacion }] of lecciones.entries()) {
    if (!preparacion) continue;
    const j = lecciones.findIndex((l) => l.id === preparacion.de);
    if (j < 0) errores.push(`${id}: la preparación viene de ${preparacion.de}, que no existe`);
    else if (lecciones[j].rapida) errores.push(`${id}: la preparación viene de ${preparacion.de}, que ya está en el recorrido rápido`);
    else if (j > i) errores.push(`${id}: la preparación viene de ${preparacion.de}, que va después`);
  }
  return errores;
}

/** Corta si un archivo no se puede ofrecer para bajar. */
function revisarDescarga(dir, ruta) {
  const archivo = archivoLocal(dir, ruta);
  if (!EXTENSIONES_DESCARGA.includes(extname(ruta))) throw new Error(`${ruta} no se puede ofrecer para bajar: va uno de estos tipos, ${EXTENSIONES_DESCARGA.join(", ")}`);
  if (lstatSync(archivo).mode & 0o111) throw new Error(`${ruta} tiene permiso de ejecución; sacáselo (chmod -x)`);
  textoLocal(dir, ruta);
}

/**
 * Valida un atajo.json. compilar(tipo) devuelve el validador Ajv del esquema; reservadas, los ids que no puede usar.
 * traducciones(idiomas, errores, avisos) revisa las traducciones y devuelve su estado (lo da el validador general).
 * Las rutas son locales, desde la carpeta del plan: ni absolutas, ni con «..», ni por enlaces simbólicos.
 */
export function validarAtajo(dir, { compilar, traducciones = () => [], reservadas = [] }) {
  const errores = [];
  const avisos = [];
  const ruta = join(dir, PLAN_ATAJO);
  const intentar = (donde, fn) => {
    try {
      return fn();
    } catch (e) {
      errores.push(`${donde}: ${e.message}`);
    }
  };
  /** Lee un JSON y lo pasa por su esquema. undefined si algo está mal, que ya queda anotado. */
  const leerJson = (nombre, tipo) => {
    const donde = join(dir, nombre);
    const datos = intentar(donde, () => ({ valor: JSON.parse(textoLocal(dir, nombre)) }));
    if (!datos) return;
    if (compilar(tipo)(datos.valor)) return datos.valor;
    for (const e of compilar(tipo).errors) {
      const mensaje = /\/(grupo_eleccion|rapida)$/.test(e.instancePath) && e.keyword === "false schema" ? "no puede ir junto con optativa; dejá uno solo" : e.message;
      errores.push(`${donde}${e.instancePath}: ${mensaje}${e.keyword === "additionalProperties" ? ` (${e.params.additionalProperty})` : ""}`);
    }
  };
  /** Un Markdown que se muestra: local y con algo escrito. */
  const revisarMd = (donde, md) =>
    intentar(donde, () => {
      if (!textoLocal(dir, md).trim()) throw new Error(`${md} está vacío`);
    });
  const existe = (nombre) => !!lstatSync(join(dir, nombre), { throwIfNoEntry: false });

  for (const n of OTROS_PLANES) if (existe(n)) errores.push(`${dir}: ${PLAN_ATAJO} y ${n} no pueden estar juntos; dejá uno solo`);
  const plan = leerJson(PLAN_ATAJO, "atajo");
  if (!plan) return { errores, avisos, traducciones: [] };
  if (reservadas.includes(plan.id)) errores.push(`${ruta}: el id ${plan.id} es una dirección de la app; elegí otro`);
  if (/^[a-z]{2,3}$/.test(plan.id)) errores.push(`${ruta}: el id ${plan.id} parece un código de idioma; elegí otro`);
  avisos.push(...avisosDeRepos(ruta, plan));
  if (existe("INICIO.md")) revisarMd(dir, "INICIO.md");
  else avisos.push(`${dir}: falta INICIO.md, la presentación; el sitio muestra solo la descripción`);

  // Cada Markdown de las lecciones se usa una sola vez: así un enlace a ese archivo lleva a un solo lugar.
  const deLecciones = new Set();
  const etapas = new Set();
  for (const etapa of plan.etapas) {
    if (etapas.has(etapa.id)) errores.push(`${ruta}: etapa repetida ${etapa.id}`);
    if (UNIDADES_RESERVADAS.includes(etapa.id)) errores.push(`${ruta}: la etapa no puede llamarse ${etapa.id}: es una página del atajo`);
    etapas.add(etapa.id);
    const numeros = new Set();
    for (const leccion of etapa.lecciones) {
      const lugar = `${ruta}: ${etapa.id}/${leccion.numero}`;
      if (numeros.has(leccion.numero)) errores.push(`${lugar}: número repetido en la etapa`);
      numeros.add(leccion.numero);
      if (leccion.ficha?.elegilo_si && !leccion.grupo_eleccion) errores.push(`${lugar}: elegilo_si va solo en una lección con grupo_eleccion`);
      for (const parte of PARTES_LECCION) {
        const md = archivoDe(leccion, parte);
        if (!md) continue;
        if (deLecciones.has(md)) errores.push(`${lugar}: ${md} ya lo usa otra parte`);
        deLecciones.add(md);
        if (md.endsWith(".en.md")) errores.push(`${lugar}: en ${parte} va el original, no la traducción ${md}`);
        else revisarMd(lugar, md);
      }
      errores.push(...erroresDePreguntas(leccion.preguntas ?? []).map((e) => `${lugar}: ${e}`));
    }
  }

  const lecciones = plan.etapas.flatMap((e) => e.lecciones);
  if (lecciones.every((l) => l.optativa)) errores.push(`${ruta}: todas las lecciones son optativas; tiene que haber alguna que haga falta para terminar`);
  for (const grupo of new Set(lecciones.flatMap((l) => l.grupo_eleccion ?? [])))
    if (lecciones.filter((l) => l.grupo_eleccion === grupo).length < 2) errores.push(`${ruta}: el grupo de elección ${grupo} tiene una sola lección; van dos o más`);

  errores.push(...erroresDelRapido(plan).map((e) => `${ruta}: ${e}`));

  for (const descarga of plan.archivos ?? []) {
    const original = descarga.replace(/\.en\.md$/, ".md");
    intentar(ruta, () => {
      revisarDescarga(dir, descarga);
      if (!plan.archivos.includes(original) && !deLecciones.has(original)) avisos.push(`${ruta}: ${descarga} es una traducción; declará en archivos su original, ${original}`);
    });
    if (deLecciones.has(original)) errores.push(`${ruta}: ${descarga} ya se lee en una lección; sacalo de archivos`);
  }

  const recursos = existe("recursos.json") && leerJson("recursos.json", "recursos");
  const ids = new Set();
  for (const { id, revisado } of recursos ? recursos.recursos : []) {
    if (ids.has(id)) errores.push(`${dir}/recursos.json: recurso repetido ${id}`);
    ids.add(id);
    if (revisado === null) avisos.push(`${dir}/recursos.json: el recurso ${id} todavía no lo revisó una persona`);
  }

  // En un atajo cada archivo con texto está en los dos idiomas: que falte uno es un error. Que haya quedado viejo o le falte
  // algún texto es un aviso: el sitio muestra el original.
  const estado = traducciones(idiomasDe(plan), errores, avisos);
  for (const { tipo, archivo, traduccion, estado: como } of estado.flatMap((u) => u.archivos.map((a) => ({ ...a, tipo: u.tipo }))))
    if (!["falta", "sin-huella"].includes(como)) intentar(dir, () => {
      if (tipo === "archivos") revisarDescarga(dir, traduccion);
      const texto = textoLocal(dir, traduccion);
      if (!frontmatter(texto).cuerpo.trim()) throw new Error(`${traduccion} está vacío`);
      if (!archivo.endsWith(".json")) return;
      const faltan = sinTraducir(extraer(tipoJson(archivo), JSON.parse(textoLocal(dir, archivo))), JSON.parse(texto));
      if (faltan.length) avisos.push(`${dir}/${traduccion}: sin traducir ${faltan.join(", ")}`);
    });
  return { errores, avisos, traducciones: estado };
}
