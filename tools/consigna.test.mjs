// Qué texto del caso resolvió cada intento (docs/evaluacion.md, «Si cambia el texto de un caso»): la huella que guarda, y cuándo se
// avisa que no se sabe. En el navegador lo prueba tools/probar-consigna.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { consignaIncierta, idConConsigna, idConVersion, versionDeIntento } from "../site/src/lib/versiones.ts";
import { raiz } from "./carrera.mjs";
import { erroresDeCasos, partesDeCasos } from "./casos.mjs";
import { huellaDeCaso } from "./idiomas.mjs";
import { entradaDe } from "./versiones.mjs";

const MARCADO = { caso: "A", variante: "A2", consigna_incierta: ["A2"] };
const regla = (pares, mas) => ({ verdaderoFalso: false, pares, criterios: [], esenciales: [], ...mas });
const posiciones = { sin_version: "1", versiones: [{ version: "1" }, { version: "2" }] };
const carpeta = join(raiz, "tools/ejemplo-base/materias/leer/evaluacion"), casos = readFileSync(join(carpeta, "casos.md"), "utf8"), lista = readFileSync(join(carpeta, "lista.md"), "utf8");
const huellas = (md) => Object.fromEntries(partesDeCasos(md, ["A", "A2"]).filter((b) => b.tipo === "caso").map((b) => [b.id, huellaDeCaso(b)]));

test("avisa solo si el caso está marcado y el intento no dice qué texto se resolvió", () => {
  assert.equal(consignaIncierta(regla([{ caso: "B", variante: "B2" }, MARCADO]), { id: "aaaa", caso: "A2" }), true, "en cualquiera de los pares");
  const r = regla([MARCADO, { caso: "B", variante: "B2" }]);
  for (const id of ["aaaa", "aaaa~v1", "aaaa~v2"]) {
    assert.equal(consignaIncierta(r, { id, caso: "A2" }), true, `${id}: la versión no dice qué texto era`);
    for (const caso of ["A", "B", "B2", "practica", "Z"]) assert.equal(consignaIncierta(r, { id, caso }), false, `${id}: ${caso} no cambió`);
  }
  for (const id of ["aaaa~c1a2b3c4d", "aaaa~c1a2b3c4d~v2"]) assert.equal(consignaIncierta(r, { id, caso: "A2" }), false, id);
  // Solo vale una huella entera, en su lugar.
  for (const id of ["aaaa~c1a2b", "aaaa~c1a2b3c4dxx", "~c1a2b3c4d-otra", "c1a2b3c4d"]) assert.equal(consignaIncierta(r, { id, caso: "A2" }), true, id);
  assert.equal(consignaIncierta(regla([{ caso: "A", variante: "A2" }]), { id: "aaaa", caso: "A2" }), false, "sin la marca no se avisa nada");
  assert.equal(consignaIncierta(undefined, { id: "aaaa", caso: "A2" }), false);
});

test("la huella va en el id, antes de la versión, que se lee igual", () => {
  const r = regla([MARCADO], { posiciones }), id = idConVersion(idConConsigna("aaaa", "1a2b3c4d"), r);
  assert.equal(id, "aaaa~c1a2b3c4d~v2");
  assert.equal(versionDeIntento({ id }, posiciones), "2");
  assert.equal(versionDeIntento({ id: "aaaa~c1a2b3c4d" }, posiciones), "1", "la huella no se confunde con una versión");
  assert.equal(idConConsigna("aaaa", undefined), "aaaa", "sin saberla, no se inventa");
});

test("la huella cambia con cualquier parte del caso, y la de los otros no", () => {
  const antes = huellas(casos);
  for (const h of Object.values(antes)) assert.match(h, /^[0-9a-f]{8}$/);
  for (const [parte, de, a] of [["el título", "Caso A2 · Variante (otro día)", "Caso A2 · Otra"], ["el enunciado", "tres semanas", "dos semanas"], ["una pregunta", "cuánto duran los préstamos?", "cuánto dura un préstamo?"], ["«Para comparar»", "la fecha de devolución en", "la fecha anotada en"]]) {
    const ahora = huellas(casos.replace(de, a));
    assert.notEqual(ahora.A2, antes.A2, parte);
    assert.equal(ahora.A, antes.A, parte);
  }
  assert.deepEqual(huellas(casos.replace(/\n/g, "\r\n")), antes, "el fin de línea no es del caso");
  assert.deepEqual(huellas(`Otra introducción.\n\n${casos.slice(casos.indexOf("## Caso A ·"))}`), antes, "lo que está fuera de los casos, tampoco");
});

test("la marca no suma versión, y solo nombra casos de su par", () => {
  const ev = (pares) => ({ carpeta: "evaluacion", lista: "lista.md", casos: { archivo: "casos.md", pares } });
  assert.deepEqual(entradaDe(ev([MARCADO]), lista, null), entradaDe(ev([{ caso: "A", variante: "A2" }]), lista, null));
  const errores = (marca) => erroresDeCasos(ev([{ ...MARCADO, consigna_incierta: marca }]), casos, lista);
  assert.deepEqual(errores(["A", "A2"]), []);
  assert.deepEqual(errores(["B"]), ["consigna_incierta nombra el caso B, que no es del par A y A2"]);
});
