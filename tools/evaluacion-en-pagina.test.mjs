// Los datos de Evaluarte y de la prueba en la página (site/src/lib/evaluacion-en-pagina.ts): la regla va una vez y se lee lo mismo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leerDeLaPagina, sinRepetirRegla } from "../site/src/lib/evaluacion-en-pagina.ts";
import { jsonEnScript } from "../site/src/lib/json-en-script.ts";
import { HOSTILES } from "./hostiles.mjs";

const regla = { verdaderoFalso: true, pares: [{ caso: "A", variante: "A2" }], criterios: [{ logrado: [0, 1], destacado: [2] }], esenciales: [0], clases: [1, 2] };
const tramo = (camino, mas = {}) => ({ camino, id: "tramo", ambito: "base", clasesEnPrograma: 2, clases: [{ id: "tramo/01", numero: 1, pasos: 3 }], ...mas });
const ida = (datos) => jsonEnScript(sinRepetirRegla(datos));

test("la regla va una sola vez y cada camino la recupera", () => {
  const datos = { regla, tramos: [tramo("uno", { evaluacion: structuredClone(regla), anteriores: [{ clases: [1] }] }), tramo("dos", { evaluacion: structuredClone(regla) })], casos: [{ id: "A", preguntas: 2 }] };
  const json = ida(datos);
  assert.equal(json.split('"verdaderoFalso"').length - 1, 1);
  assert.deepEqual(leerDeLaPagina(json), datos);
});

test("un camino que pide otra cosa conserva la suya, y uno que no pide evaluación sigue sin ella", () => {
  const datos = { regla, tramos: [tramo("uno", { evaluacion: { ...regla, clases: [1] } }), tramo("dos")] };
  assert.deepEqual(leerDeLaPagina(ida(datos)), datos);
  assert.ok(!("evaluacion" in leerDeLaPagina(ida(datos)).tramos[1]));
});

test("sin regla no se marca ninguna, y sin caminos la lista queda vacía", () => {
  assert.deepEqual(leerDeLaPagina(ida({ regla: undefined, tramos: [tramo("uno")] })), { tramos: [tramo("uno")] });
  assert.deepEqual(leerDeLaPagina(ida({ regla, tramos: [] })).tramos, []);
});

test("ningún texto cierra el <script>", () => {
  for (const texto of HOSTILES) {
    const datos = { regla, tramos: [tramo("uno", { evaluacion: regla })], criterios: [texto], casos: [{ id: texto, preguntas: 1 }] };
    assert.doesNotMatch(ida(datos), /[<\u2028\u2029]/);
    assert.deepEqual(leerDeLaPagina(ida(datos)), datos);
  }
});

test("lo que se lee de la página sigue siendo texto: ni HTML ni la dirección de un enlace", () => {
  for (const archivo of ["evaluacion-en-pagina.ts", "evaluarte-cliente.ts"]) {
    const codigo = readFileSync(new URL(`../site/src/lib/${archivo}`, import.meta.url), "utf8");
    assert.doesNotMatch(codigo, /innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|DOMParser|document\.write|\.href\s*=[^=]|setAttribute\("(?:href|src)"/, archivo);
  }
});
