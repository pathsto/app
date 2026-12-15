// Los casos y la lista de la evaluación de una materia (tools/casos.mjs) y la regla de «aprobada para vos»
// (site/src/lib/aprobacion.ts), con la que Mi avance da por aprobada una materia con evaluación.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { partesDeCasos, estructuraDeLista, idDeTitulo, erroresDeCasos, erroresDeEsenciales } from "./casos.mjs";
import { diaLocal, faltaParaAprobar, intentoSuficiente, leerIntento, nivelDeCriterio, parLogrado, usaEvaluacion } from "../site/src/lib/aprobacion.ts";
import { prepararLista } from "../site/src/lib/evaluacion.ts";

const dir = join(dirname(fileURLToPath(import.meta.url)), "ejemplo-base/materias/leer/evaluacion");
const leer = (archivo) => readFileSync(join(dir, archivo), "utf8");

test("idDeTitulo: la última palabra antes de « · »", () => {
  assert.equal(idDeTitulo("Caso A · Los accidentes del barrio"), "A");
  assert.equal(idDeTitulo("Caso A2 · Variante (otro día)"), "A2");
  assert.equal(idDeTitulo("Case **B2** · Variant"), "B2");
  assert.equal(idDeTitulo("Cómo se usan"), "usan");
});

test("partesDeCasos: introducción, cada caso con sus preguntas y «Para comparar», y el cierre", () => {
  for (const archivo of ["casos.md", "casos.en.md"]) {
    const bloques = partesDeCasos(leer(archivo), ["A", "A2"]);
    assert.deepEqual(bloques.map((b) => b.tipo === "caso" ? b.id : "md"), ["md", "A", "A2", "md"], archivo);
    const [intro, a, a2, cierre] = bloques;
    assert.match(intro.md, /^# /, "la introducción empieza con el título");
    assert.doesNotMatch(intro.md, /^---$/m, "los separadores no se muestran sueltos");
    assert.equal(a.preguntas, 2);
    assert.match(a.enunciado, /^1\. \*\*/m);
    assert.doesNotMatch(a.enunciado, /para comparar|to compare/i, "«Para comparar» no está en el enunciado");
    assert.match(a.comparar, /^- \*\*/, "«Para comparar» sin su título");
    assert.ok(a2.tieneComparar && a2.comparar.length > 20);
    assert.match(cierre.md, /^> /);
  }
});

test("partesDeCasos: lo que está en un bloque de código no corta secciones ni cuenta como pregunta", () => {
  const md = "## Caso X · Uno\n\n```\n## no es un título\n1. no es una pregunta\n### tampoco\n```\n\n1. Una pregunta.\n\n### Para comparar\n\nAlgo.\n";
  const [x] = partesDeCasos(md, ["X"]);
  assert.equal(x.preguntas, 1);
  assert.equal(x.comparar, "Algo.");
  assert.match(x.enunciado, /## no es un título/);
});

test("estructuraDeLista: un criterio por sección con casillas; la primera lista es logrado y la siguiente, destacado", () => {
  const es = estructuraDeLista(leer("lista.md"));
  assert.equal(es.total, 5);
  assert.deepEqual(
    es.criterios.map(({ seccion, logrado, destacado }) => ({ seccion, logrado, destacado })),
    [
      { seccion: 0, logrado: [0, 1], destacado: [2] },
      { seccion: 1, logrado: [3, 4], destacado: [] },
    ],
  );
  assert.deepEqual(
    estructuraDeLista(leer("lista.en.md")).criterios.map((c) => [c.logrado, c.destacado]),
    es.criterios.map((c) => [c.logrado, c.destacado]),
    "la traducción tiene la misma forma",
  );
  // Las casillas antes del primer ## cuentan en la numeración pero no son de ningún criterio; una sección sin casillas
  // no es un criterio, pero sí cuenta como sección.
  const otra = estructuraDeLista("# L\n\n- [ ] suelta\n\n## Notas\n\nTexto.\n\n## Uno\n\n- [ ] a\n  sigue\n\n- [x] b\n\nDestacado:\n- [ ] c\n");
  assert.equal(otra.total, 4);
  assert.deepEqual(otra.criterios.map(({ seccion, logrado, destacado }) => [seccion, logrado, destacado]), [[1, [1, 2], [3]]]);
});

test("erroresDeCasos y erroresDeEsenciales", () => {
  const config = { casos: { pares: [{ caso: "A", variante: "A2" }] } };
  assert.deepEqual(erroresDeCasos(config, leer("casos.md"), leer("lista.md")), []);
  assert.deepEqual(erroresDeCasos({ casos: { pares: [{ caso: "A", variante: "B" }] } }, leer("casos.md"), leer("lista.md")), ["no tiene el caso B: va una sección «## … B · título»"]);
  assert.deepEqual(erroresDeCasos(config, "## Caso A · x\n\nNada.\n\n## Caso A2 · y\n\n1. Una.\n\n### Comparar\n", null), [
    "el caso A no tiene preguntas numeradas (1. …) antes de «Para comparar»",
    "el caso A no tiene «Para comparar»: va un ### después de las preguntas",
    "el «Para comparar» del caso A2 está vacío",
    "los casos se cotejan con la lista, y la evaluación no tiene lista",
  ]);
  assert.deepEqual(erroresDeEsenciales([1, 2], leer("lista.md")), []);
  assert.deepEqual(erroresDeEsenciales([3], leer("lista.md")), ["el criterio esencial 3 no existe: la lista tiene 2 criterio(s) con casillas"]);
  assert.deepEqual(erroresDeEsenciales([1], null), ["marca criterios esenciales, y la evaluación no tiene lista"]);
});

test("prepararLista: con opciones, un campo para la frase de cada casilla y la marca de los criterios esenciales", () => {
  const html = "<h1>Lista</h1>\n<h2>1. Uno · esencial</h2>\n<ul>\n<li><input disabled=\"\" type=\"checkbox\"> a</li>\n</ul>\n<h2>2. Dos</h2>\n<ul>\n<li><input disabled=\"\" type=\"checkbox\"> b</li>\n</ul>\n";
  const r = prepararLista(html, () => null, { rotuloFrase: (i) => `Frase ${i + 1}`, esenciales: { secciones: [0, 1], marca: "esencial", quitar: ["esencial", "essential"] } });
  assert.equal(r.casillas, 2);
  assert.match(r.html, /<h4 data-esencial="">1\. Uno <span class="gufa-etiqueta gufa-esencial">esencial<\/span><\/h4>/, "la marca escrita a mano no se repite");
  assert.match(r.html, /<h4 data-esencial="">2\. Dos <span/);
  assert.match(r.html, /<label class="gufa-frase"><span class="gufa-frase-rotulo">Frase 2<\/span><textarea class="gufa-texto" data-frase="1" rows="2"><\/textarea><\/label>/);
  const sin = prepararLista(html, () => null);
  assert.doesNotMatch(sin.html, /data-frase|data-esencial/, "sin opciones, como antes");
});

// --- La regla de «aprobada para vos»
const regla = {
  verdaderoFalso: true,
  pares: [{ caso: "A", variante: "A2" }],
  criterios: [
    { logrado: [0, 1], destacado: [2] },
    { logrado: [3, 4], destacado: [] },
    { logrado: [5], destacado: [] },
  ],
  esenciales: [0, 1],
  desafios: [],
};
const todo = { 0: "frase", 1: "frase", 3: "frase", 4: "frase" };
const intento = (id, caso, fecha, casillas = todo) => ({ id, caso, fecha, casillas, confianza: [] });

test("nivelDeCriterio: una casilla cuenta solo con su frase; destacado pide además una de destacado", () => {
  const c = regla.criterios[0];
  assert.equal(nivelDeCriterio(c, {}), "todavia-no");
  assert.equal(nivelDeCriterio(c, { 0: "a", 1: "  " }), "todavia-no", "una casilla sin frase no cuenta");
  assert.equal(nivelDeCriterio(c, { 0: "a", 1: "b" }), "logrado");
  assert.equal(nivelDeCriterio(c, { 0: "a", 1: "b", 2: "c" }), "destacado");
  assert.equal(nivelDeCriterio(c, { 0: "a", 2: "c" }), "todavia-no", "destacado no compensa una de logrado");
});

test("intentoSuficiente: todos los esenciales en logrado o destacado; los demás no importan", () => {
  assert.equal(intentoSuficiente(regla, intento("1", "A", "2026-12-01T12:00:00")), true);
  assert.equal(intentoSuficiente(regla, intento("1", "A", "2026-12-01T12:00:00", { ...todo, 4: "" })), false);
  assert.equal(intentoSuficiente({ ...regla, esenciales: [0, 1, 2] }, intento("1", "A", "2026-12-01T12:00:00")), false);
});

test("parLogrado: un caso y su variante, los dos suficientes y en días distintos", () => {
  const a = intento("a", "A", "2026-12-01T10:00:00");
  const a2 = intento("b", "A2", "2026-12-02T10:00:00");
  assert.deepEqual(parLogrado(regla, [a, a2]), { caso: a, variante: a2 });
  assert.equal(parLogrado(regla, [a, intento("b", "A2", "2026-12-01T22:00:00")]), null, "el mismo día no alcanza");
  assert.equal(parLogrado(regla, [a, intento("b", "A2", "2026-12-02T10:00:00", { 0: "x" })]), null, "la variante no alcanzó");
  assert.equal(parLogrado(regla, [a, intento("b", "B2", "2026-12-02T10:00:00")]), null, "la variante de otro caso no sirve");
  assert.equal(parLogrado(regla, [a2, intento("c", "A", "2026-12-03T10:00:00")]) !== null, true, "el orden no importa");
  assert.equal(parLogrado(regla, [intento("x", "A", "2026-12-01T10:00:00", { 0: "x" }), intento("y", "A", "2026-12-04T10:00:00"), a2]) !== null, true, "sirve otro intento del mismo caso");
});

test("faltaParaAprobar: las tres cosas a la vez, sin promediar", () => {
  const par = [intento("a", "A", "2026-12-01T10:00:00"), intento("b", "A2", "2026-12-02T10:00:00")];
  assert.deepEqual(faltaParaAprobar(regla, { verdaderoFalso: true, intentos: par, desafios: [] }), []);
  assert.deepEqual(faltaParaAprobar(regla, { verdaderoFalso: false, intentos: par, desafios: [] }), ["verdadero-falso"]);
  assert.deepEqual(faltaParaAprobar(regla, { verdaderoFalso: true, intentos: par.slice(0, 1), desafios: [] }), ["casos"]);
  assert.deepEqual(faltaParaAprobar(regla, { verdaderoFalso: false, intentos: [], desafios: [] }), ["verdadero-falso", "casos"]);
  const pasada = (desafio) => ({ desafio, fecha: "2026-12-03T10:00:00", salida: "" });
  assert.deepEqual(faltaParaAprobar({ ...regla, desafios: [1, 2] }, { verdaderoFalso: true, intentos: par, desafios: [] }), ["desafios"]);
  assert.deepEqual(faltaParaAprobar({ ...regla, desafios: [1, 2] }, { verdaderoFalso: true, intentos: par, desafios: [pasada(1)] }), ["desafios"], "pide las pruebas de cada desafío");
  assert.deepEqual(faltaParaAprobar({ ...regla, desafios: [1, 2] }, { verdaderoFalso: true, intentos: par, desafios: [pasada(1), pasada(3)] }), ["desafios"], "un desafío que la materia no tiene no cuenta");
  assert.deepEqual(faltaParaAprobar({ ...regla, desafios: [1, 2] }, { verdaderoFalso: true, intentos: par, desafios: [pasada(2), pasada(1)] }), []);
  assert.deepEqual(faltaParaAprobar({ ...regla, desafios: [1] }, { verdaderoFalso: false, intentos: [], desafios: [pasada(1)] }), ["verdadero-falso", "casos"], "los desafíos no compensan lo demás");
  assert.deepEqual(faltaParaAprobar({ ...regla, pares: [] }, { verdaderoFalso: true, intentos: [], desafios: [] }), [], "sin casos, alcanza el verdadero o falso");
  assert.deepEqual(faltaParaAprobar({ ...regla, verdaderoFalso: false }, { verdaderoFalso: false, intentos: par, desafios: [] }), [], "sin verdadero o falso, alcanzan los casos");
  assert.equal(usaEvaluacion({ ...regla, verdaderoFalso: false, pares: [] }), false, "solo examinador o lista: la regla de siempre");
  assert.equal(usaEvaluacion(undefined), false);
  assert.equal(usaEvaluacion(regla), true);
});

test("diaLocal y leerIntento", () => {
  assert.equal(diaLocal("2026-12-01T10:00:00"), "2026-12-01");
  assert.equal(diaLocal("no"), "");
  assert.equal(leerIntento(null), null);
  assert.equal(leerIntento({ id: "x", caso: "A", fecha: "ayer" }), null);
  assert.deepEqual(leerIntento({ id: "x", caso: "A", fecha: "2026-12-01T10:00:00Z", casillas: { 0: "a", uno: "b", 2: 3 }, confianza: [3, 9, "4", null] }), {
    id: "x",
    caso: "A",
    fecha: "2026-12-01T10:00:00Z",
    casillas: { 0: "a" },
    confianza: [3, null, null, null],
  });
});

test("fraccionEvaluacion: cuánto de la regla cumple, para pintar el cuadrado", async () => {
  const { fraccionEvaluacion } = await import("../site/src/lib/aprobacion.ts");
  const a = intento("a", "A", "2026-12-01T10:00:00");
  assert.equal(fraccionEvaluacion(regla, { verdaderoFalso: false, intentos: [], desafios: [] }), 0);
  assert.equal(fraccionEvaluacion(regla, { verdaderoFalso: true, intentos: [], desafios: [] }), 0.5);
  assert.equal(fraccionEvaluacion(regla, { verdaderoFalso: false, intentos: [a], desafios: [] }), 0.25);
  assert.equal(fraccionEvaluacion(regla, { verdaderoFalso: true, intentos: [a, intento("b", "A2", "2026-12-02T10:00:00")], desafios: [] }), 1);
  const par = [a, intento("b", "A2", "2026-12-02T10:00:00")];
  const pasada = (desafio) => ({ desafio, fecha: "2026-12-03T10:00:00", salida: "ok" });
  assert.equal(fraccionEvaluacion({ ...regla, desafios: [1] }, { verdaderoFalso: true, intentos: par, desafios: [] }), 2 / 3);
  assert.equal(fraccionEvaluacion({ ...regla, desafios: [1, 2] }, { verdaderoFalso: true, intentos: par, desafios: [pasada(1)] }), 2.5 / 3, "cada desafío pasado suma su parte");
  assert.equal(fraccionEvaluacion({ ...regla, desafios: [1, 2] }, { verdaderoFalso: true, intentos: par, desafios: [pasada(1), pasada(2)] }), 1);
});

test("desafiosPasados y leerPruebaDesafio", async () => {
  const { desafiosPasados, leerPruebaDesafio, MAX_SALIDA } = await import("../site/src/lib/aprobacion.ts");
  const pasada = (desafio) => ({ desafio, fecha: "2026-12-03T10:00:00", salida: "" });
  assert.equal(desafiosPasados({ desafios: [1, 2] }, { desafios: [pasada(2), pasada(2), pasada(5)] }), 1);
  assert.equal(desafiosPasados({ desafios: [1] }, undefined), 0);
  assert.equal(leerPruebaDesafio(null), null);
  assert.equal(leerPruebaDesafio({ desafio: 0, fecha: "2026-12-03T10:00:00" }), null);
  assert.equal(leerPruebaDesafio({ desafio: "1", fecha: "2026-12-03T10:00:00" }), null);
  assert.equal(leerPruebaDesafio({ desafio: 1, fecha: "ayer" }), null);
  assert.deepEqual(leerPruebaDesafio({ desafio: 1, fecha: "2026-12-03T10:00:00", carrera: "x" }), { desafio: 1, fecha: "2026-12-03T10:00:00", salida: "" }, "sin salida, vacía");
  assert.equal(leerPruebaDesafio({ desafio: 1, fecha: "2026-12-03T10:00:00", salida: "x".repeat(MAX_SALIDA + 5) }).salida.length, MAX_SALIDA);
});
