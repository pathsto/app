// El verdadero o falso de una materia y la lista de casillas: sorteo, puntaje y HTML, sin navegador.
import { test } from "node:test";
import assert from "node:assert/strict";
import { criterioDe, reglas, sortear, puntuar, evaluar, erroresDeBanco, erroresDeCobertura, unaDeCadaClase, NO_SE } from "./verdadero-falso.mjs";
import { preguntasSegun } from "./niveles.mjs";
import { prepararLista, unirRuta } from "../site/src/lib/evaluacion.ts";

const banco = ["rec", "jus", "evi", "ses", "dec"].flatMap((c) => Array.from({ length: 10 }, (_, i) => ({ id: `vf-${c}-${String(i + 1).padStart(2, "0")}`, tipo: "opcion", opciones: ["V", "F", "No sé"], correcta: i % 2 })));

test("el criterio es el id sin el número final", () => {
  assert.equal(criterioDe("vf-rec-01"), "vf-rec");
  assert.equal(criterioDe("dice-3"), "dice");
});

test("reglas: 4 por criterio, el 80 % para aprobar y ningún criterio en 0 o menos, si materia.json no dice otra cosa", () => {
  assert.deepEqual(reglas({ archivo: "x.json" }, banco), {
    porCriterio: 4,
    criterios: ["vf-rec", "vf-jus", "vf-evi", "vf-ses", "vf-dec"].map((p) => ({ prefijo: p, nombre: p, clases: [] })),
    total: 20,
    aprueba: 16,
    minimoPorCriterio: 1,
  });
  const r = reglas(
    { archivo: "x.json", por_criterio: 2, aprueba: 7, minimo_por_criterio: 2, criterios: [{ prefijo: "vf-dec", nombre: "Decidir", clases: [3, 4] }, { prefijo: "vf-rec", nombre: "Reconstruir" }] },
    banco,
  );
  assert.deepEqual([r.total, r.aprueba, r.minimoPorCriterio, r.criterios[0], r.criterios[1].clases], [10, 7, 2, { prefijo: "vf-dec", nombre: "Decidir", clases: [3, 4] }, []], "el orden, los nombres y las clases de materia.json primero");
});

test("cada intento sortea 4 afirmaciones de cada criterio, sin repetir, y cambia de un intento a otro", () => {
  const intentos = Array.from({ length: 20 }, () => sortear(banco, 4));
  for (const ids of intentos) {
    assert.equal(ids.length, 20);
    assert.equal(new Set(ids).size, 20);
    for (const c of ["vf-rec", "vf-jus", "vf-evi", "vf-ses", "vf-dec"]) assert.equal(ids.filter((id) => criterioDe(id) === c).length, 4, c);
  }
  assert.ok(new Set(intentos.map((ids) => ids.join())).size > 1, "veinte intentos iguales: no está sorteando");
  // Con un azar fijo, el sorteo es reproducible.
  let x = 0;
  const azar = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  const a = sortear(banco, 4, azar);
  x = 0;
  assert.deepEqual(sortear(banco, 4, azar), a);
});

test("puntaje: +1 por acierto, −1 por error, 0 por «No sé» o sin responder, también por criterio", () => {
  const q = [
    { id: "vf-rec-01", correcta: 0 },
    { id: "vf-rec-02", correcta: 1 },
    { id: "vf-jus-01", correcta: 0 },
    { id: "vf-jus-02", correcta: 1 },
  ];
  const r = puntuar(q, { "vf-rec-01": 0, "vf-rec-02": 1, "vf-jus-01": 1, "vf-jus-02": NO_SE });
  assert.deepEqual(r, { puntaje: 1, aciertos: 2, errores: 1, noSe: 1, porCriterio: { "vf-rec": 2, "vf-jus": -1 } });
  assert.equal(puntuar(q, {}).noSe, 4);
  assert.equal(puntuar(q, { "vf-rec-01": "0" }).aciertos, 1, "la respuesta puede llegar como texto, del value del radio");
});

test("aprueba con 16 de 20: 16 bien y 4 «No sé», o 18 bien y 2 mal; 15 bien y 5 «No sé», o 17 bien y 3 mal, no", () => {
  const q = banco.filter((x) => Number(x.id.slice(-2)) <= 4);
  const respuestas = (bien, noSe) => Object.fromEntries(q.map((x, i) => [x.id, i < bien ? x.correcta : i < bien + noSe ? NO_SE : 1 - x.correcta]));
  const { aprueba } = reglas({}, banco);
  assert.equal(q.length, 20);
  assert.ok(puntuar(q, respuestas(16, 4)).puntaje >= aprueba);
  assert.ok(puntuar(q, respuestas(18, 0)).puntaje >= aprueba);
  assert.ok(puntuar(q, respuestas(15, 5)).puntaje < aprueba);
  assert.ok(puntuar(q, respuestas(17, 0)).puntaje < aprueba);
});

test("aprobar pide el total y el mínimo en cada criterio: 16 bien y un criterio entero en «No sé» no aprueba", () => {
  const q = banco.filter((x) => Number(x.id.slice(-2)) <= 4);
  const r = reglas({}, banco);
  // Las 4 de vf-dec (las últimas) en «No sé» y el resto bien: 16 de 20, pero vf-dec suma 0.
  const escondido = puntuar(q, Object.fromEntries(q.map((x) => [x.id, criterioDe(x.id) === "vf-dec" ? NO_SE : x.correcta])));
  assert.equal(escondido.puntaje, 16);
  assert.deepEqual(evaluar(r, escondido), { aprobado: false, alcanzaTotal: true, flojos: ["vf-dec"] });
  // Las 4 «No sé», una en cada uno de cuatro criterios: 16 de 20 y ninguno flojo.
  const repartido = puntuar(q, Object.fromEntries(q.map((x) => [x.id, x.id.endsWith("-01") && criterioDe(x.id) !== "vf-dec" ? NO_SE : x.correcta])));
  assert.deepEqual(evaluar(r, repartido), { aprobado: true, alcanzaTotal: true, flojos: [] });
  // Sin alcanzar el total tampoco aprueba, aunque ningún criterio quede flojo.
  const corto = puntuar(q, Object.fromEntries(q.map((x) => [x.id, x.id.endsWith("-01") || x.id === "vf-rec-02" ? NO_SE : x.correcta])));
  assert.deepEqual(evaluar(r, corto), { aprobado: false, alcanzaTotal: false, flojos: [] });
  // El mínimo es configurable: con 4, un criterio con 3 de 4 queda flojo; un criterio que no salió en el intento suma 0.
  const r4 = reglas({ minimo_por_criterio: 4 }, banco);
  assert.deepEqual(evaluar(r4, repartido).flojos, ["vf-rec", "vf-jus", "vf-evi", "vf-ses"]);
  assert.deepEqual(evaluar(r, { puntaje: 20, porCriterio: { "vf-rec": 4 } }).flojos, ["vf-jus", "vf-evi", "vf-ses", "vf-dec"]);
});

test("erroresDeBanco: el mínimo por criterio no puede superar lo que sortea cada criterio", () => {
  assert.deepEqual(erroresDeBanco({ preguntas: banco }, { minimo_por_criterio: 4 }), []);
  assert.match(erroresDeBanco({ preguntas: banco }, { minimo_por_criterio: 5 }).join("\n"), /pide al menos 5 en cada criterio, y cada intento sortea 4/);
  assert.match(erroresDeBanco({ preguntas: banco }, { minimo_por_criterio: -5 }).join("\n"), /no puede sumar menos de −4/);
});

test("erroresDeBanco: el banco de 50 es válido; uno corto para el sorteo, no", () => {
  assert.deepEqual(erroresDeBanco({ preguntas: banco }, {}), []);
  assert.match(erroresDeBanco({ preguntas: banco.slice(0, 13) }, {}).join("\n"), /el criterio vf-jus tiene 3 afirmación\(es\), y cada intento sortea 4/);
});

test("prepararLista: casillas habilitadas y numeradas, encabezados más chicos y links relativos reescritos", () => {
  const html = [
    "<h1>Lista</h1>",
    "<p>Como el <a href=\"examinador.md\">examinador</a> y la <a href=\"../materia.json\">materia</a>; ver <a href=\"https://x.org\">x</a>.</p>",
    "<h2>1. Criterio</h2>",
    "<ul>",
    "<li><input disabled=\"\" type=\"checkbox\"> Escribí la <strong>conclusión</strong>.</li>",
    "<li><input checked=\"\" disabled=\"\" type=\"checkbox\"> Otra</li>",
    "<li>Una línea sin casilla</li>",
    "</ul>",
  ].join("\n");
  const r = prepararLista(html, (href) => (href === "examinador.md" ? "#examinador" : href.endsWith(".json") ? `https://github.com/o/r/blob/HEAD/${unirRuta("materias/m/evaluacion", href)}` : null));
  assert.equal(r.casillas, 2);
  assert.doesNotMatch(r.html, /<h1/);
  assert.match(r.html, /<h4>1\. Criterio<\/h4>/);
  assert.match(r.html, /<li class="gufa-casilla"><label><input type="checkbox" data-casilla="0"> <span>Escribí la <strong>conclusión<\/strong>\.<\/span><\/label><\/li>/);
  assert.match(r.html, /data-casilla="1"/);
  assert.doesNotMatch(r.html, /disabled|checked/, "las casillas arrancan vacías y habilitadas: lo marcado lo guarda el navegador");
  assert.match(r.html, /<li>Una línea sin casilla<\/li>/);
  assert.match(r.html, /href="#examinador"/);
  assert.match(r.html, /href="https:\/\/github\.com\/o\/r\/blob\/HEAD\/materias\/m\/materia\.json"/);
  assert.match(r.html, /href="https:\/\/x\.org"/);
});

test("unirRuta resuelve ./ y ../", () => {
  assert.equal(unirRuta("materias/m/evaluacion", "../materia.json"), "materias/m/materia.json");
  assert.equal(unirRuta("materias/m/evaluacion", "./lista.md#uno"), "materias/m/evaluacion/lista.md");
});

// --- Los niveles y las clases (docs/formato.md)

const preguntas = (xs) => xs.map(([id, clase, nivel]) => ({ id, tipo: "opcion", opciones: ["V", "F", "N"], correcta: 0, ...(clase ? { clase } : {}), ...(nivel ? { nivel } : {}) }));
const CLASES = [{ numero: 1, nivel: "esencial", carpeta: "01" }, { numero: 2, nivel: "esencial", carpeta: "02" }, { numero: 3, nivel: "profundizar", carpeta: "03" }];
const UNO = preguntas([["vf-a-01", 1], ["vf-a-02", 1], ["vf-a-03", 1], ["vf-a-04", 2], ["vf-a-05", 3], ["vf-a-06", 2, "profundizar"]]);
const VF = { criterios: [{ prefijo: "vf-a", nombre: "A", clases: [1, 2, 3] }] };
const cobertura = (banco, { vf = VF, clases = CLASES, evaluacion } = {}) => erroresDeCobertura(banco, vf, { clases, evaluacion });
/** Todas las formas de ordenar una lista. */
const ordenes = (xs) => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => ordenes([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));

test("apagados, la prueba es la de siempre: todas las preguntas, sin nivel ni clase, y el mismo sorteo", () => {
  assert.deepEqual(preguntasSegun(UNO, false, CLASES), UNO.map(({ nivel: _, clase: _c, ...q }) => q));
  const sin = preguntasSegun(UNO, false, CLASES).slice(0, 5);
  for (const orden of ordenes(sin)) assert.deepEqual(unaDeCadaClase(orden, 4), orden.slice(0, 4));
});

test("prendidos, entran solo las de una clase esencial; de una que no dice su clase no se supone nada", () => {
  assert.deepEqual(preguntasSegun([...UNO, ...preguntas([["vf-a-07"], ["vf-a-08", undefined, "esencial"], ["vf-a-09", 3, "esencial"]])], true, CLASES).map((q) => q.id), ["vf-a-01", "vf-a-02", "vf-a-03", "vf-a-04"]);
  // Un tramo todo para profundizar pregunta por todas sus clases.
  assert.deepEqual(preguntasSegun(UNO, true, CLASES.map((c) => ({ ...c, nivel: "profundizar" }))).map((q) => q.clase), [1, 1, 1, 2, 3]);
  // Y uno sin niveles, también.
  assert.deepEqual(preguntasSegun(UNO, true, CLASES.map(({ nivel: _, ...c }) => c)).map((q) => q.clase), [1, 1, 1, 2, 3]);
});

test("salga lo que salga, un intento pregunta por todas las clases esenciales", () => {
  // Cuatro clases y cuatro preguntas por intento, con una clase que tiene una sola: cada orden posible trae las cuatro.
  const banco = preguntas([["vf-a-01", 1], ["vf-a-02", 1], ["vf-a-03", 1], ["vf-a-04", 2], ["vf-a-05", 3], ["vf-a-06", 4], ["vf-a-07", 4]]);
  for (const orden of ordenes(banco)) {
    const elegidas = unaDeCadaClase(orden, 4);
    assert.deepEqual([elegidas.length, new Set(elegidas.map((q) => q.clase)).size], [4, 4]);
  }
  for (let i = 0; i < 200; i++) assert.equal(new Set(sortear(banco, 4).map((id) => banco.find((q) => q.id === id).clase)).size, 4);
});

test("la cobertura: cuatro esenciales por criterio y todas las clases esenciales, o dice por qué no", () => {
  assert.deepEqual(cobertura(UNO), []);
  const falla = (banco, dice, opciones) => { const e = cobertura(banco, opciones); assert.equal(e.length, 1, e.join("\n")); assert.match(e[0], dice); };
  falla(UNO.slice(1), /^el criterio vf-a tiene 3 pregunta\(s\) esencial\(es\), y cada intento sortea 4\./);
  falla([...UNO.filter((q) => q.clase !== 2), ...preguntas([["vf-a-07", 1]])], /^ninguna pregunta es de estas clases esenciales: 2$/);
  // Una clase esencial que solo tiene preguntas para profundizar tampoco queda cubierta.
  falla([...UNO.filter((q) => q.id !== "vf-a-04"), ...preguntas([["vf-a-07", 1]])], /clases esenciales: 2$/);
  falla([...UNO, ...preguntas([["vf-a-07"]])], /^en el criterio vf-a falta "clase", el número de la clase que pregunta, en vf-a-07$/);
  falla([...UNO, ...preguntas([["vf-a-07", 9]])], /vf-a-07 dice que es de la clase 9, que el criterio vf-a no nombra/);
  falla([...UNO, ...preguntas([["vf-a-07", 9]])], /vf-a-07 dice que es de la clase 9, que no está en el plan/, { vf: { criterios: [{ prefijo: "vf-a", nombre: "A" }] } });
  falla([...UNO, ...preguntas([["vf-a-07", 3, "esencial"]])], /vf-a-07 dice\(n\) "nivel": "esencial" y son de clases para profundizar \(3\)/);
  const cinco = [1, 2, 3, 4, 5].map((numero) => ({ numero, nivel: "esencial", carpeta: `0${numero}` }));
  falla(preguntas([1, 2, 3, 4, 5].map((n) => [`vf-a-0${n}`, n])), /pregunta por 5 clases esenciales \(1, 2, 3, 4, 5\), y cada intento sortea 4: alguna queda afuera/, { vf: { criterios: [{ prefijo: "vf-a", nombre: "A" }] }, clases: cinco });
  // Las que la evaluación no cubre no se piden: las que no nombra y las que no están publicadas.
  assert.deepEqual(cobertura(UNO, { clases: [...CLASES, { numero: 4, nivel: "esencial" }] }), []);
  const cuatro = [...CLASES, { numero: 4, nivel: "esencial", carpeta: "04" }];
  assert.deepEqual(cobertura(UNO, { clases: cuatro, evaluacion: { clases: [1, 2, 3] } }), []);
  falla(UNO, /clases esenciales: 4$/, { clases: cuatro });
  // Una esencial sin publicar que un criterio nombra sí se pide, aunque la evaluación no diga qué clases cubre.
  falla(UNO, /clases esenciales: 4$/, { clases: [...CLASES, { numero: 4, nivel: "esencial" }], vf: { criterios: [{ prefijo: "vf-a", nombre: "A", clases: [1, 2, 3, 4] }] } });
});

test("la prueba no pregunta por una clase que la evaluación dice no cubrir", () => {
  const clases = [1, 2, 3].map((numero) => ({ numero, nivel: "esencial", carpeta: `0${numero}` })), banco = preguntas([["vf-a-01", 1], ["vf-a-02", 1], ["vf-a-03", 2], ["vf-a-04", 3]]);
  assert.deepEqual(cobertura(banco, { clases, evaluacion: { clases: [1, 2] } }), ['la evaluación dice en "clases" que cubre 1, 2, y la prueba puede preguntar por 3 (vf-a-04): sumá la clase a "clases", o sacá esas preguntas']);
  for (const evaluacion of [{ clases: [1, 2, 3] }, {}, undefined]) assert.deepEqual(cobertura(banco, { clases, evaluacion }), []);
  // Si es para profundizar no entra en la prueba, y no molesta.
  assert.deepEqual(cobertura([...banco.slice(0, 3), ...preguntas([["vf-a-04", 3, "profundizar"], ["vf-a-05", 2]])], { clases, evaluacion: { clases: [1, 2] }, vf: { criterios: [{ prefijo: "vf-a", nombre: "A" }] } }), []);
});
