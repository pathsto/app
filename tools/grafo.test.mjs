// Grafo de correlatividades (site/src/lib/grafo.ts) sobre la carrera real y sobre casos chicos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { calcularGrafo, cortar, esFinal, MEDIDAS } from "../site/src/lib/grafo.ts";
import { carreras } from "./carrera.mjs";
import { rutaPlan, normalizarPlan } from "./formato.mjs";

const rutaCarrera = rutaPlan(carreras()[0].dir);
const hayCarrera = existsSync(rutaCarrera);
const real = hayCarrera ? normalizarPlan(JSON.parse(readFileSync(rutaCarrera, "utf8"))) : null;

const chica = {
  id: "c",
  titulo: "Chica",
  version: "0.1.0",
  materias: [
    { id: "a", titulo: "A", bloque: "Uno", paso: 1, requiere: [] },
    { id: "b", titulo: "B", bloque: "Uno", paso: 1, requiere: [], junto_con: "c" },
    { id: "c", titulo: "C", bloque: "Dos", paso: 2, requiere: ["a"], junto_con: "b" },
    { id: "d", titulo: "D", bloque: "Dos", paso: 3, requiere: ["a", "c"] },
    { id: "fin", titulo: "Final", bloque: "Cierre", paso: 4, requiere: ["a", "b", "c", "d"] },
  ],
};

test("cada materia de la carrera es un nodo, una sola vez", { skip: !hayCarrera && "falta la carrera" }, () => {
  const g = calcularGrafo(real, new Set());
  assert.equal(g.nodos.length, real.materias.length);
  assert.deepEqual(new Set(g.nodos.map((n) => n.id)), new Set(real.materias.map((m) => m.id)));
});

test("el proyecto final no tiene flechas y queda en su propia fila, abajo", { skip: !hayCarrera && "falta la carrera" }, () => {
  const g = calcularGrafo(real, new Set());
  assert.ok(g.final, "hay proyecto final");
  assert.equal(g.final.id, "proyecto-final");
  assert.equal(g.flechas.filter((f) => f.a === g.final.id || f.de === g.final.id).length, 0);
  assert.ok(g.nodos.every((n) => n === g.final || n.y < g.final.y));
});

test("hay una flecha por cada correlativa, salvo las del proyecto final", { skip: !hayCarrera && "falta la carrera" }, () => {
  const g = calcularGrafo(real, new Set());
  const esperadas = real.materias.filter((m) => !esFinal(m, real)).flatMap((m) => m.requiere.map((r) => `${r}>${m.id}`));
  assert.deepEqual(g.flechas.map((f) => `${f.de}>${f.a}`).sort(), esperadas.sort());
});

test("las cajas no se pisan y entran en el dibujo", { skip: !hayCarrera && "falta la carrera" }, () => {
  const g = calcularGrafo(real, new Set());
  for (const n of g.nodos) {
    assert.ok(n.x >= 0 && n.x + n.ancho <= g.ancho && n.y >= 0 && n.y + n.alto <= g.alto, n.id);
    for (const o of g.nodos) {
      if (o === n) continue;
      const separadas = n.x + n.ancho <= o.x || o.x + o.ancho <= n.x || n.y + n.alto <= o.y || o.y + o.alto <= n.y;
      assert.ok(separadas, `${n.id} pisa a ${o.id}`);
    }
  }
});

test("los pares junto_con se dibujan una vez", () => {
  const g = calcularGrafo(chica, new Set());
  assert.deepEqual(g.juntas.map((j) => [j.de, j.a].sort().join("|")), ["b|c"]);
});

test("filas por paso y columnas por bloque, sin columna para el final", () => {
  const g = calcularGrafo(chica, new Set(["a"]));
  assert.deepEqual(g.carriles.map((c) => c.bloque), ["Uno", "Dos"]);
  assert.deepEqual(g.filas.map((f) => f.paso), [1, 2, 3, 4]);
  const n = Object.fromEntries(g.nodos.map((x) => [x.id, x]));
  assert.equal(n.a.y, n.b.y);
  assert.ok(n.c.y > n.a.y && n.d.y > n.c.y);
  assert.equal(n.a.conContenido, true);
  assert.equal(n.b.conContenido, false);
  assert.deepEqual(n.a.habilita.sort(), ["c", "d"]);
  assert.equal(g.final.id, "fin");
  assert.deepEqual(g.final.requiere, []);
  assert.equal(g.flechas.length, 3);
});

test("sin una materia que pida todas, no hay final", () => {
  const sinFinal = { ...chica, materias: chica.materias.slice(0, 4) };
  assert.equal(calcularGrafo(sinFinal, new Set()).final, undefined);
});

test("cortar no parte palabras ni pasa del máximo de renglones", () => {
  assert.deepEqual(cortar("Arquitectura de computadoras y sistemas operativos"), ["Arquitectura de", "computadoras y", "sistemas operativos"]);
  for (const r of cortar("Una materia con un nombre larguísimo que no entra de ninguna manera en tres renglones")) {
    assert.ok(r.length <= MEDIDAS.letras + 1, r);
  }
  assert.equal(cortar("Una materia con un nombre larguísimo que no entra de ninguna manera en tres renglones").length, MEDIDAS.renglones);
});

test("con los niveles prendidos, lo optativo y lo recomendado no cuentan para saber cuál es el final, y no son el final", () => {
  const con = (cambios) => ({ ...chica, materias: chica.materias.map((m) => ({ ...m, ...cambios[m.id] })) });
  const final = (cambios) => calcularGrafo(con(cambios), new Set()).final;
  assert.equal(final({ fin: { requiere: ["a", "c", "d"] } }), undefined, "sin declararlo, deja de ser el final");
  const cambios = { b: { con_niveles: "optativo" }, fin: { requiere: ["a", "c", "d"] } }, g = calcularGrafo(con(cambios), new Set());
  assert.equal(g.final.id, "fin");
  assert.deepEqual(g.final.requiere, ["a", "c", "d"], "la lista nombra lo que pide");
  assert.deepEqual(calcularGrafo(con({ b: { con_niveles: "optativo" } }), new Set()).final.requiere, ["a", "c", "d"], "aunque el plan le pida el optativo");
  assert.deepEqual(g.flechas.filter((f) => f.a === "fin"), [], "y sigue sin flechas");
  assert.deepEqual(g.nodos.filter((n) => n.conNiveles).map((n) => [n.id, n.conNiveles, n.juntoCon]), [["b", "optativo", "c"]]);
  assert.deepEqual(g.juntas, [], "con uno optativo no es «se cursan juntos»");
  // El otro del par lo dice también si está escrito solo del lado del optativo.
  for (const [b, c] of [["c", "b"], ["c", undefined], [undefined, "b"]]) {
    const n = calcularGrafo(con({ b: { con_niveles: "optativo", junto_con: b }, c: { junto_con: c } }), new Set()).nodos;
    assert.deepEqual(n.filter((x) => x.siQueres.length).map((x) => [x.id, x.siQueres]), [["c", ["b"]]], JSON.stringify([b, c]));
  }
  // Uno optativo que pide todos los demás no pasa por final, ni saca al que lo es.
  assert.equal(final({ b: { con_niveles: "optativo", requiere: ["a", "c", "d", "fin"] }, fin: { requiere: ["a", "c", "d"] } }).id, "fin");
  assert.equal(final({ fin: { con_niveles: "recomendado" } }), undefined);
  // Le falta pedir uno de los que sí se exigen: no es el final.
  assert.equal(final({ b: { con_niveles: "optativo" }, fin: { requiere: ["a", "d"] } }), undefined);
});

test("con los niveles prendidos, las flechas salen de lo que se necesita, y las de lo que solo ayuda se distinguen", () => {
  const de = (materias) => calcularGrafo({ ...chica, materias: materias.map(([id, requiere, con_niveles], i) => ({ id, titulo: id, paso: i + 1, requiere, ...(con_niveles ? { con_niveles } : {}) })) }, new Set());
  const O = "optativo", plan = [["a", []], ["b", ["a"], O], ["c", ["b"], O], ["d", ["c"]], ["e", ["d", "b"]]], g = de(plan);
  const flechas = (g, cuales) => g.flechas.filter((f) => !!f.ayuda === cuales).map((f) => `${f.de}>${f.a}`).sort();
  // d pide a c, que es optativo y pide a b, que también lo es: lo que necesita es a.
  assert.deepEqual([flechas(g, false), flechas(g, true)], [["a>b", "a>c", "a>d", "a>e", "d>e"], ["b>c", "b>e", "c>d"]]);
  assert.deepEqual(g.nodos.map((n) => [n.id, n.necesita, n.ayuda, n.habilita]), [["a", [], [], ["b", "c", "d", "e"]], ["b", ["a"], [], []], ["c", ["a"], ["b"], []], ["d", ["a"], ["c"], ["e"]], ["e", ["d", "a"], ["b"], []]]);
  // Sin ninguno así, las flechas son las del plan.
  const siempre = de(plan.map(([id, requiere]) => [id, requiere]));
  assert.deepEqual([flechas(siempre, false), flechas(siempre, true)], [["a>b", "b>c", "b>e", "c>d", "d>e"], []]);
  // Cada punta sale de un lugar distinto de la caja.
  assert.equal(new Set(g.flechas.filter((f) => f.a === "e").map((f) => f.d)).size, 3);
});
