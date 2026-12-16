// Qué de la evaluación ya se enseñó (site/src/lib/cobertura.ts): la prueba y los casos preguntan solo lo que tiene clases
// publicadas, la materia sin clases deja probarse igual, y aprobar sigue pidiendo todo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { apruebaParcial, cobertura, nombreNormal } from "../site/src/lib/cobertura.ts";
import { intentoSuficiente, intentoSuficienteEnLoDado } from "../site/src/lib/aprobacion.ts";
import { resultadosCasos } from "../site/src/lib/repaso.ts";

const vf = [
  { prefijo: "vf-rec", nombre: "Reconstruir un argumento", clases: [1, 2] },
  { prefijo: "vf-evi", nombre: "Pesar la evidencia", clases: [3] },
  { prefijo: "vf-dec", nombre: "Decidir y comprobar", clases: [] },
];
const lista = ["1. Reconstruir un argumento · esencial", "2. Pesar la evidencia · esencial", "3. Algo que la prueba no tiene"];
const plan = [1, 2, 3, 4];

test("todas las clases publicadas: completa, sin nada afuera", () => {
  const c = cobertura({ plan, publicadas: [1, 2, 3, 4], vf, lista });
  assert.equal(c.modo, "completa");
  assert.deepEqual(c.vfFuera, []);
  assert.deepEqual(c.listaFuera, []);
});

test("ninguna clase publicada: sin-clases, y la prueba es la completa (para quien ya sabe)", () => {
  const c = cobertura({ plan, publicadas: [], vf, lista });
  assert.equal(c.modo, "sin-clases");
  assert.deepEqual(c.vfFuera, []);
  assert.deepEqual(c.cubiertas, [1, 2, 3, 4]);
});

test("algunas: parcial; un criterio está enseñado si todas sus clases están publicadas, y uno sin clases queda afuera", () => {
  const c = cobertura({ plan, publicadas: [1, 2], vf, lista });
  assert.equal(c.modo, "parcial");
  assert.deepEqual(c.publicadas, [1, 2]);
  assert.deepEqual(c.vfFuera, ["vf-evi", "vf-dec"]);
  // La lista va por nombre: el 1 es el de vf-rec (enseñado); el 2, vf-evi (afuera); el 3 no está en la prueba (afuera).
  assert.deepEqual(c.listaFuera, [1, 2]);
  assert.deepEqual(c.nombresFuera, ["Pesar la evidencia", "Decidir y comprobar", "Algo que la prueba no tiene"]);
});

test("con tramo: cuenta solo las clases del tramo", () => {
  assert.equal(cobertura({ plan, publicadas: [1, 2, 3], tramo: [1, 2, 3], vf, lista }).modo, "completa");
  const c = cobertura({ plan, publicadas: [1, 4], tramo: [1, 2, 3], vf, lista });
  assert.equal(c.modo, "parcial");
  assert.deepEqual(c.cubiertas, [1, 2, 3]);
  assert.deepEqual(c.publicadas, [1]);
  assert.equal(cobertura({ plan, publicadas: [4], tramo: [1, 2, 3], vf, lista }).modo, "sin-clases", "lo publicado fuera del tramo no cuenta");
});

test("nombreNormal: el número, la marca y el formato no cambian el criterio", () => {
  assert.equal(nombreNormal("## 2. **Pesar la evidencia** · esencial".replace(/^## /, "")), "pesar la evidencia");
  assert.equal(nombreNormal("Pesar la evidencia"), "pesar la evidencia");
});

test("apruebaParcial: el puntaje en proporción, redondeado para arriba", () => {
  assert.equal(apruebaParcial(16, 5, 5), 16);
  assert.equal(apruebaParcial(16, 5, 2), 7);
  assert.equal(apruebaParcial(16, 5, 1), 4);
  assert.equal(apruebaParcial(16, 0, 0), 16);
});

test("la lista: lo que no tiene clases no cuenta en la devolución ni en el repaso, pero aprobar sigue pidiendo todo", () => {
  const regla = {
    verdaderoFalso: false,
    pares: [{ caso: "A", variante: "A2" }],
    criterios: [
      { logrado: [1], destacado: [] },
      { logrado: [2], destacado: [] },
    ],
    esenciales: [0, 1],
    desafios: [],
    fuera: [1],
  };
  const intento = { id: "x", caso: "A", fecha: "2026-12-01T10:00:00Z", casillas: { 1: "mi frase" }, confianza: [] };
  assert.equal(intentoSuficiente(regla, intento), false, "el criterio sin clases sigue haciendo falta para aprobar");
  assert.equal(intentoSuficienteEnLoDado(regla, intento), true);
  // El repaso no trae el criterio que todavía no se enseñó.
  assert.deepEqual(
    resultadosCasos(regla, [intento]).map((r) => r.criterio),
    ["0"],
  );
  assert.deepEqual(
    resultadosCasos({ ...regla, fuera: undefined }, [intento]).map((r) => r.criterio),
    ["0", "1"],
  );
});
