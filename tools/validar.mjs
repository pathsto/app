#!/usr/bin/env node
// Valida el contenido contra los JSON Schema y chequea lo que un schema no puede:
// que los archivos referenciados existan, que las correlativas apunten a materias reales
// y no tengan ciclos, que cada recurso citado tenga ficha, que los ids de paso no se repitan,
// que los ids de pregunta no se repitan en toda la clase, aunque estén en autoevaluaciones distintas, que los pasos estén todos y en orden, y que los laboratorios estén completos.
// Avisa, sin fallar, si un Markdown de una clase pega un <iframe>.
// De las imágenes, fórmulas y diagramas de los Markdown de cada clase y cada desafío (tools/medios.mjs, docs/medios.md)
// chequea que las imágenes estén en su carpeta, en un formato liviano, con texto alternativo y hasta el tope de tamaño,
// que las fórmulas sean LaTeX que KaTeX entienda y que los diagramas se puedan dibujar y tengan texto alternativo.
// De los desafíos chequea el plan en materia.json (número, clases del plan, una clase en un solo desafío) y, si tienen carpeta,
// sus archivos obligatorios (con la solución de referencia y al menos una trampa) y que las clases que cubren estén escritas.
// De la evaluación de una materia (evaluacion en materia.json: examinador, casos, lista y verdadero o falso) chequea que los
// archivos existan, que la lista tenga casillas, que los criterios esenciales existan, que cada caso declarado tenga su
// sección con preguntas y «Para comparar», y que el banco de verdadero o falso cumpla el esquema de autoevaluación y alcance
// para sortear. Avisa si la traducción de la lista no tiene las mismas casillas que el original.
// Las reglas están explicadas para quien escribe clases en COMO-ARMAR-UNA-CLASE.md, y para quien arma desafíos en DESAFIOS.md, en el repo de la carrera.
// Qué esquema le toca a cada archivo sale de su nombre: el campo $schema es opcional y no se usa.
// De las marcas que muestran un texto solo con los niveles prendidos o apagados (tools/marcas.mjs, docs/formato.md) chequea que estén
// bien puestas, donde se resuelven, y que sean las mismas en cada idioma.
// De las traducciones (lectura.en.md, clase.en.json, ver tools/idiomas.mjs y docs/idiomas.md) avisa cuáles faltan y cuáles
// quedaron viejas porque el original cambió, y da error solo si una traducción no se puede leer o no dice de qué versión sale.
//
// Una base de materias comunes (base.json en vez de carrera.json) se valida igual que una carrera: sus materias, clases,
// laboratorios, desafíos y traducciones, y las correlativas entre sus materias. De una carrera que usa materias comunes
// ("desde" en carrera.json) chequea que la base esté y tenga esa materia, que la carrera no tenga también su carpeta y
// que pida las correlativas que la materia tiene en la base.
//
// De los links a Wikipedia de los Markdown (palabras clave, ver tools/wikipedia.mjs) avisa si el artículo no existe o no está
// en el idioma del archivo, y trae a la caché del sitio (site/wikipedia.json) los resúmenes que falten.
//
// Un curso en cápsulas (capsulas.json, ver tools/capsulas.mjs y docs/capsulas.md) se valida con sus propias reglas: el
// plan, el largo de cada cápsula, sus fuentes y sus preguntas, y sus traducciones como las de una carrera.
//
// Un atajo con lecciones (atajo.json, ver tools/atajo.mjs) también tiene sus propias reglas.
//
// De las evaluaciones que se amplían (tools/ampliaciones.mjs, docs/evaluacion.md) exige que la app sepa qué se pedía antes, para que nadie
// pierda un tramo que ya había aprobado. Con --borrador, una evaluación parcial nueva sin su mapa es un aviso y no un error: es
// para escribir en la computadora. El armado y el control del contenido corren sin esa opción.
//
// Uso: node tools/validar.mjs [--con-niveles] [--borrador] [carpeta]   (con --con-niveles, valida los caminos como si tuvieran los niveles
// prendidos, sin tocar caminos.json: docs/formato.md; sin carpeta valida cada base, cada carrera y cada curso en cápsulas de
// carreras.json, o $BASES, $CARRERAS o $CONTENT_DIR y $CAPSULAS)
import Ajv2020 from "ajv/dist/2020.js";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { basename, join, resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { carreras, bases, cursos, leerBases, faltaCarrera, faltaBase, faltaCapsulas, RESERVADAS, conReposVigentes, avisosDeRepos } from "./carrera.mjs";
import { leerLecciones, revisarInicio } from "./lecciones.mjs";
import { validarCapsulas } from "./capsulas.mjs";
import { PLAN_ATAJO, validarAtajo } from "./atajo.mjs";
import { idiomasDe, estadoTraducciones, nombreIdioma, cobertura, rutaTraduccion } from "./idiomas.mjs";
import { CON_NIVELES, DECLARACIONES, erroresDeDeclaracion, erroresDeNivel, erroresDeObjetivosParaProfundizar, erroresDeParrafos, NIVELES, planSegun, requiereCon, erroresDeConNiveles, vuelta } from "./niveles.mjs";
import { COMO_NOMBRAR, conAsistente, erroresConAsistente, erroresDeIds, erroresDePreguntas, erroresDeTraduccion, PREGUNTAS, TEXTOS_ASISTENTE, VALIDACIONES } from "./desafios.mjs";
import { avisosDeVerticales } from "./verticales.mjs";
import { alcanceSinDecir, erroresDeBanco, erroresDeCobertura } from "./verdadero-falso.mjs";
import { exigeClases } from "./alcance-historico.mjs";
import { erroresDeCasos, erroresDeEsenciales, erroresDeRevisiones, estructuraDeLista } from "./casos.mjs";
import { revisarAmpliaciones } from "./ampliaciones.mjs";
import { revisarReversiones } from "./reversion.mjs";
import { revisarTerminados } from "./tramo-terminado.mjs";
import { revisarAgregados, revisarAmpliadas } from "./clase-ampliada.mjs";
import { revisarVersiones } from "./versiones.mjs";
import { DONDE_VAN, erroresDeMarcas, erroresDeMarcasTraducidas, nombraMarcas } from "./marcas.mjs";
import { revisarMedios } from "./medios.mjs";
import { erroresDeDecision, elegirDecision, reusosEnPrueba } from "./decision.mjs";
import { revisarWikipedia } from "./wikipedia.mjs";
import { generarIndice, revisarIndice } from "./indice.mjs";
import { esCamino, planDeCamino, planDeCurso, rutaPlan, normalizarPlan, avisosDeFormato, carpetaTramos, dirTramo, rutaTramo, archivoTramo } from "./formato.mjs";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const schemasDir = join(raiz, "schemas");

const PASOS_OBLIGATORIOS = ["pregunta_previa", "lectura", "practica", "error_plantado", "autoevaluacion", "entrega"];

const esArchivo = (ruta) => existsSync(ruta) && statSync(ruta).isFile();
const esCarpeta = (ruta) => existsSync(ruta) && statSync(ruta).isDirectory();

// Todo el desafío queda abierto en el repo de la carrera, también la solución de referencia y las trampas.
const ARCHIVOS_DESAFIO = ["desafio.json", "consigna.md", "rubrica.md", "entorno/Dockerfile", "entorno/generar.sh", "pruebas/verificar.sh", "solucion/resolver.sh"];

// Los que se validan con un asistente tienen otros (tools/desafios.mjs).
// Una trampa es un atajo conocido que tiene que fallar: trampas/<nombre>.sh.
const trampas = (dirDesafio) => {
  const dir = join(dirDesafio, "trampas");
  return esCarpeta(dir) ? readdirSync(dir).filter((f) => f.endsWith(".sh") && esArchivo(join(dir, f))) : [];
};

const GRUPOS_BIBLIOGRAFIA = ["base", "profundizar"];

// Ajv explica en inglés: para lo que elige quien arma la clase (la bibliografía y el nivel), va en castellano.
function mensajeDeEsquema(ruta, e, datos) {
  const obra = e.instancePath.match(/^\/bibliografia\/(\d+)\/grupo$/);
  if (obra && e.keyword === "enum") {
    const grupo = JSON.stringify(datos.bibliografia[Number(obra[1])].grupo);
    return `${ruta}${e.instancePath}: el grupo de una obra de la bibliografía tiene que ser ${GRUPOS_BIBLIOGRAFIA.map((g) => `"${g}"`).join(" o ")}, y es ${grupo}`;
  }
  const clase = e.instancePath.match(/^\/clases\/(\d+)\/nivel$/);
  if (clase && e.keyword === "enum") {
    return `${ruta}${e.instancePath}: el nivel de una clase tiene que ser ${NIVELES.map((n) => `"${n}"`).join(" o ")}, y es ${JSON.stringify(datos.clases[Number(clase[1])].nivel)}`;
  }
  if (e.instancePath === "/niveles" && e.keyword === "enum") return `${ruta}/niveles: tiene que ser ${DECLARACIONES.map((n) => `"${n}"`).join(" o ")}, y es ${JSON.stringify(datos.niveles)}`;
  const tramo = /^\/(tramos|materias)\/(\d+)\/con_niveles$/.exec(e.instancePath);
  if (tramo && e.keyword === "enum") return `${ruta}${e.instancePath}: tiene que ser ${CON_NIVELES.map((n) => `"${n}"`).join(" o ")}, y es ${JSON.stringify(datos[tramo[1]][Number(tramo[2])].con_niveles)}`;
  if (e.instancePath === "/validacion" && e.keyword === "enum") return `${ruta}: «validacion» es ${JSON.stringify(datos.validacion)}, y tiene que ser ${VALIDACIONES.map((v) => `"${v}"`).join(" o ")}`;
  if (/^\/archivos\/\d+$/.test(e.instancePath) && e.keyword === "pattern") return `${ruta}: archivos nombra ${JSON.stringify(datos.archivos[Number(e.instancePath.split("/")[2])])}, y ${COMO_NOMBRAR}`;
  if (e.keyword === "false schema") return `${ruta}: ${conAsistente(datos) ? "se valida con un asistente" : "se valida con sus pruebas"} y no lleva «${e.instancePath.slice(1)}»`;
  return `${ruta}${e.instancePath}: ${e.message}${e.keyword === "const" ? ` (${e.params.allowedValue})` : ""}`;
}

// Un video va como paso recurso, con su ficha y el modo privacidad, no pegado en el Markdown.
function avisosDeIframe(dirClase) {
  return readdirSync(dirClase, { recursive: true })
    .filter((f) => String(f).endsWith(".md"))
    .map((f) => join(dirClase, String(f)))
    .filter((ruta) => esArchivo(ruta) && /<iframe\b/i.test(readFileSync(ruta, "utf8")))
    .map((ruta) => `${ruta}: trae un <iframe>. Un video va como paso recurso, con su ficha en recursos.json, y no pegado en el Markdown`);
}

// Una clase tiene que traer todos los pasos obligatorios, y en un orden que haga pensar antes de leer.
function erroresDeOrden(pasos) {
  const tipos = pasos.map((p) => p.tipo);
  const errores = PASOS_OBLIGATORIOS.filter((t) => !tipos.includes(t)).map((t) => `falta un paso de tipo ${t}`);
  if (tipos.includes("pregunta_previa") && tipos[0] !== "pregunta_previa") errores.push("el primer paso tiene que ser la pregunta_previa");
  if (tipos.includes("entrega") && tipos.indexOf("entrega") !== tipos.length - 1) errores.push("la entrega tiene que ser el último paso, y una sola");
  if (tipos.includes("lectura") && tipos.includes("practica") && tipos.indexOf("lectura") > tipos.indexOf("practica")) errores.push("la lectura va antes de la practica");
  return errores;
}

function erroresDePractica(p, dirMateria) {
  const errores = [];
  if (p.solucion && p.entrega !== true) errores.push("tiene solucion pero no entrega: true, y la solución se muestra recién después de escribir");
  if (p.lab) {
    const dirLab = join(dirMateria, p.lab);
    if (!esCarpeta(dirLab)) errores.push(`apunta al laboratorio ${p.lab}, que no existe`);
    else for (const f of ["README.md", "probar.sh"]) if (!esArchivo(join(dirLab, f))) errores.push(`apunta al laboratorio ${p.lab}, que no tiene ${f}`);
    if (!p.verifica) errores.push("tiene lab pero le falta verifica");
  }
  if (p.verifica) {
    if (!p.lab || !p.verifica.startsWith(`${p.lab}/`)) errores.push(`el verificador ${p.verifica} tiene que estar dentro de la carpeta de su lab`);
    if (!esArchivo(join(dirMateria, p.verifica))) errores.push(`apunta al verificador ${p.verifica}, que no existe`);
  }
  return errores;
}

// Una materia común de una carrera: su base tiene que estar y tenerla, y la carrera tiene que pedir, directa o a través
// de otra materia, las correlativas que la materia tiene en la base. El paso y las demás correlativas las pone la carrera.
function erroresDeComun(m, carrera, ids, ruta, basesDisponibles, errores) {
  const b = basesDisponibles.find((x) => x.repo === m.desde);
  if (!b) {
    const hay = basesDisponibles.map((x) => x.repo).join(", ") || "ninguna";
    return errores.push(`${ruta}: ${m.id} es un tramo común de ${m.desde}, y esa base no está (bases leídas: ${hay}). Se configuran en caminos.json ("bases") o con BASES; si falta clonarla: git clone https://github.com/${m.desde}`);
  }
  const enBase = b.base.materias?.find((x) => x.id === m.id);
  if (!enBase) return errores.push(`${ruta}: ${m.id} es un tramo común de ${m.desde}, pero su base.json no lo tiene`);
  if (b.base.id === carrera.id) errores.push(`${ruta}: el id ${carrera.id} es el de la base ${m.desde}, y el avance de las dos se mezclaría; elegí otro`);
  if ((idiomasDe(b.base)[0]) !== idiomasDe(carrera)[0]) errores.push(`${ruta}: ${m.id} viene de ${m.desde}, cuyo original está en ${idiomasDe(b.base)[0]}, y el del camino en ${idiomasDe(carrera)[0]}`);
  erroresDePrevios(m, enBase, ids, ruta, errores);
}

const SIN_PRUEBA = "con los niveles prendidos no se puede armar la prueba";

// con: qué se compara, si no es lo de siempre (los previos con los niveles prendidos).
function erroresDePrevios(m, enBase, ids, ruta, errores, con = "") {
  const alcanzables = new Set();
  const pendientes = [...m.requiere];
  while (pendientes.length) {
    const r = pendientes.pop();
    if (alcanzables.has(r)) continue;
    alcanzables.add(r);
    pendientes.push(...(ids.get(r)?.requiere ?? []));
  }
  for (const r of enBase.requiere ?? []) {
    if (!ids.has(r)) errores.push(`${ruta}: ${con}${m.id} requiere ${r} en ${m.desde}, y ${r} no está en el camino`);
    else if (!alcanzables.has(r)) errores.push(`${ruta}: ${con}${m.id} requiere ${r} en ${m.desde}; en el camino también tiene que pedirlo, directo o a través de otro tramo`);
  }
}

/**
 * Las clases de los tramos comunes de un camino con los niveles prendidos, para erroresDeNivel, y los errores de sus
 * declaraciones y de su prueba. Lo que no se puede leer lo dice la validación de su base. chequear: el control del esquema de un archivo.
 */
function nivelesDeComunes(carrera, basesDisponibles, errores, chequear) {
  const leerSiSePuede = (ruta) => {
    try {
      return JSON.parse(readFileSync(ruta, "utf8"));
    } catch {
      return null;
    }
  };
  return carrera.materias.flatMap((m) => {
    const b = m.desde && basesDisponibles.find((x) => x.repo === m.desde);
    if (!b) return [];
    const dir = dirTramo(b.dir, m.id);
    const ruta = rutaTramo(dir);
    const tramo = leerSiSePuede(ruta);
    // Todavía no pasó por el esquema: lo que no tenga la forma esperada no se usa.
    const clases = (Array.isArray(tramo?.clases) ? tramo.clases : []).filter((c) => c && typeof c === "object");
    if (tramo) errores.push(...erroresDeDeclaracion({ id: m.id, niveles: tramo.niveles, clases }, ruta, true));
    // Su base no sabe qué camino la usa con los niveles prendidos: la prueba de un tramo común se mira desde acá.
    const vf = tramo?.evaluacion?.verdadero_falso;
    if (vf && chequear("materia", ruta, tramo)) {
      const rutaBanco = join(dir, tramo.evaluacion.carpeta, vf.archivo), banco = leerSiSePuede(rutaBanco);
      // Los errores del banco se repiten al validar su base; acá van igual, porque el camino se puede validar solo.
      if (banco && chequear("autoevaluacion", rutaBanco, banco)) {
        const deBanco = erroresDeBanco(banco, vf);
        errores.push(...(deBanco.length ? deBanco : erroresDeCobertura(banco.preguntas, vf, tramo).map((e) => `${SIN_PRUEBA}: ${e}`)).map((e) => `${rutaBanco}: ${e}`));
      }
    }
    return clases
      .map((c) => {
        const clase = typeof c.carpeta === "string" ? leerSiSePuede(join(dir, "clases", c.carpeta, "clase.json")) : null;
        const requiere = clase && typeof clase === "object" ? requiereCon(clase, true) : null;
        return [`${m.id}/${String(c.numero).padStart(2, "0")}`, { nivel: c.nivel, requiere: Array.isArray(requiere) ? requiere : [], ruta, base: m.desde }];
      });
  });
}

/** Los ids de las clases del plan de un tramo común: ninguna si está solo en el plan de la base. null si no se sabe, y de eso avisan otros controles. */
function clasesDeComun(m, basesDisponibles) {
  const base = basesDisponibles.find((x) => x.repo === m.desde);
  if (!base?.base.materias?.some((x) => x.id === m.id)) return null;
  const ruta = rutaTramo(dirTramo(base.dir, m.id));
  if (!existsSync(ruta)) return new Set();
  try {
    return new Set(JSON.parse(readFileSync(ruta, "utf8")).clases.map((c) => `${m.id}/${String(c.numero).padStart(2, "0")}`));
  } catch {
    return null;
  }
}

/**
 * Valida una carrera o una base. basesDisponibles son las bases contra las que se chequean las materias comunes de una
 * carrera: [{ dir, repo, base }], como las da leerBases().
 * niveles: si el camino tiene los niveles prendidos (docs/formato.md). Las reglas de adentro de un repo se miran siempre. Las que
 * cruzan un camino con su base, y que ningún tramo quede sin declarar, solo con los niveles prendidos.
 */
export function validarContenido(contentDir, repo, basesDisponibles = leerBases(), conLecciones = true, opciones = {}) {
  const resultado = validarPlan(contentDir, repo, basesDisponibles, conLecciones, opciones);
  // Se valida un solo plan: con dos en la raíz, el otro quedaría sin mirar. Los que no van con un atajo.json los mira validarAtajo, menos
  // una colección de atajos, y un carrera.json al lado de un camino.json es un aviso (avisosDeFormato).
  const hay = (n) => existsSync(join(contentDir, n));
  const uno = hay(PLAN_ATAJO) ? [PLAN_ATAJO] : [planDeCamino(contentDir), "base.json", "capsulas.json"].filter((n) => n && hay(n));
  const planes = [...uno, ...(hay("atajos.json") ? ["atajos.json"] : conAtajos(contentDir) ? ["atajos/"] : [])];
  if (planes.length > 1) resultado.errores.push(`${contentDir}: ${planes.slice(0, -1).join(", ")} y ${planes.at(-1)} no pueden estar juntos; dejá uno solo`);
  // Lo que es de otra clase de repo no lo lee nadie. No rompe nada, pero parece material publicado.
  else if (uno[0] && uno[0] !== PLAN_ATAJO && uno[0] !== "capsulas.json" && hay("lecciones.json")) resultado.avisos.push(`${contentDir}: tiene lecciones.json, que es de los cursos en cápsulas; con ${uno[0]} se ignora`);
  else if (uno[0] === PLAN_ATAJO || uno[0] === "capsulas.json") for (const n of ["tramos", "materias"].filter((x) => esCarpeta(join(contentDir, x)))) resultado.avisos.push(`${contentDir}: tiene ${n}/, que es de los caminos y las bases; con ${uno[0]} se ignora`);
  return resultado;
}

/** Si hay una colección de atajos sin su índice: una carpeta atajos/ con algún atajo adentro. */
function conAtajos(dir) {
  const raiz = join(dir, "atajos");
  return !!statSync(raiz, { throwIfNoEntry: false })?.isDirectory() && readdirSync(raiz).some((n) => planDeCurso(join(raiz, n)));
}

function validarPlan(contentDir, repo, basesDisponibles, conLecciones, { niveles: prendidos = false, dePrueba = false }) {
  const esAtajo = existsSync(join(contentDir, PLAN_ATAJO));
  if (esAtajo || (existsSync(join(contentDir, "capsulas.json")) && !esCamino(contentDir))) {
    const ajv = new Ajv2020({ allErrors: true, strict: false, discriminator: true });
    for (const n of ["autoevaluacion", "recursos", "capsulas", "capsula", "comparacion", "atajo"]) ajv.addSchema(JSON.parse(readFileSync(join(schemasDir, `${n}.schema.json`), "utf8")), n);
    const opciones = {
      compilar: (n) => ajv.getSchema(n),
      reservadas: RESERVADAS,
      traducciones: (idiomas, errores, avisos) => validarTraducciones(contentDir, idiomas, errores, avisos, conLecciones, esAtajo),
    };
    const resultado = esAtajo ? validarAtajo(contentDir, opciones) : validarCapsulas(contentDir, opciones);
    if (conLecciones && !resultado.errores.length) {
      try {
        const plan = { ...JSON.parse(readFileSync(join(contentDir, planDeCurso(contentDir)), "utf8")), dir: contentDir };
        leerLecciones(plan);
        if (esAtajo) revisarInicio(plan);
      } catch (e) {
        resultado.errores.push(`${contentDir}/${esAtajo ? PLAN_ATAJO : "lecciones.json"}: ${e.message}`);
      }
    }
    return resultado;
  }
  const esBase = !esCamino(contentDir) && existsSync(join(contentDir, "base.json"));
  const falta = esBase ? null : faltaCarrera(contentDir, repo);
  if (falta) return { errores: [falta], avisos: [], traducciones: [] };
  const errores = [];
  const avisos = [];
  const ajv = new Ajv2020({ allErrors: true, strict: false, discriminator: true });
  const schemas = {};
  // camino.schema.json y tramo.schema.json valen también para carrera.json y materia.json, los nombres de antes.
  for (const n of ["clase", "tramo", "camino", "base", "recursos", "autoevaluacion", "desafio", "indice"]) {
    schemas[n] = ajv.compile(JSON.parse(readFileSync(join(schemasDir, `${n}.schema.json`), "utf8")));
  }
  // Las de un desafío con asistente son las de siempre, de una a cinco.
  const deDesafio = JSON.parse(readFileSync(join(schemasDir, "autoevaluacion.schema.json"), "utf8"));
  Object.assign(deDesafio.properties.preguntas, { minItems: 1, maxItems: 5 });
  schemas.preguntasDeDesafio = ajv.compile({ ...deDesafio, $id: "https://pathsto.org/schemas/preguntas-de-desafio.schema.json" });
  schemas.materia = schemas.tramo;
  schemas.carrera = schemas.camino;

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
    if (!schemas[tipo](datos)) {
      // «if» repite que falló uno de sus lados, que ya está dicho.
      // Con una «validacion» que no existe no se sabe qué más pide: va solo ese error.
      const deTipo = schemas[tipo].errors.filter((e) => e.instancePath === "/validacion");
      for (const e of deTipo.length ? deTipo : schemas[tipo].errors) if (e.keyword !== "if") errores.push(mensajeDeEsquema(ruta, e, datos));
      return false;
    }
    return true;
  };

  // id de clase → "escrita" o "planificada", de todas las materias. Los desafíos se chequean contra esto al final.
  const clasesDeCarrera = new Map();
  const desafiosPorChequear = [];
  // Las carpetas de los que se validan con un asistente y están publicados: sus traducciones no pueden faltar ni quedar viejas.
  const asistentePublicado = new Set();
  // id de clase → su nivel y lo que requiere, también de los tramos comunes, para seguir la cadena de requisitos al final.
  const niveles = new Map();
  // Lo que pide cada clase, como está escrito: { ruta, id, campo, requiere }.
  const pedidas = [];
  // Los archivos donde se resuelven las marcas de niveles (tools/marcas.mjs), con sus traducciones. En cualquier otro, una marca se vería.
  const conMarcas = new Set();
  const revisarMarcas = (dir, archivo, como) => {
    const ruta = join(dir, archivo), texto = esArchivo(ruta) ? readFileSync(ruta, "utf8") : null;
    for (const f of [archivo, ...idiomasDe(carrera).slice(1).map((i) => rutaTraduccion(archivo, i))]) {
      const suya = join(dir, f);
      conMarcas.add(suya);
      if (!esArchivo(suya)) continue;
      const suyo = f === archivo ? texto : readFileSync(suya, "utf8");
      const errs = erroresDeMarcas(suyo, como);
      if (f !== archivo && texto !== null) errs.push(...erroresDeMarcasTraducidas(texto, suyo, archivo));
      errores.push(...errs.map((e) => `${suya}: ${e}`));
    }
  };
  // Los tramos propios que no se pueden leer: ya tienen su error, y no se sabe qué clases tienen.
  const ilegibles = new Set();

  const validarMateria = (id) => {
    const base = dirTramo(contentDir, id);
    const rutaMateria = rutaTramo(base);
    if (!existsSync(rutaMateria)) return errores.push(`${rutaMateria}: no existe (con el nombre de antes, ${archivoTramo(base) === "tramo.json" ? "materia.json" : "tramo.json"})`);
    const materia = leer(rutaMateria);
    if (!chequear("materia", rutaMateria, materia)) return void ilegibles.add(id);
    if (materia.id !== id) errores.push(`${rutaMateria}: el id es ${materia.id} y su carpeta se llama ${id}`);
    errores.push(...erroresDeDeclaracion(materia, rutaMateria, prendidos));
    errores.push(...erroresDeParrafos(materia, rutaMateria, idiomasDe(carrera).slice(1).flatMap((i) => {
      const ruta = rutaTraduccion(rutaMateria, i);
      if (!existsSync(ruta)) return [{ ruta, datos: null }];
      try { return [{ ruta, datos: JSON.parse(readFileSync(ruta, "utf8")) ?? {} }]; } catch { return []; } // que no se pueda leer lo dicen las traducciones
    })));

    let recursos = { recursos: [] };
    const rutaRecursos = join(base, "recursos.json");
    if (existsSync(rutaRecursos)) {
      const r = leer(rutaRecursos);
      if (chequear("recursos", rutaRecursos, r)) recursos = r;
    }
    const idsRecursos = new Set();
    for (const r of recursos.recursos) {
      if (idsRecursos.has(r.id)) errores.push(`${rutaRecursos}: recurso repetido ${r.id}`);
      idsRecursos.add(r.id);
      if (r.embebible && (r.tipo !== "video" || !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(r.url))) errores.push(`${rutaRecursos}: el recurso ${r.id} es embebible pero no es un video de YouTube`);
      if (r.subtitulos && r.tipo !== "video") avisos.push(`${rutaRecursos}: el recurso ${r.id} dice qué subtítulos tiene, pero no es un video`);
      if (r.revisado === null) avisos.push(`${rutaRecursos}: el recurso ${r.id} todavía no lo revisó una persona`);
    }

    const numeros = new Set();
    // Las decisiones antes de leer de la materia, para que la Prueba de la materia no las repita.
    const decisiones = [];
    for (const c of materia.clases) {
      if (numeros.has(c.numero)) errores.push(`${rutaMateria}: clase ${c.numero} repetida`);
      numeros.add(c.numero);
      clasesDeCarrera.set(`${materia.id}/${String(c.numero).padStart(2, "0")}`, c.carpeta ? "escrita" : "planificada");
      const conNivel = { nivel: c.nivel, requiere: [], ruta: rutaMateria, alternativo: false };
      niveles.set(`${materia.id}/${String(c.numero).padStart(2, "0")}`, conNivel);
      if (!c.carpeta) continue;
      if (Number(c.carpeta.slice(0, 2)) !== c.numero) errores.push(`${rutaMateria}: la carpeta ${c.carpeta} no empieza con el número de la clase ${c.numero}`);
      const dirClase = join(base, "clases", c.carpeta);
      const rutaClase = join(dirClase, "clase.json");
      if (!existsSync(rutaClase)) {
        errores.push(`${rutaMateria}: la clase ${c.numero} apunta a ${c.carpeta}, que no tiene clase.json`);
        continue;
      }
      const clase = leer(rutaClase);
      if (!chequear("clase", rutaClase, clase)) continue;
      Object.assign(conNivel, { requiere: requiereCon(clase, true) ?? [], alternativo: clase.requiere_con_niveles !== undefined });
      const idEsperado = `${materia.id}/${String(c.numero).padStart(2, "0")}`;
      for (const campo of ["requiere", "requiere_con_niveles"]) if (clase[campo]) pedidas.push({ ruta: rutaClase, id: idEsperado, campo, requiere: clase[campo] });
      if (clase.id !== idEsperado) errores.push(`${rutaClase}: el id debería ser ${idEsperado} y es ${clase.id}`);

      for (const e of erroresDeOrden(clase.pasos)) errores.push(`${rutaClase}: ${e}`);
      const agregados = revisarAgregados(carrera.id, clase);
      for (const e of agregados.errores) errores.push(`${rutaClase}: ${e}`);
      for (const a of agregados.avisos) avisos.push(`${rutaClase}: ${a}`);

      const obras = new Set();
      for (const o of clase.bibliografia ?? []) {
        if (!idsRecursos.has(o.ref)) errores.push(`${rutaClase}: la bibliografía cita el recurso ${o.ref}, que no está en recursos.json`);
        if (obras.has(o.ref)) errores.push(`${rutaClase}: la bibliografía cita dos veces el recurso ${o.ref}`);
        obras.add(o.ref);
      }
      for (const a of avisosDeIframe(dirClase)) avisos.push(a);
      const medios = revisarMedios(dirClase);
      errores.push(...medios.errores);
      avisos.push(...medios.avisos);

      const idsPaso = new Set();
      // El progreso guarda cada respuesta por clase e id de pregunta: entre todas las autoevaluaciones
      // de la clase (repaso, chequeos, final) un id repetido haría que una respuesta pise a otra.
      const preguntasDeClase = new Map();
      const archivosAutoevaluacion = new Map();
      for (const p of clase.pasos) {
        if (idsPaso.has(p.id)) errores.push(`${rutaClase}: paso repetido ${p.id}`);
        idsPaso.add(p.id);
        for (const campo of ["archivo", "solucion", "plantilla"]) {
          if (p[campo] && !existsSync(join(dirClase, p[campo]))) errores.push(`${rutaClase}: el paso ${p.id} apunta a ${p[campo]}, que no existe`);
        }
        if (p.tipo === "practica") for (const e of erroresDePractica(p, base)) errores.push(`${rutaClase}: paso ${p.id}: ${e}`);
        if (p.tipo === "recurso" && !idsRecursos.has(p.ref)) errores.push(`${rutaClase}: el paso ${p.id} cita el recurso ${p.ref}, que no está en recursos.json`);
        if (p.tipo === "autoevaluacion" && archivosAutoevaluacion.has(p.archivo)) {
          errores.push(`${rutaClase}: los pasos ${archivosAutoevaluacion.get(p.archivo)} y ${p.id} usan la misma autoevaluación ${p.archivo}, y el progreso guardaría las respuestas de los dos en las mismas preguntas`);
        } else if (p.tipo === "autoevaluacion" && existsSync(join(dirClase, p.archivo))) {
          archivosAutoevaluacion.set(p.archivo, p.id);
          const ruta = join(dirClase, p.archivo);
          const ae = leer(ruta);
          if (chequear("autoevaluacion", ruta, ae)) {
            const ids = new Set();
            for (const q of ae.preguntas) {
              if (ids.has(q.id)) errores.push(`${ruta}: pregunta repetida ${q.id}`);
              else if (preguntasDeClase.has(q.id)) {
                errores.push(`${ruta}: la pregunta ${q.id} ya está en ${preguntasDeClase.get(q.id)}, otra autoevaluación de la misma clase. El progreso guarda las respuestas por clase e id de pregunta, así que una pisaría a la otra: usá un prefijo por paso (rep-1, c1-1, final-1)`);
              }
              ids.add(q.id);
              if (!preguntasDeClase.has(q.id)) preguntasDeClase.set(q.id, p.archivo);
              if (q.tipo === "opcion" && q.correcta >= q.opciones.length) errores.push(`${ruta}: la pregunta ${q.id} marca como correcta una opción que no existe`);
            }
          }
        }
      }
      // La decisión antes de leer, si la clase la declara: una pregunta de opción de un chequeo que viene después de leer.
      const preguntasDe = (archivo) => (archivo && existsSync(join(dirClase, archivo)) ? leer(join(dirClase, archivo)).preguntas ?? null : null);
      for (const e of erroresDeDecision(clase, preguntasDe)) errores.push(`${rutaClase}: ${e}`);
      const decision = elegirDecision(clase, preguntasDe);
      if (decision) decisiones.push({ rutaClase, numero: c.numero, pregunta: decision.pregunta });
      if (clase.estado !== "publicada") avisos.push(`${rutaClase}: estado ${clase.estado ?? "borrador"}, falta revisión`);
    }

    // Una carpeta que materia.json no nombra no se valida ni se publica: mejor avisar fuerte.
    const dirClases = join(base, "clases");
    const nombradas = new Set(materia.clases.map((c) => c.carpeta));
    for (const d of esCarpeta(dirClases) ? readdirSync(dirClases) : []) {
      if (esCarpeta(join(dirClases, d)) && !nombradas.has(d)) errores.push(`${rutaMateria}: existe clases/${d} pero ninguna clase la nombra en carpeta`);
    }

    validarDesafios(materia, base, rutaMateria);
    if (materia.evaluacion) validarEvaluacion(materia.evaluacion, base, rutaMateria, materia, decisiones);
  };

  // La evaluación para validarse uno mismo: un examinador opcional para pegar en el chat de un asistente, casos con su
  // variante, una lista de casillas y un banco de verdadero o falso, en una carpeta de la materia. Con verdadero o falso o
  // casos, Mi avance da la materia por aprobada para quien estudia (docs/evaluacion.md).
  const validarEvaluacion = (ev, base, rutaMateria, materia, decisiones = []) => {
    const dir = join(base, ev.carpeta);
    if (!esCarpeta(dir)) return errores.push(`${rutaMateria}: la evaluación apunta a la carpeta ${ev.carpeta}, que no existe`);
    for (const [archivo, como] of [[ev.examinador, {}], [ev.lista, { que: "lista" }], [ev.casos?.archivo, { que: "casos", ids: ev.casos?.pares.flatMap((p) => [p.caso, p.variante]) }], ["validar-proyecto.md", { que: "proyecto" }]]) if (archivo) revisarMarcas(dir, archivo, como);
    const textos = {};
    for (const [campo, archivo] of [["examinador", ev.examinador], ["lista", ev.lista], ["casos", ev.casos?.archivo]]) {
      if (!archivo) continue;
      const ruta = join(dir, archivo);
      if (!esArchivo(ruta)) {
        errores.push(`${rutaMateria}: la evaluación apunta ${campo === "casos" ? "a los casos" : `al ${campo}`} ${ev.carpeta}/${archivo}, que no existe`);
        continue;
      }
      const texto = readFileSync(ruta, "utf8");
      textos[campo] = texto;
      if (!texto.trim()) errores.push(`${ruta}: está vacío`);
      if (campo === "lista" && !/^\s*[-*+] \[ \] /m.test(texto)) errores.push(`${ruta}: no tiene casillas; cada una va en un renglón que empieza con «- [ ] »`);
    }
    const lista = ev.lista ? (textos.lista ?? null) : null;
    // Los ids de las casillas y las versiones van al final, cuando ya se leyó el banco: la versión dice también qué prueba era.
    const revisarLista = (banco) => {
      if (lista === null) {
        for (const campo of ["lista_posiciones", "lista_profundizar"]) if (ev[campo] && !ev.lista) errores.push(`${rutaMateria}: tiene ${campo}, y la evaluación no tiene lista`);
        return;
      }
      const traducciones = readdirSync(dir).filter((f) => f.startsWith(ev.lista.replace(/\.md$/, ".")) && f !== ev.lista && f.endsWith(".md")).map((f) => ({ ruta: join(dir, f), texto: readFileSync(join(dir, f), "utf8") }));
      const r = revisarVersiones(ev, lista, banco, { ruta: rutaMateria, rutaLista: join(dir, ev.lista), traducciones, plan: materia.clases.map((c) => c.numero) });
      errores.push(...r.errores);
      avisos.push(...r.avisos);
    };
    if (ev.lista && lista !== null) {
      // La página guarda cada casilla por su número: una traducción con otras casillas mezclaría los intentos.
      const total = estructuraDeLista(lista).total;
      for (const archivo of readdirSync(dir).filter((f) => f.startsWith(ev.lista.replace(/\.md$/, ".")) && f !== ev.lista && f.endsWith(".md"))) {
        const n = estructuraDeLista(readFileSync(join(dir, archivo), "utf8")).total;
        if (n !== total) avisos.push(`${join(dir, archivo)}: tiene ${n} casilla(s) y el original ${total}; la página numera las casillas igual en todos los idiomas`);
      }
    }
    if (ev.esenciales && (lista !== null || !ev.lista)) for (const e of erroresDeEsenciales(ev.esenciales, lista)) errores.push(`${rutaMateria}: ${e}`);
    if (ev.lista_revisiones && (lista !== null || !ev.lista)) for (const e of erroresDeRevisiones(ev.lista_revisiones, lista)) errores.push(`${rutaMateria}: ${e}`);
    if (ev.casos && textos.casos !== undefined && (lista !== null || !ev.lista)) {
      for (const e of erroresDeCasos(ev, textos.casos, lista)) errores.push(`${join(dir, ev.casos.archivo)}: ${e}`);
    }
    // El tramo que cubre la evaluación: clases del plan de la materia. Si las nombra todas, es la materia entera.
    const numerosDelPlan = new Set(materia.clases.map((c) => c.numero));
    if (ev.clases) {
      for (const n of ev.clases) if (!numerosDelPlan.has(n)) errores.push(`${rutaMateria}: la evaluación cubre la clase ${n}, que no está en el plan de la materia`);
      // Con clases por publicar, nombrarlas todas no sobra: dice que la evaluación es para el tramo entero (ver alcanceSinDecir).
      if (!exigeClases(carrera.id, materia.id) && [...numerosDelPlan].every((n) => ev.clases.includes(n)) && materia.clases.every((c) => c.carpeta)) avisos.push(`${rutaMateria}: la evaluación nombra en clases todas las del plan; sin clases cubre la materia entera`);
    } else if (exigeClases(carrera.id, materia.id)) {
      errores.push(`${rutaMateria}: la evaluación de este tramo tiene que decir en "clases" cuáles cubre, aunque sean todas las del plan: sin eso, sus intentos no se distinguen de los de la que decía cubrir todo y cubría menos (evaluaciones-historicas.json)`);
    }
    const vf = ev.verdadero_falso;
    if (!vf) return revisarLista(null);
    // En un tramo que las tiene que decir siempre ya salió el error de arriba.
    const sinDecir = exigeClases(carrera.id, materia.id) ? [] : alcanceSinDecir(materia);
    if (sinDecir.length) errores.push(`${rutaMateria}: la evaluación no dice qué clases cubre, y ningún criterio del verdadero o falso nombra ${sinDecir.length === 1 ? `la clase ${sinDecir[0]}, que no está publicada` : `las clases ${sinDecir.join(", ")}, que no están publicadas`}. Agregá en evaluacion "clases" con las que cubre; si es para el tramo entero, con todas las del plan`);
    // Las clases que repasar de cada criterio tienen que ser del plan de la materia.
    for (const c of vf.criterios ?? []) {
      for (const n of c.clases ?? []) if (!numerosDelPlan.has(n)) errores.push(`${rutaMateria}: el criterio ${c.prefijo} del verdadero o falso manda a repasar la clase ${n}, que no está en el plan de la materia`);
    }
    const ruta = join(dir, vf.archivo);
    if (!esArchivo(ruta)) return errores.push(`${rutaMateria}: la evaluación apunta al verdadero o falso ${ev.carpeta}/${vf.archivo}, que no existe`);
    const banco = leer(ruta);
    if (!chequear("autoevaluacion", ruta, banco)) return;
    const ids = new Set();
    for (const q of banco.preguntas) {
      if (ids.has(q.id)) errores.push(`${ruta}: afirmación repetida ${q.id}`);
      ids.add(q.id);
    }
    const deBanco = erroresDeBanco(banco, vf);
    for (const e of deBanco) errores.push(`${ruta}: ${e}`);
    if (!deBanco.length) revisarLista(banco);
    // Apagados, si ya hay preguntas que dicen su clase, se avisa lo que falta: así se ve al escribirlo.
    if (!deBanco.length && (prendidos || banco.preguntas.some((q) => q.clase !== undefined))) {
      (prendidos ? errores : avisos).push(...erroresDeCobertura(banco.preguntas, vf, materia).map((e) => `${ruta}: ${SIN_PRUEBA}: ${e}`));
    }
    // La Prueba de la materia mide lo aprendido: no puede traer la pregunta que la clase muestra antes de leer.
    for (const d of decisiones) {
      for (const q of reusosEnPrueba(d.pregunta, banco.preguntas)) {
        errores.push(`${ruta}: la afirmación ${q.id} repite la pregunta ${d.pregunta.id}, que la clase ${d.numero} muestra antes de leer (${d.rutaClase}). La prueba tiene que medir con preguntas nuevas: cambiá la afirmación o elegí otra decisión`);
      }
    }
  };

  // materia.json planifica los desafíos como planifica las clases: número, título y qué clases del plan cubre.
  // Sin carpeta, el desafío está planificado; con carpeta, la carpeta tiene que existir y estar completa.
  const validarDesafios = (materia, base, rutaMateria) => {
    const dirDesafios = join(base, "desafios");
    const lista = materia.desafios ?? [];
    const clasesDelPlan = new Map(materia.clases.map((c) => [c.numero, c]));
    const numerosDesafio = new Set();
    const unidadDeClase = new Map();
    for (const u of lista) {
      if (numerosDesafio.has(u.numero)) errores.push(`${rutaMateria}: desafío ${u.numero} repetido`);
      numerosDesafio.add(u.numero);
      for (const n of u.clases) {
        if (!clasesDelPlan.has(n)) errores.push(`${rutaMateria}: el desafío ${u.numero} cubre la clase ${n}, que no está en el plan de la materia`);
        if (unidadDeClase.has(n)) errores.push(`${rutaMateria}: la clase ${n} está en los desafíos ${unidadDeClase.get(n)} y ${u.numero}, y cada clase va en un solo desafío`);
        else unidadDeClase.set(n, u.numero);
      }
      if (u.clases.length < 3 || u.clases.length > 5) avisos.push(`${rutaMateria}: el desafío ${u.numero} cubre ${u.clases.length} clase(s), y un desafío cubre de tres a cinco`);
      if (!u.carpeta) continue;

      if (Number(u.carpeta.slice(0, 2)) !== u.numero) errores.push(`${rutaMateria}: la carpeta ${u.carpeta} no empieza con el número del desafío ${u.numero}`);
      const dir = join(dirDesafios, u.carpeta);
      if (!esCarpeta(dir)) {
        errores.push(`${rutaMateria}: el desafío ${u.numero} apunta a ${u.carpeta}, que no existe en desafios/`);
        continue;
      }
      const ruta = join(dir, "desafio.json");
      const d = esArchivo(ruta) ? leer(ruta) : null;
      const asistente = conAsistente(d);
      const dePruebas = (d?.validacion ?? "pruebas") === "pruebas"; // con otro valor, el error es ese
      if (dePruebas) for (const f of ARCHIVOS_DESAFIO) if (!esArchivo(join(dir, f))) errores.push(`${dir}: falta ${f}`);
      const medios = revisarMedios(dir);
      errores.push(...medios.errores);
      avisos.push(...medios.avisos);
      if (dePruebas && !trampas(dir).length) errores.push(`${dir}: falta al menos una trampa en trampas/, un script .sh con un atajo que tiene que fallar`);
      for (const f of d && !asistente ? ["consigna.md"] : TEXTOS_ASISTENTE) revisarMarcas(dir, f);
      if (!d || !chequear("desafio", ruta, d)) continue;
      errores.push(...erroresDeObjetivosParaProfundizar(d).map((e) => `${ruta}: ${e}`));
      const idEsperado = `${materia.id}/desafio-${String(u.numero).padStart(2, "0")}`;
      if (d.id !== idEsperado) errores.push(`${ruta}: el id debería ser ${idEsperado} y es ${d.id}`);
      // desafio.json repite las clases para quien lo lee suelto: tienen que ser las mismas que dice el plan.
      const delPlan = u.clases.map((n) => `${materia.id}/${String(n).padStart(2, "0")}`);
      if ([...delPlan].sort().join() !== [...d.clases].sort().join()) {
        errores.push(`${ruta}: cubre las clases ${d.clases.join(", ")}, y materia.json dice ${delPlan.join(", ")}`);
      }
      if (asistente) {
        errores.push(...erroresConAsistente(dir, d, idiomasDe(carrera).slice(1), (f) => readFileSync(f, "utf8"), contentDir));
        const rutaPreguntas = join(dir, PREGUNTAS);
        if (esArchivo(rutaPreguntas)) {
          const antes = errores.length, preguntas = leer(rutaPreguntas);
          // Un JSON que se lee y es null, 0, false o "": chequear no lo mira, porque supone que el error ya está.
          if (!preguntas && errores.length === antes) errores.push(`${rutaPreguntas}: tendría que ser un objeto con las preguntas`);
          if (chequear("preguntasDeDesafio", rutaPreguntas, preguntas)) errores.push(...erroresDePreguntas(rutaPreguntas, preguntas), ...erroresDeIds(dir, preguntas, idiomasDe(carrera).slice(1)));
        }
        if (d.estado === "publicada") asistentePublicado.add(dir);
      } else if (d.escrita.rubrica !== "rubrica.md" && !esArchivo(join(dir, d.escrita.rubrica))) errores.push(`${ruta}: la parte escrita apunta a ${d.escrita.rubrica}, que no existe`);
      const idsPrueba = new Set();
      for (const pr of d.pruebas ?? []) {
        if (idsPrueba.has(pr.id)) errores.push(`${ruta}: prueba repetida ${pr.id}`);
        idsPrueba.add(pr.id);
        for (const o of pr.objetivos) if (o > d.objetivos.length) errores.push(`${ruta}: la prueba ${pr.id} mide el objetivo ${o}, y el desafío tiene ${d.objetivos.length}`);
      }
      if (d.estado !== "publicada") avisos.push(`${ruta}: estado ${d.estado ?? "borrador"}, falta revisión`);
      desafiosPorChequear.push({ ruta, desafio: d });
    }

    // Igual que con las clases: una carpeta que materia.json no nombra no se valida ni se publica.
    const nombrados = new Set(lista.map((u) => u.carpeta));
    for (const d of esCarpeta(dirDesafios) ? readdirSync(dirDesafios) : []) {
      if (esCarpeta(join(dirDesafios, d)) && !nombrados.has(d)) errores.push(`${rutaMateria}: existe desafios/${d} pero ningún desafío la nombra en carpeta`);
    }
  };

  const tipo = esBase ? "base" : "carrera";
  const ruta = esBase ? join(contentDir, "base.json") : rutaPlan(contentDir);
  const crudo = leer(ruta);
  if (!chequear(tipo, ruta, crudo)) return { errores, avisos, traducciones: [] };
  // Los nombres de antes (carrera.json, materias, materia.json) se aceptan con un aviso: docs/formato.md.
  avisos.push(...avisosDeFormato(contentDir, crudo));
  // Un repo que se mudó (caminos.json, "antes"): se acepta el nombre de antes con un aviso, y se compara con el de ahora.
  avisos.push(...avisosDeRepos(ruta, crudo));
  const carrera = conReposVigentes(normalizarPlan(crudo));
  if (!esBase) {
    if (RESERVADAS.includes(carrera.id)) errores.push(`${ruta}: el id ${carrera.id} es una dirección de la app; elegí otro`);
    // Cada idioma tiene su dirección (/en/…): un camino no puede llamarse como un idioma.
    if (idiomasDe(carrera).includes(carrera.id) || /^[a-z]{2,3}$/.test(carrera.id)) errores.push(`${ruta}: el id ${carrera.id} parece un código de idioma, y los idiomas usan esa dirección; elegí otro`);
    // La página de inicio del camino sale de INICIO.md: presentación, valores y lo que el camino quiera contar.
    if (!esArchivo(join(contentDir, "INICIO.md"))) avisos.push(`${contentDir}: falta INICIO.md, la presentación del camino; el sitio muestra solo la descripción de ${planDeCamino(contentDir)}`);
  }
  const ids = new Map(carrera.materias.map((m) => [m.id, m]));
  if (ids.size !== carrera.materias.length) errores.push(`${ruta}: hay ids de tramo repetidos`);
  const donde = esBase ? "la base" : "el camino";
  for (const m of carrera.materias) {
    for (const r of m.requiere) if (!ids.has(r)) errores.push(`${ruta}: ${m.id} requiere ${r}, que no está en ${donde}`);
    for (const r of m.requiere_con_niveles ?? []) if (!ids.has(r)) errores.push(`${ruta}: ${m.id} requiere ${r} con los niveles prendidos (requiere_con_niveles), y ${r} no está en ${donde}`);
    if (m.junto_con && !ids.has(m.junto_con)) errores.push(`${ruta}: ${m.id} se cursa junto con ${m.junto_con}, que no está en ${donde}`);
  }
  if (!esBase) for (const m of carrera.materias.filter((x) => x.desde)) erroresDeComun(m, carrera, ids, ruta, basesDisponibles, errores);

  // Una materia del plan sin carpeta está planificada. Una carpeta que no está en el plan no se publica: es un error.
  // Tampoco puede haber carpeta para una materia común: su material está en su base.
  const carpeta = carpetaTramos(contentDir);
  const dirMaterias = join(contentDir, carpeta);
  if (carpeta === "tramos" && esCarpeta(join(contentDir, "materias"))) avisos.push(`${contentDir}: tiene tramos/ y materias/; se usa tramos/ y materias/ se ignora`);
  for (const d of esCarpeta(dirMaterias) ? readdirSync(dirMaterias) : []) {
    if (!esCarpeta(join(dirMaterias, d))) continue;
    if (ids.get(d)?.desde) errores.push(`${ruta}: existe ${carpeta}/${d}, pero ${d} es un tramo común de ${ids.get(d).desde}: su material va en ese repo`);
    else if (ids.has(d)) validarMateria(d);
    else errores.push(`${ruta}: existe ${carpeta}/${d} pero ningún tramo tiene ese id`);
  }

  // Una marca de niveles donde no se resuelve: en una lectura, un README o un texto de un JSON. El README no está en el sitio, y es un aviso.
  for (const f of [...["INICIO.md", ...idiomasDe(carrera).slice(1).map((i) => rutaTraduccion("INICIO.md", i))], ...(esCarpeta(dirMaterias) ? readdirSync(dirMaterias, { recursive: true }).map((x) => join(carpeta, String(x))) : [])]) {
    const suya = join(contentDir, f);
    if (!/\.(?:md|json)$/.test(f) || conMarcas.has(suya) || ilegibles.has(f.split(sep)[1]) || !esArchivo(suya) || !nombraMarcas(readFileSync(suya, "utf8"))) continue;
    (/^README\b/i.test(basename(f)) ? avisos : errores).push(`${suya}: ${DONDE_VAN}`);
  }

  // Los previos con los niveles prendidos: los del plan, sin ciclos, y los de las clases, que existan y sin ciclos.
  const prendida = planSegun(carrera, true);
  const previos = new Map(prendida.materias.map((m) => [m.id, m.requiere]));
  for (const m of carrera.materias.filter((x) => x.requiere_con_niveles)) {
    const ciclo = vuelta(previos, m.id);
    if (ciclo) errores.push(`${ruta}: ciclo de correlativas con los niveles prendidos (requiere_con_niveles) ${ciclo.join(" → ")}`);
  }
  if (prendidos && !esBase) {
    const idsPrendidos = new Map(prendida.materias.map((m) => [m.id, m]));
    for (const m of prendida.materias.filter((x) => x.desde)) {
      const enBase = basesDisponibles.find((x) => x.repo === m.desde)?.base.materias?.find((x) => x.id === m.id);
      if (enBase) erroresDePrevios(m, { ...enBase, requiere: requiereCon(enBase, true) }, idsPrendidos, ruta, errores, "con los niveles prendidos, ");
    }
    for (const [id, clase] of nivelesDeComunes(carrera, basesDisponibles, errores, chequear)) niveles.set(id, clase);
    // Los niveles hacen optativas algunas clases, y un tramo entero solo si lo dice. Los sitios de prueba arman esos casos a propósito.
    for (const e of erroresDeConNiveles(carrera.materias, niveles)) (dePrueba ? avisos : errores).push(`${ruta}: ${e}`);
  }
  const deClases = new Map([...niveles].map(([id, c]) => [id, c.requiere]));
  for (const [id, clase] of niveles) {
    if (!clase.alternativo) continue;
    // Una de otro repo se busca solo con los niveles prendidos.
    for (const r of clase.requiere) if (!niveles.has(r) && (prendidos || !ids.get(r.split("/")[0])?.desde)) errores.push(`${clase.ruta}: ${id} requiere ${r} con los niveles prendidos (requiere_con_niveles), y esa clase no existe`);
    const ciclo = vuelta(deClases, id);
    if (ciclo) errores.push(`${clase.ruta}: ciclo de clases con los niveles prendidos (requiere_con_niveles) ${ciclo.join(" → ")}`);
  }
  // Un requisito que no es ninguna clase no se muestra ni se cumple. La de un tramo común se busca en su base, si está a mano.
  const comunes = new Map(carrera.materias.filter((m) => m.desde).map((m) => [m.id, clasesDeComun(m, basesDisponibles)]));
  for (const { ruta: rutaClase, id, campo, requiere } of pedidas) {
    for (const r of new Set(requiere)) {
      const [tramo] = r.split("/"), comun = comunes.get(tramo);
      if (comunes.has(tramo) ? !comun || comun.has(r) : clasesDeCarrera.has(r) || ilegibles.has(tramo)) continue;
      // Con requiere_con_niveles ya es un error, salvo la de otro repo con los niveles apagados.
      if (campo === "requiere_con_niveles" && (prendidos || !comun)) continue;
      avisos.push(`${rutaClase}: ${id} requiere ${r}${campo === "requiere" ? "" : ` (${campo})`}, y ${ids.has(tramo) ? "esa clase no existe" : `el tramo ${tramo} no está en ${donde}`}`);
    }
  }
  // Una clase que se ve siempre no puede requerir una de profundizar; con los niveles prendidos, tampoco una de un tramo común.
  errores.push(...erroresDeNivel(niveles));

  // Las clases que cubre un desafío tienen que estar escritas antes de revisarlo. Un borrador puede adelantarse: se avisa.
  for (const { ruta: rutaDesafio, desafio } of desafiosPorChequear) {
    for (const c of desafio.clases) {
      if (clasesDeCarrera.get(c) !== "planificada") continue;
      const mensaje = `${rutaDesafio}: cubre la clase ${c}, que está en el plan pero todavía no está escrita`;
      if ((desafio.estado ?? "borrador") === "borrador") avisos.push(`${mensaje}. Antes de revisar el desafío hay que escribirla`);
      else errores.push(mensaje);
    }
  }

  // Ciclos en las correlativas
  const estado = new Map();
  const visitar = (id, camino) => {
    if (estado.get(id) === "listo") return;
    if (estado.get(id) === "visitando") return errores.push(`${ruta}: ciclo de correlativas ${[...camino, id].join(" → ")}`);
    estado.set(id, "visitando");
    for (const r of ids.get(id)?.requiere ?? []) visitar(r, [...camino, id]);
    estado.set(id, "listo");
  };
  for (const id of ids.keys()) visitar(id, []);

  const traducciones = validarTraducciones(contentDir, idiomasDe(carrera), errores, avisos);
  for (const u of traducciones) if (asistentePublicado.has(u.dir)) errores.push(...erroresDeTraduccion(u.dir, u.archivos, nombreIdioma(u.idioma, "es")));

  // El índice del repo (tools/indice.mjs, docs/indice.md): el que arma el sitio tiene que cumplir su esquema. Si el repo ya
  // trae su indice.json, se avisa si quedó viejo (el sitio arma el suyo igual, así que no rompe nada) y tiene que cumplirlo.
  if (!errores.length) {
    const indice = generarIndice(contentDir, { repo });
    chequear("indice", `${contentDir} (índice generado)`, indice);
    const viejo = revisarIndice(contentDir, indice);
    if (viejo) avisos.push(viejo);
    else if (existsSync(join(contentDir, "indice.json"))) chequear("indice", join(contentDir, "indice.json"), JSON.parse(readFileSync(join(contentDir, "indice.json"), "utf8")));
  }
  return { errores, avisos, traducciones };
}

// Una traducción que falta o quedó vieja es un aviso: el sitio muestra el original. Una que no se puede leer, o que no
// dice de qué versión del original sale, es un error: así nunca queda una traducción que nadie sabe si está al día.
// En un atajo con lecciones, obligatorias: que falte una es un error.
function validarTraducciones(contentDir, idiomas, errores, avisos, conLecciones, obligatorias = false) {
  const estado = estadoTraducciones(contentDir, idiomas, conLecciones);
  for (const u of estado) {
    const idioma = `${nombreIdioma(u.idioma, "es")} (${u.idioma})`;
    for (const a of u.archivos) {
      const ruta = join(u.dir, a.traduccion);
      for (const e of a.errores) errores.push(`${ruta}: ${e}`);
      for (const av of a.avisos) avisos.push(`${ruta}: ${av}`);
      // Sin huella, el original no se pudo leer. En un atajo con lecciones eso ya es un error.
      if (a.estado === "desactualizada" && !a.huella) {
        if (!obligatorias) avisos.push(`${ruta}: no se puede leer el original ${a.archivo}`);
      } else if (a.estado === "desactualizada") avisos.push(`${ruta}: el original ${a.archivo} cambió después de traducirlo (la traducción dice ${a.dice} y el original hoy es ${a.huella}). Revisá qué cambió y actualizá "original"`);
    }
    const c = cobertura(u);
    if (c === "ninguna") (obligatorias ? errores : avisos).push(`${u.id}: falta la traducción al ${idioma}`);
    else if (c === "parcial") {
      const faltan = u.archivos.filter((a) => a.estado === "falta").map((a) => a.archivo);
      (obligatorias ? errores : avisos).push(`${u.id}: falta${faltan.length === 1 ? "" : "n"} en ${idioma} ${faltan.join(", ")}`);
    }
  }
  return estado;
}

/** El estado por clase, para la salida del validador: una línea por unidad e idioma. */
export function resumenTraducciones(traducciones) {
  if (!traducciones.length) return [];
  const ancho = Math.max(...traducciones.map((u) => u.id.length));
  const lineas = [];
  for (const idioma of [...new Set(traducciones.map((u) => u.idioma))]) {
    const delIdioma = traducciones.filter((u) => u.idioma === idioma);
    const completas = delIdioma.filter((u) => cobertura(u) === "completa" && u.desactualizadas === 0).length;
    lineas.push(`Traducciones al ${nombreIdioma(idioma, "es")} (${idioma}): ${completas} de ${delIdioma.length} al día.`);
    for (const u of delIdioma) {
      const partes = [`${u.alDia} de ${u.archivos.length} al día`];
      if (u.desactualizadas) partes.push(`${u.desactualizadas} ${u.desactualizadas === 1 ? "desactualizada" : "desactualizadas"}`);
      if (u.faltan) partes.push(`${u.faltan} ${u.faltan === 1 ? "falta" : "faltan"}`);
      lineas.push(`  ${u.id.padEnd(ancho)}  ${partes.join(" · ")}`);
    }
  }
  return lineas;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // Primero las bases, después las carreras, que pueden usar sus materias.
  const conNiveles = process.argv.includes("--con-niveles");
  const elegida = process.argv.slice(2).find((a) => !["--con-niveles", "--borrador"].includes(a));
  const lista = elegida ? [{ dir: resolve(elegida) }] : [...bases().map((b) => ({ ...b, esBase: true })), ...carreras(), ...cursos().map((c) => ({ ...c, esCurso: true }))];
  let fallo = false;
  const vistos = new Map();
  const validas = [];
  const conContenido = [], sinErrores = [];
  for (const { dir, repo, esBase, esCurso, atajo, niveles } of lista) {
    // Una base de carreras.json que no está clonada es un aviso: si una carrera usa sus materias, el error lo da esa carrera.
    const falta = esBase ? faltaBase(dir, repo) : null;
    if (falta) {
      console.warn(`aviso: ${falta}`);
      continue;
    }
    // Un curso en cápsulas de carreras.json que no está clonado es un error, como una carrera.
    const faltaCurso = esCurso ? faltaCapsulas(dir, repo) : null;
    if (faltaCurso) {
      console.error(`error: ${faltaCurso}`);
      fallo = true;
      continue;
    }
    const { errores, avisos, traducciones } = validarContenido(dir, repo, undefined, !esCurso || !!atajo, { niveles: niveles || conNiveles, dePrueba: !!process.env.NIVELES_DE_PRUEBA });
    if (existsSync(dir)) conContenido.push(dir);
    // Cada carrera tiene su dirección en el sitio, y cada carrera, cada base y cada curso en cápsulas guardan el avance con su
    // id: no se pueden repetir.
    const raiz = planDeCamino(dir) ?? planDeCurso(dir) ?? "base.json";
    const id = errores.length ? null : JSON.parse(readFileSync(join(dir, raiz), "utf8")).id;
    if (atajo && atajo !== "individual" && id && id !== basename(dir)) errores.push(`${dir}: el id ${id} debe coincidir con la carpeta del atajo`);
    if (id && vistos.has(id)) errores.push(`${dir}: el id ${id} ya lo usa ${vistos.get(id)}`);
    if (id) vistos.set(id, dir);
    if (id && planDeCamino(dir) === raiz) validas.push({ dir, vertical: JSON.parse(readFileSync(join(dir, raiz), "utf8")).vertical });
    for (const a of avisos) console.warn(`aviso: ${a}`);
    const resumen = resumenTraducciones(traducciones);
    if (resumen.length) console.warn(`\n${resumen.join("\n")}\nQué falta traducir y con qué huella: npm run traducir -- ${dir}\n`);
    for (const e of errores) console.error(`error: ${e}`);
    if (errores.length) {
      console.error(`\n${errores.length} error(es). El contenido de ${dir} no es válido.`);
      fallo = true;
    } else {
      console.log(`Contenido válido (${dir}).`);
      sinErrores.push({ dir, niveles: niveles || conNiveles });
    }
  }
  // Va al final, con todos los caminos: una base no sabe quién pide sus tramos.
  const conCamino = sinErrores.filter((x) => esCamino(x.dir)), ampliadas = revisarAmpliaciones(conCamino, leerBases(), sinErrores.filter((x) => !conCamino.includes(x) && existsSync(join(x.dir, "base.json"))), process.argv.includes("--borrador"));
  for (const a of ampliadas.avisos) console.warn(`aviso: ${a}`);
  for (const e of ampliadas.errores) console.error(`error: ${e}`);
  const terminados = [...revisarTerminados(), ...revisarAmpliadas()];
  for (const e of terminados) console.error(`error: ${e}`);
  // Están todos los de la app si no se eligió una carpeta ni se cambiaron con una variable.
  const revertidas = revisarReversiones(conCamino.map((x) => x.dir), new Map(leerBases().map((b) => [b.repo, b.dir])), !elegida && !process.env.CAMINOS && !process.env.CARRERAS && !process.env.CONTENT_DIR && !fallo);
  for (const a of revertidas.avisos) console.warn(`aviso: ${a}`);
  for (const e of revertidas.errores) console.error(`error: ${e}`);
  if (ampliadas.errores.length || terminados.length || revertidas.errores.length) fallo = true;
  // La vertical agrupa por id: el mismo id con otro nombre en otra carrera seguramente es un descuido.
  for (const a of avisosDeVerticales(validas)) console.warn(`aviso: ${a}`);
  for (const a of (await revisarWikipedia(conContenido)).avisos) console.warn(`aviso: ${a}`);
  if (fallo) process.exit(1);
}
