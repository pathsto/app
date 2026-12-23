// Por dónde seguir en un atajo (site/src/lib/lugar.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerLugar, porDondeSeguir } from "../site/src/lib/lugar.ts";

const orden = [{ id: "contar/01" }, { id: "contar/02" }, { id: "cierre/01" }];
const leidas = (...ids) => (id) => ids.includes(id);

test("se sigue en la sección donde quedó mientras esa parte no esté leída", () => {
  const lugar = { id: "contar/02", seccion: "practica" };
  assert.deepEqual(porDondeSeguir(orden, leidas(), lugar), lugar);
  assert.deepEqual(porDondeSeguir(orden, leidas("contar/01"), lugar), lugar);
  assert.deepEqual(porDondeSeguir(orden, leidas("contar/02"), lugar), { id: "contar/01", seccion: "lectura" });
});

test("sin lugar, o con uno que ya no está en el plan, la primera sin leer; con todo leído, nada", () => {
  assert.deepEqual(porDondeSeguir(orden, leidas("contar/01"), null), { id: "contar/02", seccion: "lectura" });
  assert.deepEqual(porDondeSeguir(orden, leidas(), { id: "otra/01", seccion: "memoria" }), { id: "contar/01", seccion: "lectura" });
  assert.equal(porDondeSeguir(orden, () => true, { id: "contar/01", seccion: "memoria" }), null);
});

test("lo guardado roto o con otra forma no rompe el plan", () => {
  for (const x of [null, "", "{", "3", "[]", '{"id":1,"seccion":"lectura"}', '{"id":"contar/01","seccion":"otra"}']) assert.equal(leerLugar(x), null);
  assert.deepEqual(leerLugar('{"id":"contar/01","seccion":"solucion","x":1}'), { id: "contar/01", seccion: "solucion" });
});
