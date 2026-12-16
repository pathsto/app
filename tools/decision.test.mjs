// La decisión antes de leer: cuál pregunta de la clase se elige y qué errores ve quien la declara en clase.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { elegirDecision, erroresDeDecision, PREFIJO, LARGO_MAXIMO } from "./decision.mjs";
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

test("sin el campo, es la primera pregunta de opción del primer chequeo después de una lectura", () => {
  const d = elegirDecision({ pasos }, preguntasDe);
  assert.equal(d.paso.id, "chequeo");
  assert.equal(d.pregunta.id, "primera");
  assert.equal(d.i, 3);
});

test("un chequeo antes de la lectura no cuenta: no vuelve después de leer", () => {
  assert.notEqual(elegirDecision({ pasos }, preguntasDe).paso.id, "previo");
});

test("sin lectura, o sin chequeo después de leer, o sin preguntas de opción, la clase arranca sin decisión", () => {
  assert.equal(elegirDecision({ pasos: pasos.filter((p) => p.tipo !== "lectura") }, preguntasDe), null);
  assert.equal(elegirDecision({ pasos: pasos.slice(0, 3) }, preguntasDe), null);
  assert.equal(elegirDecision({ pasos: pasos.slice(0, 4) }, () => [{ id: "abierta", tipo: "abierta" }]), null);
  assert.equal(elegirDecision({ pasos: pasos.slice(0, 4) }, () => null), null);
  assert.equal(elegirDecision({}, preguntasDe), null);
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
