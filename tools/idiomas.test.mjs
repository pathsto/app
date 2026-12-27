// Traducciones: huellas, textos encima del original, estado por clase, avisos del validador y el comando traducir.
// Contra tools/ejemplo, que trae una traducción parcial al inglés.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { huellaMd, huellaJson, aplicar, revisar, extraer, frontmatter, rutaTraduccion, estadoTraducciones, idiomasDe, cobertura, autonimo, nombreIdioma } from "./idiomas.mjs";
import { validarContenido, resumenTraducciones } from "./validar.mjs";
import { informe, plantilla, sinTraducir } from "./traducir.mjs";
import { ordenarVoces } from "../site/src/lib/voz.ts";

const tools = dirname(fileURLToPath(import.meta.url));
const ejemplo = join(tools, "ejemplo");
// La carrera de ejemplo usa materias comunes de la base de ejemplo: el validador las busca en BASES.
process.env.BASES = join(tools, "ejemplo-base");
const clase1 = "tramos/contar/clases/01-contar-renglones";

function copia() {
  const dir = mkdtempSync(join(tmpdir(), "gufa-idiomas-"));
  cpSync(ejemplo, dir, { recursive: true });
  return dir;
}

test("rutaTraduccion pone el idioma antes de la extensión", () => {
  assert.equal(rutaTraduccion("lectura.md", "en"), "lectura.en.md");
  assert.equal(rutaTraduccion("a/clase.json", "pt"), "a/clase.pt.json");
});

test("idiomasDe usa carrera.json o es y en", () => {
  assert.deepEqual(idiomasDe({}), ["es", "en"]);
  assert.deepEqual(idiomasDe({ idiomas: ["es", "en", "pt"] }), ["es", "en", "pt"]);
  assert.equal(autonimo("en"), "English");
  assert.equal(nombreIdioma("en", "es"), "inglés");
});

test("la huella de un Markdown cambia con el texto y no con los fines de línea", () => {
  assert.equal(huellaMd("hola\nmundo\n"), huellaMd("hola\r\nmundo\r\n"));
  assert.notEqual(huellaMd("hola"), huellaMd("hola."));
  assert.match(huellaMd("x"), /^[0-9a-f]{12}$/);
});

test("la huella de un JSON solo mira los textos: cambiar la versión no deja vieja la traducción", () => {
  const c = JSON.parse(readFileSync(join(ejemplo, clase1, "clase.json"), "utf8"));
  assert.equal(huellaJson("clase", c), huellaJson("clase", { ...c, version: "9.9.9", estado: "publicada" }));
  assert.notEqual(huellaJson("clase", c), huellaJson("clase", { ...c, titulo: "Otro título" }));
});

test("frontmatter separa la huella del cuerpo", () => {
  const { datos, cuerpo } = frontmatter("---\noriginal: abc123\n---\n# Hola\n");
  assert.deepEqual(datos, { original: "abc123" });
  assert.equal(cuerpo, "# Hola\n");
  assert.deepEqual(frontmatter("# Sin frontmatter").datos, {});
});

test("aplicar pone los textos por id y deja la estructura del original", () => {
  const original = {
    titulo: "Hola",
    version: "1.0.0",
    objetivos: ["Uno largo de diez", "Dos largo de diez"],
    pasos: [
      { id: "a", tipo: "lectura", archivo: "a.md", titulo: "A" },
      { id: "b", tipo: "pregunta_previa", texto: "¿Qué pensás?", sin_ia: true },
    ],
  };
  const r = aplicar("clase", original, { original: "x", titulo: "Hello", objetivos: ["One"], pasos: { b: { texto: "What do you think?" }, z: { titulo: "?" } } });
  assert.equal(r.titulo, "Hello");
  assert.deepEqual(r.objetivos, original.objetivos, "una lista con otro largo no se usa");
  assert.equal(r.pasos[0].titulo, "A");
  assert.equal(r.pasos[1].texto, "What do you think?");
  assert.equal(r.pasos[1].sin_ia, true);
  assert.equal(r.version, "1.0.0");
  assert.equal(r.original, undefined, "la huella no se cuela en el contenido");
});

test("revisar: tipos equivocados son errores; ids que no existen, avisos", () => {
  const original = { preguntas: [{ id: "p1", tipo: "opcion", enunciado: "¿Uno?", opciones: ["a", "b"], correcta: 0, explicacion: "Porque sí." }] };
  const { errores, avisos } = revisar("autoevaluacion", original, { original: "x", preguntas: { p1: { enunciado: 3, opciones: ["a"] }, p9: { enunciado: "?" } }, otra: "x" });
  assert.match(errores.join("\n"), /preguntas\.p1\.enunciado tendría que ser un texto/);
  assert.match(avisos.join("\n"), /preguntas\.p1\.opciones tiene 1 textos y el original 2/);
  assert.match(avisos.join("\n"), /no hay id p9/);
  assert.match(avisos.join("\n"), /otra no es un texto que se traduzca/);
});

test("extraer da la plantilla de traducción, y sinTraducir lo que falta en una traducción", () => {
  const c = JSON.parse(readFileSync(join(ejemplo, clase1, "clase.json"), "utf8"));
  const textos = extraer("clase", c);
  assert.equal(textos.pasos.previa.texto, c.pasos[0].texto);
  assert.equal(textos.pasos.lectura.archivo, undefined, "los nombres de archivo no se traducen");
  assert.deepEqual(sinTraducir(textos, { titulo: "x", pasos: { previa: { titulo: "y" } } }).slice(0, 3), ["objetivos", "saber_antes", "entender"]);
  const p = JSON.parse(plantilla(join(ejemplo, clase1, "clase.json")));
  assert.equal(p.original, huellaJson("clase", c));
  assert.match(plantilla(join(ejemplo, clase1, "lectura.md")), /^---\noriginal: [0-9a-f]{12}\n---\n/);
});

test("el ejemplo tiene la clase traducida en parte, y todo lo traducido al día", () => {
  const estado = estadoTraducciones(ejemplo);
  const clase = estado.find((u) => u.id === "contar/01");
  assert.equal(clase.idioma, "en");
  assert.equal(cobertura(clase), "parcial");
  assert.equal(clase.desactualizadas, 0);
  assert.deepEqual(clase.archivos.filter((a) => a.estado === "falta").map((a) => a.archivo), ["solucion-practica.md", "error.md", "error-solucion.md", "entrega.md"]);
  assert.equal(cobertura(estado.find((u) => u.id === "carrera")), "completa");
  assert.equal(cobertura(estado.find((u) => u.id === "contar/desafio-01")), "ninguna");
});

test("el validador avisa lo que falta traducir y lista el estado por clase, sin errores", () => {
  const { errores, avisos, traducciones } = validarContenido(ejemplo);
  assert.deepEqual(errores, []);
  assert.ok(avisos.includes("contar/01: faltan en inglés (en) solucion-practica.md, error.md, error-solucion.md, entrega.md"), avisos.join("\n"));
  assert.ok(avisos.includes("contar/desafio-01: falta la traducción al inglés (en)"), avisos.join("\n"));
  const resumen = resumenTraducciones(traducciones).join("\n");
  assert.match(resumen, /Traducciones al inglés \(en\): 2 de 6 al día\./);
  assert.match(resumen, /contar\/01\s+4 de 8 al día · 4 faltan/);
});

test("sin ninguna traducción el contenido sigue válido, con un aviso por unidad", () => {
  const dir = copia();
  for (const f of ["camino.en.json", "tramos/contar/tramo.en.json", "tramos/contar/recursos.en.json", `${clase1}/clase.en.json`, `${clase1}/lectura.en.md`, `${clase1}/practica.en.md`, `${clase1}/autoevaluacion.en.json`]) unlinkSync(join(dir, f));
  const { errores, avisos } = validarContenido(dir);
  assert.deepEqual(errores, []);
  assert.equal(avisos.filter((a) => a.endsWith("falta la traducción al inglés (en)")).length, 5);
  rmSync(dir, { recursive: true });
});

test("si el original cambia después de traducirlo, avisa que la traducción quedó vieja", () => {
  const dir = copia();
  const ruta = join(dir, clase1, "lectura.md");
  writeFileSync(ruta, readFileSync(ruta, "utf8") + "\nUn párrafo nuevo.\n");
  const { errores, avisos } = validarContenido(dir);
  assert.deepEqual(errores, []);
  assert.ok(avisos.some((a) => a.includes("lectura.en.md: el original lectura.md cambió después de traducirlo")), avisos.join("\n"));
  const { lineas } = informe(dir);
  assert.ok(lineas.some((l) => l.includes("desactualizada") && l.includes("lectura.en.md")), lineas.join("\n"));
  rmSync(dir, { recursive: true });
});

test("cambiar un texto del JSON original también deja vieja su traducción, y traducir dice qué texto falta", () => {
  const dir = copia();
  const ruta = join(dir, clase1, "clase.json");
  const c = JSON.parse(readFileSync(ruta, "utf8"));
  c.pasos[0].texto = "¿Cómo contarías los renglones de un archivo enorme?";
  c.pasos.splice(1, 0, { id: "nuevo", tipo: "pregunta_previa", texto: "Una pregunta que se sumó después.", sin_ia: true });
  writeFileSync(ruta, JSON.stringify(c));
  assert.ok(validarContenido(dir).avisos.some((a) => a.includes("clase.en.json: el original clase.json cambió")));
  assert.ok(informe(dir).lineas.some((l) => l.includes("sin traducir: pasos.nuevo.texto")));
  rmSync(dir, { recursive: true });
});

test("una traducción sin huella o que no se puede leer es un error", () => {
  const dir = copia();
  writeFileSync(join(dir, clase1, "lectura.en.md"), "# Sin huella\n");
  writeFileSync(join(dir, clase1, "autoevaluacion.en.json"), "{ roto");
  const { errores } = validarContenido(dir);
  assert.ok(errores.some((e) => e.includes("lectura.en.md: no dice de qué versión del original sale: le falta un frontmatter con \"original: ")), errores.join("\n"));
  assert.ok(errores.some((e) => e.includes("autoevaluacion.en.json: no se puede leer como JSON")), errores.join("\n"));
  rmSync(dir, { recursive: true });
});

test("sumar un idioma es una línea en camino.json: aparece en el estado sin tocar código", () => {
  const dir = copia();
  const ruta = join(dir, "camino.json");
  writeFileSync(ruta, JSON.stringify({ ...JSON.parse(readFileSync(ruta, "utf8")), idiomas: ["es", "en", "pt"] }));
  const { errores, avisos } = validarContenido(dir);
  assert.deepEqual(errores, []);
  assert.ok(avisos.includes("contar/01: falta la traducción al portugués (pt)"), avisos.join("\n"));
  rmSync(dir, { recursive: true });
});

test("subtítulos: lista de idiomas; en un recurso que no es video, aviso", () => {
  const dir = copia();
  const ruta = join(dir, "tramos/contar/recursos.json");
  const r = JSON.parse(readFileSync(ruta, "utf8"));
  r.recursos[0].subtitulos = ["en"];
  writeFileSync(ruta, JSON.stringify(r));
  const { errores, avisos } = validarContenido(dir);
  assert.deepEqual(errores, []);
  assert.ok(avisos.some((a) => a.includes("el recurso articulo-ficticio dice qué subtítulos tiene, pero no es un video")));
  r.recursos[1].subtitulos = ["english"];
  writeFileSync(ruta, JSON.stringify(r));
  assert.ok(validarContenido(dir).errores.some((e) => e.includes("/recursos/1/subtitulos/0")));
  rmSync(dir, { recursive: true });
});

test("ordenarVoces elige voces del idioma de la página y saca las de efectos", () => {
  const v = (name, lang) => ({ name, lang });
  const voces = [v("Bad News", "en-US"), v("Rishi", "en-IN"), v("Daniel", "en-GB"), v("Samantha", "en-US"), v("Paulina", "es-MX")];
  assert.deepEqual(ordenarVoces(voces, "en").map((x) => x.name), ["Samantha", "Daniel", "Rishi"]);
  assert.deepEqual(ordenarVoces(voces).map((x) => x.name), ["Paulina"], "sin idioma, castellano como antes");
});

test("la portada cuenta solo los minutos de lectura y preguntas", async () => {
  const { crearTraductor } = await import("../site/src/lib/traductor.ts");
  for (const idioma of ["es", "en"]) {
    const t = crearTraductor(idioma, JSON.parse(readFileSync(join(tools, `../site/src/textos/${idioma}.json`), "utf8")));
    for (const clave of ["portada.duracion", "portada.atajos.duracion"]) {
      for (const n of [1, 3]) {
        const texto = t(clave, { n, min: 7 });
        assert.doesNotMatch(texto, /min (?:en )?total/i);
        assert.match(texto, idioma === "es" ? /7 min de lectura y preguntas$/ : /7 min of reading and questions$/);
      }
    }
  }
});

test("la interfaz: árbol de textos con plurales, listas y respaldo en castellano", async () => {
  const { crearTraductor } = await import("../site/src/lib/traductor.ts");
  const es = JSON.parse(readFileSync(join(tools, "../site/src/textos/es.json"), "utf8"));
  const en = JSON.parse(readFileSync(join(tools, "../site/src/textos/en.json"), "utf8"));
  const t = crearTraductor("en", { ...en, barra: { inicio: "Home" } }, es);
  assert.equal(t("barra.inicio"), "Home");
  assert.equal(crearTraductor("pt", {}, es)("barra.inicio"), "Inicio", "un idioma sin diccionario usa el castellano");
  assert.equal(t("inicio.materias", { n: 1 }), "1 stage", "las palabras de la escalera salen de terminos");
  assert.equal(t("inicio.materias", { n: 3 }), "3 stages");
  assert.equal(crearTraductor("en", { terminos: { tramo: "unit" }, a: "{{Tramo}} by {{tramo}}" })("a"), "Unit by unit", "cambiar un término lo cambia en todos los textos");
  const conLista = crearTraductor("en", { a: { b: ["uno", "dos"] } }, { a: { b: ["x"] }, c: ["y"] });
  assert.deepEqual(conLista.lista("a.b"), ["uno", "dos"]);
  assert.deepEqual(conLista.lista("c"), ["y"], "una lista que falta sale del respaldo");
  assert.equal(t("portada.como.titulo"), "How you learn");
  assert.equal(t.hay("recurso.tipo.podcast"), false);
  assert.throws(() => t("no.existe"), /falta el texto no\.existe/);
});

// Cómo cierra la oración que cita una opción, según la convención de cada idioma. con: lleva además el punto de la oración.
const CITA = { es: ["«", "»", "La respuesta es", "No: era"], en: ["“", "”", "The answer is", "No: it was"] };
for (const [idioma, que, opciones, con] of [
  ["es", "termina en punto", ["Dejo el cambio.", "Dice «Listo.»", 'Dice "Listo."', "Dice &quot;Listo.&quot;", "<strong>Lo dejo.</strong>", "Listo. "], false],
  ["es", "termina en signo de interrogación", ["¿Qué hago?", "Dice «¿Listo?»", "<em>¿Lo dejo?</em>"], true],
  ["es", "termina en signo de exclamación", ["¡Lo dejo!", "Dice «¡Listo!»"], true],
  ["es", "termina en puntos suspensivos", ["Lo dejo…", "Lo dejo...", "Dice «Listo...»"], true],
  ["es", "no tiene cierre", ["Tres", "La 1.5", "a.b", "Dice «Listo»", "¿Sí? No", "<code>ls</code>", "R&amp;D"], true],
  ["en", "termina en punto", ["I keep the change.", "It says “Done.”", 'It says "Done."', "<strong>I keep it.</strong>", "Done. "], false],
  ["en", "termina en signo de interrogación", ["What do I do?", "It says “Done?”", "<em>Do I keep it?</em>"], false],
  ["en", "termina en signo de exclamación", ["I keep it!", "It says ‘Done!’"], false],
  ["en", "termina en puntos suspensivos", ["I keep it…", "I keep it...", "It says “Done...”"], false],
  ["en", "no tiene cierre", ["Three", "1.5", "a.b", "It says “Done”", "Yes? No", "<code>ls</code>", "R&amp;D"], true],
]) test(`una opción citada que ${que}, en ${idioma === "es" ? "español" : "inglés"}: ${con ? "la oración lleva su punto" : "no lleva otro cierre"}`, async () => {
  const { crearTraductor } = await import("../site/src/lib/traductor.ts");
  const t = crearTraductor(idioma, JSON.parse(readFileSync(join(tools, `../site/src/textos/${idioma}.json`), "utf8"))), [a, z, respuesta, mal] = CITA[idioma];
  for (const x of opciones) {
    assert.equal(t("desafio.asistente.preguntas.respuesta", { opcion: x }), `${respuesta} ${a}${x}${z}${con ? "." : ""}`);
    assert.equal(t("vf.mal", { correcta: x }), `${mal} ${a}${x}${z}${con ? "." : ""}`, "en un chequeo");
  }
});

test("el punto se saca solo después de una opción: ni en un título ni en otra cita, ni adentro de la opción", async () => {
  const { crearTraductor } = await import("../site/src/lib/traductor.ts");
  for (const [idioma, [a, z, respuesta]] of Object.entries(CITA)) {
    const dic = JSON.parse(readFileSync(join(tools, `../site/src/textos/${idioma}.json`), "utf8")), t = crearTraductor(idioma, dic);
    for (const x of ["Listo.", "¿Qué es un índice?", "¡Ya!", "Sigue…"]) assert.equal(crearTraductor(idioma, { c: `${a}{titulo}${z}.` })("c", { titulo: x }), `${a}${x}${z}.`);
    assert.equal(t("desafio.asistente.preguntas.respuesta", { opcion: `Dice ${a}Listo.${z}. Y sigue` }), `${respuesta} ${a}Dice ${a}Listo.${z}. Y sigue${z}.`);
    const dos = t("avance.decisiones.malOtra", { opcion: "Uno.", despues: "Dos.", correcta: "Tres." });
    assert.ok(dos.includes(`Uno.${z} `) && dos.includes(`Dos.${z};`) && dos.endsWith(`Tres.${z}`), dos);
    const cambio = t("avance.decisiones.malBien", { opcion: "Uno.", despues: "Dos.", correcta: "Dos." });
    assert.ok(cambio.includes(`Dos.${z}`) && !cambio.includes(`Dos.${z}.`), cambio);
    // Las citas seguidas de punto que hay hoy: si se suma una, se decide si es una opción.
    const citas = new Set([...JSON.stringify(dic).matchAll(/\{(\w+)\}[»”]\./g)].map((m) => m[1]));
    assert.deepEqual([...citas].sort(), ["correcta", "despues", "opcion"]);
  }
});

test("la barra lateral de cada página: solo la carrera y la materia actuales, en el idioma de la página", async () => {
  process.env.GUFA_CARRERAS = JSON.stringify([ejemplo]);
  process.env.GUFA_BASES = JSON.stringify([join(tools, "ejemplo-base")]);
  process.env.GUFA_IDIOMAS = JSON.stringify(["es", "en"]);
  const { barraDePagina, anteriorYSiguiente } = await import("../site/src/lib/barra.ts");
  const { planesDeCarreras } = await import("../site/src/lib/indice.ts");
  const { crearTraductor } = await import("../site/src/lib/traductor.ts");
  const es = JSON.parse(readFileSync(join(tools, "../site/src/textos/es.json"), "utf8"));
  const en = JSON.parse(readFileSync(join(tools, "../site/src/textos/en.json"), "utf8"));
  const barra = (ruta, idioma = "es") => barraDePagina(ruta, idioma, planesDeCarreras(idioma), crearTraductor(idioma, idioma === "es" ? es : en, es));
  const rotulos = (entradas) => entradas.map((e) => (e.type === "link" ? e.label : { [e.label]: rotulos(e.entries) }));
  const enlaces = (entradas) => entradas.flatMap((e) => (e.type === "link" ? [e.href] : enlaces(e.entries)));

  // En una clase: la carrera y su materia, abierta, con su programa, sus clases y su desafío. Las otras materias no están.
  const clase = barra("/ejemplo/tramos/contar/01/");
  assert.equal(clase.barra[0].label, "Inicio");
  const carrera = clase.barra[1];
  assert.equal(carrera.label, "Camino de ejemplo (ficticio)");
  assert.deepEqual(carrera.entries.slice(0, 2).map((e) => e.label), ["Presentación", "Orden de los tramos"]);
  const materia = carrera.entries[2];
  assert.equal(materia.label, "Contar cosas (ficticia)");
  assert.equal(materia.collapsed, false);
  assert.deepEqual(materia.entries[0], { type: "link", label: "Programa", href: "/ejemplo/tramos/contar/", isCurrent: false, badge: undefined, attrs: {} });
  assert.ok(materia.entries.some((e) => e.href === "/ejemplo/tramos/contar/01/" && e.isCurrent), "la clase actual queda marcada");
  assert.ok(!enlaces(clase.barra).some((h) => h.includes("/tramos/leer/")), "las otras materias no están en la barra");
  assert.deepEqual(clase.barra.slice(-2).map((e) => e.label), ["Guardar mi avance", "Cómo funciona"]);
  // Página anterior y siguiente: las del recorrido completo de la carrera, como antes.
  const { prev, next } = anteriorYSiguiente(clase.recorrido);
  assert.equal(prev.href, "/ejemplo/tramos/contar/");
  assert.equal(next.href, "/ejemplo/tramos/contar/03/");

  // En inglés: los rótulos de la traducción y las direcciones con /en.
  const enIngles = barra("/en/ejemplo/tramos/contar/01/", "en");
  assert.equal(enIngles.barra[0].href, "/en/");
  assert.equal(enIngles.barra[1].entries[2].entries[0].label, "Syllabus");
  assert.equal(enIngles.barra[1].entries[2].entries[0].href, "/en/ejemplo/tramos/contar/");

  // Una materia común: sus clases salen del índice de la base.
  const comun = barra("/ejemplo/tramos/leer/01/");
  assert.ok(enlaces(comun.barra).includes("/ejemplo/tramos/leer/01/"));
  assert.ok(!enlaces(comun.barra).some((h) => h.includes("/tramos/contar/")));

  // En la presentación del camino: los tramos con material en el orden del camino, numerados por su lugar, sin agrupar
  // por paso ni sus clases (están en la página).
  const inicio = barra("/ejemplo/");
  assert.deepEqual(rotulos(inicio.barra[1].entries).slice(2), [
    "1. Leer con atención (ficticia, común)",
    "2. Contar cosas (ficticia)",
    "3. Medir cosas (ficticia, sin clases todavía) · todavía sin clases",
  ]);
  assert.ok(!enlaces(inicio.barra).some((h) => /\/\d{2}\/$/.test(h)), "ninguna clase en la barra de la carrera");

  // Fuera de una carrera, ninguna barra.
  for (const ruta of ["/mi-avance/", "/acerca/", "/en/mi-avance/"]) assert.deepEqual(barra(ruta, ruta.startsWith("/en/") ? "en" : "es").barra, [], ruta);
});

test("las materias comunes se traducen en su base, y base.json se traduce como carrera.json", () => {
  const base = join(tools, "ejemplo-base");
  const enCarrera = estadoTraducciones(ejemplo).map((u) => u.id);
  assert.ok(!enCarrera.includes("leer") && !enCarrera.includes("leer/01"), "la carrera no lista las unidades de una materia común");
  const enBase = estadoTraducciones(base);
  assert.deepEqual(enBase.map((u) => u.id), ["base", "leer", "leer/01", "leer/desafio-01", "leer/evaluacion"]);
  const evaluacion = enBase.find((u) => u.id === "leer/evaluacion");
  assert.deepEqual(evaluacion.archivos.map((a) => [a.archivo, a.estado]), [["examinador.md", "al-dia"], ["casos.md", "al-dia"], ["lista.md", "al-dia"], ["verdadero-falso.json", "al-dia"]], "la evaluación de la materia se traduce como una unidad, con huellas como las de una clase");
  assert.equal(enBase[0].archivos[0].estado, "al-dia");
  assert.equal(aplicar("base", JSON.parse(readFileSync(join(base, "base.json"), "utf8")), JSON.parse(readFileSync(join(base, "base.en.json"), "utf8"))).materias[0].titulo, "Reading carefully (fictional, common)");
  assert.match(informe(base).lineas.join("\n"), /leer\/01 · inglés \(en\)/);
});
