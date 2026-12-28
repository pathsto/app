// Qué midió cada intento (site/src/lib/medida.ts, docs/evaluacion.md): si fue con niveles, qué clases y qué revisión de cada criterio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { idConMedida, leerMedida, medidaDeIntento, medidaDeLista, medidaDePrueba, queMidio, textoDeMedida } from "../site/src/lib/medida.ts";
import { idConConsigna, idConVersion } from "../site/src/lib/versiones.ts";
import { leerMarcas } from "../site/src/lib/aprobacion.ts";

const HOY = { posiciones: { versiones: [{ version: "2" }] } };
const E = "esencial", P = "profundizar";
const clases = [E, E, P, E].map((nivel, i) => ({ numero: i + 1, nivel }));
const banco = [["vf-a-01", 1], ["vf-a-02", 2], ["vf-a-03", 3], ["vf-b-01", 4], ["vf-b-02", 4, P]].map(([id, clase, nivel]) => ({ id, clase, ...(nivel ? { nivel } : {}) }));
const vf = { criterios: [{ prefijo: "vf-a", nombre: "A", clases: [1, 2, 3] }, { prefijo: "vf-b", nombre: "B", clases: [3, 4], revision: 2 }] };

test("la prueba: las clases que pueden tocar, con niveles y sin ellos, y la revisión de cada criterio", () => {
  assert.deepEqual(medidaDePrueba(vf, banco, clases, true), { niveles: true, criterios: { "vf-a": { clases: [1, 2], revision: 1 }, "vf-b": { clases: [4], revision: 2 } } });
  assert.deepEqual(medidaDePrueba(vf, banco, clases, false).criterios["vf-a"], { clases: [1, 2, 3], revision: 1 });
  // Si una pregunta no dice su clase, las que nombra el criterio. Si tampoco las nombra, no se sabe.
  const sinClase = banco.map(({ clase: _, ...q }) => q);
  assert.deepEqual(medidaDePrueba(vf, sinClase, clases, false).criterios["vf-b"], { clases: [3, 4], revision: 2 });
  assert.deepEqual(medidaDePrueba({}, sinClase, clases, false).criterios["vf-b"], { revision: 1 });
});

test("un intento parcial dice solo lo suyo, y sin las clases de algún criterio no dice clases", () => {
  const p = medidaDePrueba(vf, banco, clases, true);
  assert.deepEqual(medidaDeIntento(p, ["vf-a", "vf-b"]), { niveles: true, clases: [1, 2, 4], criterios: { "vf-a": 1, "vf-b": 2 } });
  assert.deepEqual(medidaDeIntento(p, ["vf-b"]), { niveles: true, clases: [4], criterios: { "vf-b": 2 } });
  assert.deepEqual(medidaDeIntento({ niveles: false, criterios: { a: { clases: [1], revision: 1 }, b: { revision: 1 } } }, ["a", "b"]), { niveles: false, criterios: { a: 1, b: 1 } });
  assert.deepEqual(medidaDeIntento(p, ["vf-a", "vf-z"]), { niveles: true, criterios: { "vf-a": 1 } }, "de un criterio que no está no se sabe qué clases medía");
});

test("la lista: lo que cubre, sin lo de profundizar solo con niveles, y la misma clase con otra revisión se distingue", () => {
  const ev = { clases: [2, 3, 4], lista_revisiones: { 3: 2 } };
  assert.deepEqual(medidaDeLista(ev, 3, clases, true), { niveles: true, clases: [2, 4], criterios: { 1: 1, 2: 1, 3: 2 } });
  assert.deepEqual(medidaDeLista(ev, 3, clases, false).clases, [2, 3, 4]);
  assert.deepEqual(medidaDeLista({}, 1, clases, false), { niveles: false, clases: [1, 2, 3, 4], criterios: { 1: 1 } });
  assert.notEqual(textoDeMedida(medidaDeLista(ev, 3, clases, true)), textoDeMedida(medidaDeLista({ clases: ev.clases }, 3, clases, true)));
});

test("en el id va y vuelve igual, solo y con la huella del caso y la versión", () => {
  for (const m of [
    { niveles: true, clases: [5, 14, 15], criterios: { 1: 1, 2: 1, 3: 2 } },
    { niveles: false, clases: [1, 2, 3, 7, 9, 10], criterios: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, i + 1])) },
    { niveles: false, criterios: { 1: 1 } },
  ]) {
    const id = idConMedida("abc-123", textoDeMedida(m));
    for (const x of [id, idConConsigna(id, "0123abcd"), idConVersion(id, HOY), idConVersion(idConConsigna(id, "0123abcd"), HOY)]) assert.deepEqual(queMidio({ id: x }), m, x);
  }
  assert.equal(textoDeMedida({ niveles: true, clases: [5, 14, 15], criterios: { 1: 1, 2: 1, 3: 2 } }), "s5.14-15r1.1.2");
  assert.equal(idConMedida("abc", undefined), "abc");
});

test("sin marca es sin dato: no se deduce de la fecha, de la versión ni de lo que cubría", () => {
  for (const i of [{}, { id: "abc" }, { id: "abc~c0123abcd~v2", fecha: "2030-01-01T00:00:00.000Z", cubre: [1, 2], version: "2" }, { id: "x~ms1r1~otra" }, { id: "x~ms1" }, { id: "x~m1r1" }, { id: 3 }, { midio: null }, { midio: { niveles: "si", criterios: {} } }, { midio: { niveles: true } }, { midio: { niveles: true, clases: ["1"], criterios: {} } }]) assert.equal(queMidio(i), undefined, JSON.stringify(i));
  assert.deepEqual(leerMedida({ niveles: true, clases: [2, 1], criterios: { a: 1 }, otra: 1 }), { niveles: true, clases: [1, 2], criterios: { a: 1 } });
});

test("la marca de la evaluación aprobada se queda con lo que midió la prueba", () => {
  const midio = { niveles: true, clases: [1], criterios: { "vf-a": 2 } }, intento = { fecha: "2026-12-01T00:00:00.000Z", puntaje: 4, total: 4, aprobado: true, aprueba: 3, criterios: 1, minimo: 1, cubre: [1] };
  assert.deepEqual(leerMarcas({ marcas: [{ fecha: intento.fecha, clases: [1], prueba: { ...intento, midio } }] })[0].prueba.midio, midio);
  assert.ok(!("midio" in leerMarcas({ marcas: [{ fecha: intento.fecha, clases: [1], prueba: intento }] })[0].prueba));
});
