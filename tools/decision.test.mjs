// La decisión antes de leer: cuál pregunta de la clase se elige y qué errores ve quien la declara en clase.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { elegirDecision, erroresDeDecision, reusosEnPrueba, quitarRotulo, posicionDeDecision, PREFIJO, LARGO_MAXIMO } from "./decision.mjs";
import { validarContenido } from "./validar.mjs";

const tools = dirname(fileURLToPath(import.meta.url));
process.env.BASES = join(tools, "ejemplo-base");
const clase1 = "materias/contar/clases/01-contar-renglones";

const chequeo = [
  { id: "abierta", tipo: "abierta" },
  { id: "primera", tipo: "opcion", opciones: ["a", "b"], correcta: 1 },
  { id: "segunda", tipo: "opcion", opciones: ["c", "d"], correcta: 0 },
];
const previo = [{ id: "previa-opcion", tipo: "opcion", opciones: ["x", "y"], correcta: 0 }];
const archivos = { "previo.json": previo, "chequeo.json": chequeo, "otro.json": [{ id: "otra", tipo: "opcion", opciones: ["e", "f"] }] };
const preguntasDe = (a) => archivos[a] ?? null;
const pasos = [
  { id: "previo", tipo: "autoevaluacion", archivo: "previo.json" },
  { id: "lectura", tipo: "lectura", archivo: "lectura.md" },
  { id: "practica", tipo: "practica" },
  { id: "chequeo", tipo: "autoevaluacion", archivo: "chequeo.json" },
  { id: "otro", tipo: "autoevaluacion", archivo: "otro.json" },
];

test("sin el campo, la clase no tiene decisión: no hay regla automática", () => {
  assert.equal(elegirDecision({ pasos }, preguntasDe), null);
  assert.deepEqual(erroresDeDecision({ pasos }, preguntasDe), []);
  assert.equal(elegirDecision({}, preguntasDe), null);
});

test("declarada pero sin poder leer sus preguntas, o con una pregunta sin opciones, no hay decisión", () => {
  assert.equal(elegirDecision({ pasos, decision: { paso: "chequeo", pregunta: "primera" } }, () => null), null);
  assert.equal(elegirDecision({ pasos, decision: { paso: "chequeo", pregunta: "abierta" } }, preguntasDe), null);
});

test("con false, la clase arranca sin decisión aunque tenga un chequeo", () => {
  assert.equal(elegirDecision({ pasos, decision: false }, preguntasDe), null);
  assert.deepEqual(erroresDeDecision({ pasos, decision: false }, preguntasDe), []);
});

test("declarada, es esa pregunta de ese paso", () => {
  const d = elegirDecision({ pasos, decision: { paso: "chequeo", pregunta: "segunda" } }, preguntasDe);
  assert.equal(d.pregunta.id, "segunda");
  assert.equal(elegirDecision({ pasos, decision: { paso: "otro", pregunta: "otra" } }, preguntasDe).i, 4);
  assert.deepEqual(erroresDeDecision({ pasos, decision: { paso: "chequeo", pregunta: "segunda" } }, preguntasDe), []);
});

test("declarada mal, no hay decisión y el validador dice por qué", () => {
  const casos = [
    [{ paso: "nada", pregunta: "primera" }, /no está en la clase/],
    [{ paso: "practica", pregunta: "primera" }, /tiene que ser una autoevaluación/],
    [{ paso: "chequeo", pregunta: "nada" }, /no está en chequeo.json/],
    [{ paso: "chequeo", pregunta: "abierta" }, /tiene que ser de opción/],
    [{ paso: "previo", pregunta: "previa-opcion" }, /no viene después de ninguna lectura/],
  ];
  for (const [decision, error] of casos) {
    const errores = erroresDeDecision({ pasos, decision }, preguntasDe);
    assert.equal(errores.length, 1, JSON.stringify(decision));
    assert.match(errores[0], error);
    if (!/lectura/.test(errores[0])) assert.equal(elegirDecision({ pasos, decision }, preguntasDe), null);
  }
});

test("el id de la pregunta tiene que dejar lugar al prefijo con que se guarda", () => {
  assert.equal(PREFIJO.length + LARGO_MAXIMO, 64);
  const largo = "p".repeat(LARGO_MAXIMO + 1);
  const errores = erroresDeDecision({ pasos, decision: { paso: "chequeo", pregunta: largo } }, () => [{ id: largo, tipo: "opcion", opciones: ["a"] }]);
  assert.match(errores[0], /caracteres/);
});

test("el validador revisa la decisión de clase.json contra los archivos de la clase", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-"));
  cpSync(join(tools, "ejemplo"), dir, { recursive: true });
  const p = join(dir, clase1, "clase.json");
  const original = JSON.parse(readFileSync(p, "utf8"));
  const con = (decision) => {
    writeFileSync(p, JSON.stringify({ ...original, decision }));
    return validarContenido(dir).errores;
  };
  try {
    assert.deepEqual(con({ paso: "autoevaluacion", pregunta: "opcion-dos" }), []);
    assert.deepEqual(con(false), []);
    assert.ok(con({ paso: "autoevaluacion", pregunta: "abierta" }).some((e) => /de opción/.test(e)));
    assert.ok(con({ paso: "lectura", pregunta: "opcion-uno" }).some((e) => /autoevaluación/.test(e)));
    assert.ok(con({ paso: "autoevaluacion" }).length > 0, "el esquema pide paso y pregunta");
    assert.ok(con("sí").length > 0, "el esquema solo acepta false o un objeto");
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("como titular, el enunciado va sin el rótulo «Caso ficticio.» del principio", () => {
  assert.equal(quitarRotulo("Caso ficticio. Una ferretería pierde la lista de precios. ¿Qué se perdió?"), "Una ferretería pierde la lista de precios. ¿Qué se perdió?");
  assert.equal(quitarRotulo("**Caso ficticio:** Un taller…"), "Un taller…");
  assert.equal(quitarRotulo("Fictional case. A hardware store…"), "A hardware store…");
  assert.equal(quitarRotulo("¿Qué cuenta `wc -l`?"), "¿Qué cuenta `wc -l`?");
  assert.equal(quitarRotulo("En un caso ficticio. ¿Qué pasa?"), "En un caso ficticio. ¿Qué pasa?", "solo al principio");
});

test("la Prueba de la materia no puede repetir la pregunta de una decisión", () => {
  const pregunta = { id: "c1-2", enunciado: "Caso ficticio. Se borró la lista de precios del taller y hay una copia en papel. ¿Cuál es el activo principal?" };
  const banco = [
    { id: "vf-1", enunciado: "Otra cosa que no tiene nada que ver con la decisión de esta clase." },
    { id: "c1-2", enunciado: "Distinto texto, mismo id." },
    { id: "vf-2", enunciado: "se borró la lista de precios del taller y hay una copia en papel ¿cuál es el activo principal" },
    { id: "vf-3", enunciado: "Se borró la lista de precios del taller y hay una copia en papel. ¿Cuál es el activo principal? El cartel." },
    { id: "vf-4", enunciado: "La lista de precios." },
  ];
  assert.deepEqual(reusosEnPrueba(pregunta, banco).map((q) => q.id), ["c1-2", "vf-2", "vf-3"]);
  assert.deepEqual(reusosEnPrueba(pregunta, []), []);
});

test("el validador avisa si la Prueba de la materia trae la pregunta de la decisión", () => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-"));
  cpSync(join(tools, "ejemplo-base"), dir, { recursive: true });
  const materia = join(dir, "materias/leer");
  const p = join(materia, "clases/01-leer-un-aviso/clase.json");
  writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p, "utf8")), decision: { paso: "autoevaluacion", pregunta: "opcion-uno" } }));
  try {
    assert.deepEqual(validarContenido(dir).errores, [], "la decisión sola es válida");
    const vf = join(materia, "evaluacion/verdadero-falso.json");
    const banco = JSON.parse(readFileSync(vf, "utf8"));
    banco.preguntas[0].enunciado = "¿El aviso dice por qué se cayó el servicio?";
    writeFileSync(vf, JSON.stringify(banco));
    const errores = validarContenido(dir).errores;
    assert.equal(errores.length, 1, errores.join("\n"));
    assert.match(errores[0], /vf-dice-01 repite la pregunta opcion-uno.*antes de leer/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("la decisión va después de la pregunta previa y del repaso, antes de la apertura o de la primera lectura", () => {
  const tipos = (...t) => t.map((tipo, i) => ({ id: `p${i}`, tipo }));
  assert.equal(posicionDeDecision(tipos("pregunta_previa", "autoevaluacion", "recurso", "lectura", "autoevaluacion")), 2);
  assert.equal(posicionDeDecision(tipos("pregunta_previa", "lectura", "autoevaluacion")), 1);
  assert.equal(posicionDeDecision(tipos("lectura", "autoevaluacion")), 0);
  assert.equal(posicionDeDecision(tipos("autoevaluacion", "pregunta_previa", "lectura")), 2);
  assert.equal(posicionDeDecision(tipos("pregunta_previa")), 1);
  assert.equal(posicionDeDecision(pasos), 1, "el ejemplo de arriba: después del repaso, antes de la lectura");
});
