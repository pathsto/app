// Mi avance: las decisiones antes de leer cruzadas con el chequeo, y la última clase tocada (site/src/lib/decisiones.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { decisionesTomadas, ultimaClase, comparar, bienDespues, NO_SE } from "../site/src/lib/decisiones.ts";

const decision = (clase, pregunta) => ({ ambito: "c", clase, id: `antes-${pregunta}`, pregunta, enunciado: "¿?", opciones: ["a", "b", "c"], paso: 4, titulo: clase, materia: "m", href: `/${clase}/` });
const catalogo = [decision("m/01", "p1"), decision("m/02", "p2"), decision("m/03", "p3"), decision("m/04", "p4")];

test("solo las decisiones tomadas; primero las que falta comparar, en el orden del plan", () => {
  const guardado = {
    "m/01": { "antes-p1": { respuesta: "1", correcta: null }, p1: { respuesta: "1", correcta: true } },
    "m/02": { otra: { respuesta: "0", correcta: true } },
    "m/03": { "antes-p3": { respuesta: "2", correcta: null } },
    "m/04": { "antes-p4": { respuesta: "0", correcta: null } },
  };
  const tomadas = decisionesTomadas(catalogo, (_, clase) => guardado[clase] ?? null);
  assert.deepEqual(tomadas.map((d) => d.clase), ["m/03", "m/04", "m/01"]);
  assert.equal(tomadas[0].elegida, "2");
  assert.equal(tomadas[0].despues, undefined);
  assert.deepEqual(tomadas[2].despues, { respuesta: "1", correcta: true });
});

test("una elección que no es una de las opciones no cuenta", () => {
  const guardado = { "m/01": { "antes-p1": { respuesta: "7", correcta: null } }, "m/02": { "antes-p2": { respuesta: 1, correcta: null } } };
  assert.deepEqual(decisionesTomadas(catalogo, (_, clase) => guardado[clase] ?? null), []);
  assert.deepEqual(decisionesTomadas(catalogo, () => null), []);
});

test("«Todavía no sé» cuenta como decisión tomada, para comparar después", () => {
  const guardado = { "m/01": { "antes-p1": { respuesta: NO_SE, correcta: null } }, "m/02": { "antes-p2": { respuesta: NO_SE, correcta: null }, p2: { respuesta: "2", correcta: true } } };
  const tomadas = decisionesTomadas(catalogo, (_, clase) => guardado[clase] ?? null);
  assert.deepEqual(tomadas.map((d) => [d.clase, d.elegida]), [["m/01", NO_SE], ["m/02", NO_SE]]);
  assert.equal(tomadas[0].despues, undefined, "sin responder en el chequeo, queda para comparar");
});

test("«Todavía no sé» se compara como «no sabías», nunca como acierto ni error de antes", () => {
  assert.equal(comparar(NO_SE, "1", 1), "noSabiaBien");
  assert.equal(comparar(NO_SE, "0", "1"), "noSabiaMal");
  assert.equal(comparar(NO_SE, undefined, 1), "noSabiaMal");
  assert.ok(bienDespues("noSabiaBien") && bienDespues("malBien") && bienDespues("bienBien"));
  assert.ok(!bienDespues("noSabiaMal") && !bienDespues("bienMal"));
});

test("la última clase es la de la fecha más nueva; sin fechas, ninguna", () => {
  assert.equal(ultimaClase([["c m/01", "2026-12-01T10:00:00Z"], ["c m/02", "2026-12-03T09:00:00Z"], ["c m/03", null]]), "c m/02");
  assert.equal(ultimaClase([["c m/01", null]]), null);
  assert.equal(ultimaClase([]), null);
});

test("comparar dice si lo de antes era la correcta, no solo si coincide con lo de después", async () => {
  const { comparar } = await import("../site/src/lib/decisiones.ts");
  assert.equal(comparar("1", "1", 1), "bienBien");
  assert.equal(comparar("1", "0", "1"), "bienMal");
  assert.equal(comparar("0", "1", 1), "malBien");
  assert.equal(comparar("0", "0", 1), "malIgual", "las dos iguales y mal no es un acierto");
  assert.equal(comparar("0", "2", 1), "malOtra");
});
