// Qué de la evaluación ya se enseñó (site/src/lib/cobertura.ts): la prueba y los casos preguntan solo lo que tiene clases
// publicadas, la materia sin clases deja probarse igual, y aprobar sigue pidiendo todo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { POR_CRITERIO_PARCIAL, cobertura, conPractica, nombreNormal, pruebaParcial } from "../site/src/lib/cobertura.ts";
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

test("conPractica: solo si queda algún criterio de la prueba afuera", () => {
  const con = (publicadas) => conPractica(cobertura({ plan, publicadas, vf, lista }));
  assert.equal(con([1, 2]), true);
  assert.equal(con([1, 2, 3, 4]), false, "con todas publicadas");
  assert.equal(con([]), false, "sin clases");
  // Todos los criterios enseñados y una clase del plan sin publicar: sigue siendo parcial, pero la prueba es una sola.
  const ensenados = cobertura({ plan, publicadas: [1, 2, 3], vf: vf.slice(0, 2), lista });
  assert.equal(ensenados.modo, "parcial");
  assert.deepEqual(ensenados.vfFuera, []);
  assert.equal(conPractica(ensenados), false);
});

test("nombreNormal: el número, la marca y el formato no cambian el criterio", () => {
  assert.equal(nombreNormal("## 2. **Pesar la evidencia** · esencial".replace(/^## /, "")), "pesar la evidencia");
  assert.equal(nombreNormal("Pesar la evidencia"), "pesar la evidencia");
});

test("pruebaParcial: hasta 8 afirmaciones por criterio (todas si hay menos) y la misma proporción que la completa, sin redondear", () => {
  assert.equal(POR_CRITERIO_PARCIAL, 8);
  // Completa: 16 de 20 (80 %). Dos criterios enseñados, con 10 y 5 afirmaciones en el banco: 8 + 5 = 13.
  assert.deepEqual(pruebaParcial({ aprueba: 16, total: 20 }, [10, 5]), { porCriterio: 8, total: 13, aprueba: 10.4 });
  // Un criterio con 12: 8, y 6,4 para que alcance (no 7).
  assert.deepEqual(pruebaParcial({ aprueba: 16, total: 20 }, [12]), { porCriterio: 8, total: 8, aprueba: 6.4 });
  assert.equal(pruebaParcial({ aprueba: 23, total: 28 }, [8, 8]).aprueba, (23 * 16) / 28);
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
