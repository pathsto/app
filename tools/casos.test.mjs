// Los casos y la lista de la evaluación de una materia (tools/casos.mjs) y la regla de «aprobada para vos»
// (site/src/lib/aprobacion.ts), con la que Mi avance da por aprobada una materia con evaluación.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { partesDeCasos, estructuraDeLista, idDeTitulo, erroresDeCasos, erroresDeEsenciales, erroresDeRevisiones } from "./casos.mjs";
import { aprobadaAntes, aprobadaEntera, cubriaLoDeHoy, datosDe, diaLocal, faltaParaAprobar, fechaDeAprobacion, intentoSuficiente, juntarMarcas, leerIntento, leerMarcas, marcasNuevas, nivelDeCriterio, parLogrado, primerAprobado, recortarIntentos, usaEvaluacion } from "../site/src/lib/aprobacion.ts";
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
  assert.deepEqual(erroresDeRevisiones({ 2: 3 }, leer("lista.md")), []);
  assert.deepEqual(erroresDeRevisiones({ 1: 2, 3: 2 }, leer("lista.md")), ["lista_revisiones nombra el criterio 3, que no existe: la lista tiene 2 criterio(s) con casillas"]);
  assert.deepEqual(erroresDeRevisiones({ 1: 2 }, null), ["dice revisiones en lista_revisiones, y la evaluación no tiene lista"]);
});

test("prepararLista: con opciones, un campo para la frase de cada casilla y la marca de los criterios esenciales", () => {
  const html = "<h1>Lista</h1>\n<h2>1. Uno · esencial</h2>\n<ul>\n<li><input disabled=\"\" type=\"checkbox\"> a</li>\n</ul>\n<h2>2. Dos</h2>\n<ul>\n<li><input disabled=\"\" type=\"checkbox\"> b</li>\n</ul>\n";
  const r = prepararLista(html, () => null, { rotuloFrase: (i) => `Frase ${i + 1}`, esenciales: { secciones: [0, 1], marca: "esencial", quitar: ["esencial", "essential"] } });
  assert.equal(r.casillas, 2);
  assert.match(r.html, /<h4 data-esencial="">1\. Uno <span class="gufa-etiqueta gufa-esencial">esencial<\/span><\/h4>/, "la marca escrita a mano no se repite");
  assert.match(r.html, /<h4 data-esencial="">2\. Dos <span/);
  assert.match(r.html, /<label class="gufa-frase"><span>Frase 2<\/span><textarea data-frase="1" rows="2"><\/textarea><\/label>/);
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

test("faltaParaAprobar: las dos cosas a la vez, sin promediar", () => {
  const par = [intento("a", "A", "2026-12-01T10:00:00"), intento("b", "A2", "2026-12-02T10:00:00")];
  assert.deepEqual(faltaParaAprobar(regla, { verdaderoFalso: true, intentos: par, desafios: [] }), []);
  assert.deepEqual(faltaParaAprobar(regla, { verdaderoFalso: false, intentos: par, desafios: [] }), ["verdadero-falso"]);
  assert.deepEqual(faltaParaAprobar(regla, { verdaderoFalso: true, intentos: par.slice(0, 1), desafios: [] }), ["casos"]);
  assert.deepEqual(faltaParaAprobar(regla, { verdaderoFalso: false, intentos: [], desafios: [] }), ["verdadero-falso", "casos"]);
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

test("recortarIntentos: los últimos 20 y, si quedó más atrás, el primero aprobado", () => {
  const vf = (dia, aprobado = false, mas = {}) => ({ fecha: `2026-${String(Math.floor(dia / 28) + 1).padStart(2, "0")}-${String((dia % 28) + 1).padStart(2, "0")}T10:00:00.000Z`, puntaje: 0, total: 4, aprueba: 3, aprobado, ...mas });
  const reprobados = (n, desde = 10) => Array.from({ length: n }, (_, i) => vf(desde + i));
  assert.equal(recortarIntentos(reprobados(25)).length, 20);
  assert.deepEqual(recortarIntentos(reprobados(25)), reprobados(25).slice(-20), "sin ninguno aprobado, los últimos");
  const conUno = recortarIntentos([vf(0, true), ...reprobados(25)]);
  assert.deepEqual([conUno.length, conUno[0], conUno.at(-1)], [21, vf(0, true), reprobados(25).at(-1)]);
  // Volver a recortar, de a un intento, no lo pierde ni junta más.
  let lista = [vf(0, true)];
  for (const x of reprobados(60)) lista = recortarIntentos([...lista, x]);
  assert.deepEqual([lista.length, lista.filter((i) => i.aprobado)], [21, [vf(0, true)]]);
  // De dos aprobados queda el primero, aunque el otro siga entre los últimos; y no se repite si está entre los últimos.
  assert.deepEqual(recortarIntentos([vf(0, true), ...reprobados(22), vf(50, true)]).filter((i) => i.aprobado), [vf(0, true), vf(50, true)]);
  assert.equal(recortarIntentos([vf(0, true), ...reprobados(5)]).length, 6);
  // Los parciales no aprueban: no se guardan de más.
  assert.equal(recortarIntentos(Array.from({ length: 25 }, (_, i) => vf(i, false, { parcial: true }))).length, 20);
  // El primero es por fecha. Uno sin fecha legible no le gana a otro, pero solo tampoco se pierde.
  assert.equal(primerAprobado([vf(9, true), vf(3, true), { ...vf(1, true), fecha: "?" }]).fecha, vf(3).fecha);
  assert.equal(recortarIntentos([{ ...vf(1, true), fecha: "?" }, ...reprobados(25)])[0].fecha, "?");
  assert.equal(primerAprobado([null, vf(1)]), undefined);
  // Lo que midió distingue una prueba de otra: queda el primer aprobado de cada una.
  const midio = (niveles, clases) => ({ midio: { niveles, clases, criterios: { "vf-a": 1 } } });
  const otras = [vf(0, true), vf(1, true, midio(false, [1, 2])), vf(2, true, midio(true, [1])), vf(3, true, midio(true, [1, 2]))];
  assert.deepEqual(recortarIntentos([...otras, vf(4, true, midio(true, [1])), ...reprobados(25)]).filter((i) => i.aprobado), otras);
});

test("fechaDeAprobacion: el día en que se completó lo que faltaba; si no se cumple o no se puede saber, null", () => {
  const a = intento("a", "A", "2026-12-01T10:00:00.000Z"), a2 = intento("b", "A2", "2026-12-03T10:00:00.000Z");
  const fecha = (d, r = regla) => fechaDeAprobacion(r, { verdaderoFalso: true, verdaderoFalsoFecha: "2026-11-20T10:00:00.000Z", intentos: [a, a2], ...d });
  assert.equal(fecha({}), a2.fecha);
  assert.equal(fecha({ intentos: [intento("z", "A", "2026-12-09T10:00:00.000Z"), a2, a] }), a2.fecha, "uno más nuevo no la corre");
  assert.equal(fecha({ verdaderoFalsoFecha: "2026-12-20T10:00:00.000Z" }), "2026-12-20T10:00:00.000Z");
  assert.equal(fecha({ intentos: [a] }), null);
  assert.equal(fecha({ verdaderoFalso: false, verdaderoFalsoFecha: undefined }), null);
  assert.equal(fecha({ verdaderoFalsoFecha: undefined }), null, "aprobó, pero no se sabe cuándo");
  assert.equal(fecha({ verdaderoFalsoFecha: "ayer" }), null);
  assert.equal(fecha({ intentos: [] }, { ...regla, pares: [] }), "2026-11-20T10:00:00.000Z");
  assert.equal(fecha({ verdaderoFalso: false }, { ...regla, verdaderoFalso: false }), a2.fecha);
  assert.equal(fecha({}, { ...regla, verdaderoFalso: false, pares: [] }), null, "una regla que no pide nada no aprueba nada");
});

test("una aprobación guardada vale aunque ya no estén los intentos o cambie la regla, pero solo para lo que cubría", () => {
  const d = (aprobadas, mas = {}) => ({ verdaderoFalso: false, intentos: [], desafios: [], aprobadas, ...mas });
  const m = { fecha: "2026-12-03T10:00:00.000Z" };
  assert.deepEqual(faltaParaAprobar(regla, d([m])), []);
  assert.deepEqual(faltaParaAprobar({ ...regla, esenciales: [0, 1, 2] }, d([m])), []);
  assert.deepEqual(aprobadaAntes(regla, d([m])), m);
  assert.deepEqual(faltaParaAprobar(regla, d([])), ["verdadero-falso", "casos"]);
  // Si hoy también la cumple, no hace falta decir nada más.
  const par = [intento("a", "A", "2026-12-01T10:00:00.000Z"), intento("b", "A2", "2026-12-03T10:00:00.000Z")];
  assert.equal(aprobadaAntes(regla, d([m], { verdaderoFalso: true, intentos: par })), undefined);
  // De un tramo de clases: vale para esas o menos, no para más ni para la materia entera.
  const tramo = { ...m, clases: [1, 2, 3] };
  assert.deepEqual(faltaParaAprobar({ ...regla, clases: [1, 2] }, d([tramo])), []);
  assert.equal(faltaParaAprobar({ ...regla, clases: [1, 4] }, d([tramo])).length, 2);
  assert.equal(faltaParaAprobar(regla, d([tramo])).length, 2);
  assert.deepEqual(faltaParaAprobar({ ...regla, clases: [9] }, d([m])), [], "la de la materia entera vale para un tramo");
  assert.equal(aprobadaAntes({ ...regla, clases: [1] }, d([tramo, { fecha: "2026-10-01T00:00:00.000Z" }])).fecha, "2026-10-01T00:00:00.000Z", "la más vieja de las que valen");
});

test("cubriaLoDeHoy: si un intento dice que la evaluación ya cubría lo de hoy", () => {
  const con = (...clases) => ({ ...regla, clases });
  for (const [r, cubre, dice] of [
    [con(1, 2, 3), [1, 2], false], [regla, [1, 2], false], [con(1, 2, 3), [1, 2, 3, 4], true], [con(1, 2, 3), "todo", true], [regla, "todo", true],
    // Uno de antes no lo dice, y lo que no se entiende es como si faltara.
    [regla, undefined, undefined], [regla, ["1"], undefined], [regla, [], undefined],
  ]) assert.equal(cubriaLoDeHoy(r, { cubre }), dice, JSON.stringify(cubre));
  const guardado = { id: "x", caso: "A", fecha: "2026-05-03T00:00:00.000Z", casillas: {}, confianza: [] };
  assert.deepEqual(leerIntento({ ...guardado, cubre: [1, 2] }).cubre, [1, 2]);
  assert.ok(!("cubre" in leerIntento({ ...guardado, cubre: [] })));
});

test("marcasNuevas: la aprobación se guarda una vez, sin moverle la fecha ni ampliarla", () => {
  // La prueba con que se aprobó se mira en el test que sigue.
  const sinPrueba = (...x) => marcasNuevas(...x)?.map(({ prueba, sinCubre, ...m }) => m) ?? null;
  const mayo = (d) => `2026-05-${String(d).padStart(2, "0")}T10:00:00.000Z`;
  const vf = (fecha, mas = {}) => ({ fecha, puntaje: 4, total: 4, aprueba: 3, aprobado: true, ...mas });
  const soloVf = { ...regla, pares: [] }, con = (...clases) => ({ ...soloVf, clases });

  // La evaluación pasa a cubrir más: lo viejo se sigue mostrando, pero no queda guardado como aprobado.
  const viejo = [vf(mayo(3))], primera = sinPrueba(con(1, 2, 3), viejo, [], []);
  assert.deepEqual(primera, [{ fecha: mayo(3), clases: [1, 2, 3] }]);
  for (const r of [con(1, 2, 3, 4), soloVf]) {
    assert.equal(sinPrueba(r, viejo, [], primera), null);
    assert.deepEqual(faltaParaAprobar(r, datosDe(viejo, [], primera)), []);
    assert.deepEqual(aprobadaAntes(r, datosDe(viejo, [], primera)), primera[0], "y dice desde cuándo, porque lo nuevo no está evaluado");
  }
  // Uno nuevo, de cuando ya cubría todo, sí.
  assert.deepEqual(sinPrueba(soloVf, [...viejo, vf(mayo(9), { cubre: "todo" })], [], primera), [{ fecha: mayo(9) }, ...primera]);
  // Los casos, igual: con la prueba nueva y los casos de antes no alcanza.
  const par = (mas = {}) => [{ ...intento("c", "A", mayo(20)), ...mas }, { ...intento("d", "A2", mayo(21)), ...mas }];
  const nuevo = [vf(mayo(9), { cubre: "todo" })];
  assert.equal(sinPrueba(regla, nuevo, par(), primera), null);
  assert.deepEqual(sinPrueba(regla, nuevo, par({ cubre: "todo" }), primera), [{ fecha: mayo(21) }, ...primera]);

  // La regla se afloja: la fecha guardada no se corre hacia atrás.
  const flojo = (id, caso, fecha) => ({ ...intento(id, caso, fecha), casillas: Object.fromEntries(regla.criterios[0].logrado.map((n) => [n, "sí"])) });
  const lista = [flojo("a", "A", mayo(2)), flojo("b", "A2", mayo(3)), ...par()], floja = { ...regla, esenciales: [0] };
  assert.equal(sinPrueba(floja, [vf(mayo(1))], lista, [])[0].fecha, mayo(3), "sin nada guardado, saldría esta");
  assert.deepEqual(sinPrueba(regla, [vf(mayo(1))], lista, []), [{ fecha: mayo(21) }]);
  assert.equal(sinPrueba(floja, [vf(mayo(1))], lista, [{ fecha: mayo(21) }]), null);
  const todo = (x) => ({ ...x, cubre: "todo" });
  assert.equal(sinPrueba(floja, [todo(vf(mayo(1)))], lista.map(todo), [{ fecha: mayo(21) }]), null, "tampoco con intentos que dicen qué cubrían");

  // La prueba nueva, aprobada, no se recorta por haber una vieja: sirve para cuando se completen los casos.
  let muchos = [vf(mayo(1)), vf(mayo(9), { cubre: "todo" })];
  for (let d = 0; d < 25; d++) muchos = recortarIntentos([...muchos, vf(mayo(10), { aprobado: false, cubre: "todo" })]);
  assert.deepEqual([muchos.length, muchos.filter((i) => i.aprobado).map((i) => i.fecha)], [22, [mayo(1), mayo(9)]]);
  assert.deepEqual(sinPrueba(regla, muchos, par({ cubre: "todo" }), primera), [{ fecha: mayo(21) }, ...primera]);
});

test("una aprobación de intentos de antes: sigue valiendo, pero la marca y la página dicen que no se sabe qué cubría", () => {
  // Introducción a la seguridad: hasta diciembre la evaluación cubría las clases 1 a 7 y se aprobaba con 23 de 28. Hoy cubre todo y pide 49 de 60.
  const f = "2026-12-18T10:00:00.000Z", viejo = { fecha: f, puntaje: 24, total: 28, aprueba: 23, aprobado: true };
  const par = [intento("a", "A", "2026-12-17T10:00:00.000Z"), intento("b", "A2", "2026-12-19T10:00:00.000Z")];
  const deHoy = (x) => ({ ...x, cubre: "todo" }), nuevo = deHoy({ fecha: "2026-12-26T10:00:00.000Z", puntaje: 50, total: 60, aprueba: 49, criterios: 15, minimo: 2, aprobado: true });
  const marcas = marcasNuevas(regla, [viejo], par, []);
  assert.deepEqual(marcas, [{ fecha: par[1].fecha, prueba: { fecha: f, puntaje: 24, total: 28, aprueba: 23 }, sinCubre: true }]);
  assert.deepEqual(leerMarcas(JSON.parse(JSON.stringify({ marcas }))), marcas);
  const datos = datosDe([viejo], par, marcas);
  assert.deepEqual(faltaParaAprobar(regla, datos), [], "no se le saca el aprobado");
  assert.deepEqual(aprobadaAntes(regla, datos), marcas[0], "pero lo avisa, aunque hoy cumpla la regla");
  assert.deepEqual(faltaParaAprobar({ ...regla, esenciales: [0, 1, 2] }, datosDe([], [], marcas)), [], "ni al cambiar la regla");
  assert.equal(marcasNuevas(regla, [viejo], par, marcas), null, "una sola vez");

  // Con la prueba de hoy y los casos de antes, sigue sin saberse. Con todo de hoy, se guarda otra y no avisa más.
  assert.equal(marcasNuevas(regla, [viejo, nuevo], par, marcas), null);
  const parDeHoy = [intento("c", "A", "2026-12-27T10:00:00.000Z"), intento("d", "A2", "2026-12-28T10:00:00.000Z")].map(deHoy);
  const despues = marcasNuevas(regla, [viejo, nuevo], [...par, ...parDeHoy], marcas), { aprobado, ...dice } = nuevo;
  const comprobada = { fecha: parDeHoy[1].fecha, prueba: dice };
  assert.deepEqual(despues, [comprobada, ...marcas]);
  assert.equal(aprobadaAntes(regla, datosDe([viejo, nuevo], [...par, ...parDeHoy], despues)), undefined);
  assert.equal(marcasNuevas(regla, [viejo, nuevo], [...par, ...parDeHoy], despues), null);
  assert.deepEqual(aprobadaAntes(regla, datosDe([], [], despues)), comprobada, "sin los intentos, la fecha es la de la comprobada");
  // Quien rinde todo hoy por primera vez no ve ningún aviso.
  assert.ok(!("sinCubre" in marcasNuevas(regla, [nuevo], parDeHoy, [])[0]));

  // La evaluación se amplió a mitad de camino: una parte de cuando cubría menos y otra de hoy no hacen un aprobado de la de hoy.
  const deAntes = (x) => ({ ...x, cubre: [1, 2] });
  for (const [pruebas, lista] of [[[deAntes(viejo)], parDeHoy], [[nuevo], parDeHoy.map(deAntes)], [[viejo], parDeHoy.map(deAntes)], [[deAntes(viejo)], par]]) {
    assert.equal(marcasNuevas(regla, pruebas, lista, []), null);
  }
  // Si la evaluación después cubre solo algunas clases, el tramo sigue aprobado, también con una sinCubre. Una comprobada va antes.
  const deDos = { ...regla, clases: [1, 2] };
  assert.deepEqual([aprobadaEntera(deDos, datos), faltaParaAprobar(deDos, datosDe([], [], marcas))], [marcas[0], []]);
  assert.equal(aprobadaEntera(deDos, { aprobadas: [...marcas, comprobada] }), comprobada);
  // Dos con la misma fecha y otra prueba: queda siempre la misma, así dos dispositivos se ponen de acuerdo.
  const otra = { ...comprobada, prueba: { ...dice, puntaje: 55 } };
  assert.deepEqual(juntarMarcas([comprobada], [otra]), juntarMarcas([otra], [comprobada]));

  // Al juntar no se mezclan: ni la vieja le corre la fecha a la comprobada, ni la comprobada la borra.
  assert.deepEqual(juntarMarcas([comprobada], marcas), despues);
  assert.deepEqual(juntarMarcas(marcas, [comprobada]), despues);
});

test("la marca guarda con qué prueba se aprobó: lo que dice el intento, sin suponer ni volver a calcular", () => {
  const f = "2026-12-18T10:00:00.000Z", soloVf = { ...regla, pares: [] };
  // Pensamiento crítico: 16 de 20 con 5 criterios. Este intento aprobó con un criterio en 0, antes de que se pidieran 2 en cada uno.
  const viejo = { fecha: f, puntaje: 16, total: 20, aprueba: 16, aprobado: true };
  const respuestas = Object.fromEntries(["a", "b", "c", "d", "e"].flatMap((c) => [1, 2, 3, 4].map((n) => [`vf-${c}-0${n}`, c === "e" ? "no-se" : "bien"])));
  const registro = { id: "r", fecha: "2026-12-18T09:59:59.900Z", repaso: false, respuestas };
  assert.deepEqual(faltaParaAprobar(soloVf, datosDe([viejo], [], [])), []);
  const prueba = { fecha: f, puntaje: 16, total: 20, aprueba: 16 };
  assert.deepEqual(marcasNuevas(soloVf, [viejo], [], []), [{ fecha: f, prueba, sinCubre: true }], "sin sus respuestas, no dice los criterios");
  const [marca] = marcasNuevas(soloVf, [viejo], [], [], [registro]);
  assert.deepEqual(marca, { fecha: f, prueba: { ...prueba, criterios: 5 }, sinCubre: true }, "el mínimo no se sabe: falta");
  // Unas respuestas que no son las de ese intento no sirven, y si hay dos iguales no se elige.
  for (const r of [[{ ...registro, repaso: true }], [{ ...registro, fecha: "2026-12-18T09:00:00.000Z" }], [{ ...registro, respuestas: { ...respuestas, "vf-e-01": "bien" } }], [{ ...registro, respuestas: { "vf-a-01": "bien" } }], [registro, { ...registro, id: "s" }]])
    assert.deepEqual(marcasNuevas(soloVf, [viejo], [], [], r)[0].prueba, prueba);

  // Uno nuevo lo dice todo. La marca vuelve igual al leerla y sigue valiendo sin los intentos.
  const nuevo = { ...viejo, criterios: 5, minimo: 2, cubre: "todo" }, { aprobado, ...dice } = nuevo;
  const marcas = marcasNuevas(soloVf, [nuevo], [], []);
  assert.deepEqual(marcas, [{ fecha: f, prueba: dice }]);
  assert.deepEqual(leerMarcas(JSON.parse(JSON.stringify({ marcas }))), marcas);
  assert.deepEqual(faltaParaAprobar(soloVf, datosDe([], [], marcas)), []);
  assert.deepEqual(leerMarcas({ marcas: [{ fecha: f, prueba: { fecha: "?", total: 20 } }, { fecha: f, clases: [1], prueba: { fecha: f, total: "20", minimo: null } }] }), [{ fecha: f }, { fecha: f, clases: [1], prueba: { fecha: f } }]);
  // Sin verdadero o falso no hay prueba que anotar.
  const par = [intento("a", "A", "2026-12-01T10:00:00.000Z"), intento("b", "A2", "2026-12-03T10:00:00.000Z")];
  assert.ok(!("prueba" in marcasNuevas({ ...regla, verdaderoFalso: false }, [nuevo], par, [])[0]));

  // Al juntar, queda la prueba de la más vieja; con la misma fecha, la que dice más, en cualquier orden.
  const masNueva = { fecha: "2026-12-25T10:00:00.000Z", prueba: dice };
  const { sinCubre: _, ...m } = marca;
  for (const x of [[[m], [masNueva]], [[masNueva], [m]], [[m], [{ fecha: f, prueba }]], [[{ fecha: f, prueba }], [m]], [[{ fecha: f }], [m]]]) assert.deepEqual(juntarMarcas(...x), [m]);

  // Recortar conserva el primer aprobado de cada prueba distinta.
  let lista = [viejo, { ...nuevo, fecha: "2026-12-23T10:00:00.000Z" }, { ...nuevo, fecha: "2026-12-24T10:00:00.000Z" }];
  for (let i = 0; i < 25; i++) lista = recortarIntentos([...lista, { ...nuevo, fecha: "2026-12-26T10:00:00.000Z", aprobado: false }]);
  assert.deepEqual(lista.filter((i) => i.aprobado).map((i) => i.fecha.slice(8, 10)), ["18", "23"]);
  assert.equal(lista.length, 22);
});

test("leerMarcas y juntarMarcas: lo que no se entiende no aprueba, y de cada cosa queda la fecha más vieja", () => {
  const f = (n) => `2026-0${n}-01T00:00:00.000Z`;
  for (const x of [null, "x", {}, { marcas: "x" }, { marcas: [null, 3, {}, { fecha: "ayer" }, { fecha: f(1), clases: [] }, { fecha: f(1), clases: "1" }, { fecha: f(1), clases: ["1"] }] }]) assert.deepEqual(leerMarcas(x), []);
  assert.deepEqual(leerMarcas({ marcas: [{ fecha: f(1), clases: [3, 1, 3], otra: 1 }] }), [{ fecha: f(1), clases: [1, 3] }]);
  const a = [{ fecha: f(3) }, { fecha: f(1), clases: [1, 2] }], b = [{ fecha: f(2) }, { fecha: f(4), clases: [1, 2] }, { fecha: f(5), clases: [1] }];
  const junto = [{ fecha: f(2) }, { fecha: f(5), clases: [1] }, { fecha: f(1), clases: [1, 2] }];
  assert.deepEqual(juntarMarcas(a, b), junto);
  assert.deepEqual(juntarMarcas(b, a), junto, "el orden no importa");
  assert.deepEqual(juntarMarcas(junto, a), junto);
});

test("fraccionEvaluacion: cuánto de la regla cumple, para pintar el cuadrado", async () => {
  const { fraccionEvaluacion } = await import("../site/src/lib/aprobacion.ts");
  const a = intento("a", "A", "2026-12-01T10:00:00");
  assert.equal(fraccionEvaluacion(regla, { verdaderoFalso: false, intentos: [], desafios: [] }), 0);
  assert.equal(fraccionEvaluacion(regla, { verdaderoFalso: true, intentos: [], desafios: [] }), 0.5);
  assert.equal(fraccionEvaluacion(regla, { verdaderoFalso: false, intentos: [a], desafios: [] }), 0.25);
  assert.equal(fraccionEvaluacion(regla, { verdaderoFalso: true, intentos: [a, intento("b", "A2", "2026-12-02T10:00:00")], desafios: [] }), 1);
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
