// Qué texto del caso resolvió cada intento (docs/evaluacion.md, «Si cambia el texto de un caso»): la huella que guarda, y cuándo se
// avisa que no se sabe. En el navegador lo prueba tools/probar-consigna.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { avisoDeConsigna, consignaDistinta, consignaIncierta, idConConsigna, idConVersion, versionDeIntento } from "../site/src/lib/versiones.ts";
import { fechasJuntas } from "../site/src/lib/traductor.ts";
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

test("avisa que es de otra versión solo si el caso está marcado y el intento tiene una huella entera que no es la de hoy", () => {
  const r = regla([{ caso: "B", variante: "B2" }, MARCADO], { consignas: { A2: "1a2b3c4d" } }), aviso = (id, caso = "A2", con = r) => avisoDeConsigna(con, { id, caso });
  for (const fin of ["", "~v1", "~v2"]) {
    assert.equal(aviso(`aaaa~c0f0f0f0f${fin}`), "consignaDistinta", `otra huella${fin}`);
    assert.equal(aviso(`aaaa~mn1-16r1.1~c0f0f0f0f${fin}`), "consignaDistinta", `con lo que midió${fin}`);
    assert.equal(aviso(`aaaa~c1a2b3c4d${fin}`), undefined, `la de hoy${fin}`);
    assert.equal(aviso(`aaaa${fin}`), "consignaIncierta", `sin huella${fin}`);
    for (const caso of ["A", "B", "B2", "practica", "Z", "__proto__", "constructor"]) assert.equal(aviso(`aaaa~c0f0f0f0f${fin}`, caso), undefined, `${caso} no está marcado${fin}`);
  }
  // Mal formada: no se sabe qué texto era, y no se dice que es de otra versión.
  for (const id of ["aaaa~c0f0f", "aaaa~c0f0f0f0f0", "aaaa~c0F0F0F0F", "aaaa~czzzzzzzz", "aaaa~c", "aaaa~c0f0f0f0f~v0", "aaaa~c0f0f0f0f~", "~c0f0f0f0f-otra", "c0f0f0f0f"]) assert.deepEqual([consignaDistinta(r, { id, caso: "A2" }), aviso(id)], [false, "consignaIncierta"], id);
  // Sin la marca, o sin la huella de hoy, no hay con qué decirlo.
  assert.equal(aviso("aaaa~c0f0f0f0f", "A2", regla([{ caso: "A", variante: "A2" }], { consignas: { A2: "1a2b3c4d" } })), undefined, "sin la marca");
  assert.equal(aviso("aaaa~c0f0f0f0f", "A2", regla([MARCADO])), undefined, "sin la huella de hoy");
  assert.equal(avisoDeConsigna(undefined, { id: "aaaa~c0f0f0f0f", caso: "A2" }), undefined);
});

test("las fechas de los intentos de otra versión: en orden, cada día una vez y sin repetir el mes ni el año", () => {
  const d = (...dias) => dias.map((x) => `${x}T15:00:00.000Z`);
  for (const [dias, es, en] of [
    [["2026-12-22"], "22 de diciembre de 2026", "December 22, 2026"],
    [["2026-12-22", "2026-12-20", "2026-12-22"], "20 y 22 de diciembre de 2026", "December 20 and 22, 2026"],
    [["2026-12-20", "2026-12-21", "2026-12-22"], "20, 21 y 22 de diciembre de 2026", "December 20, 21, and 22, 2026"],
    [["2026-12-02", "2026-11-30"], "30 de noviembre y 2 de diciembre de 2026", "November 30 and December 2, 2026"],
    [["2026-11-20", "2026-11-30", "2026-12-02"], "20 de noviembre, 30 de noviembre y 2 de diciembre de 2026", "November 20, November 30, and December 2, 2026"],
    [["2026-12-30", "2027-01-02"], "30 de diciembre de 2026 y 2 de enero de 2027", "December 30, 2026 and January 2, 2027"],
    [["2026-12-20", "2027-12-20", "2027-12-22"], "20 de diciembre de 2026, 20 de diciembre de 2027 y 22 de diciembre de 2027", "December 20, 2026, December 20, 2027, and December 22, 2027"],
  ]) assert.deepEqual([fechasJuntas("es", d(...dias)), fechasJuntas("en", d(...dias))], [es, en]);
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
