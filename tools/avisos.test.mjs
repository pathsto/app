// El alias y el aviso para guardar el avance (site/src/lib/avisos.ts): limpiar y leer el alias, que viaje con el avance y
// gane el más nuevo al juntar (también un borrado), y cuándo toca preguntar el alias y mostrar el aviso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CADA, CLAVE_ALIAS, CLAVE_AVISOS, LARGO_ALIAS, conLogro, descartar, leerAlias, leerAvisos, limpiarAlias, textoAlias, tocaGuardar, tocaPreguntar } from "../site/src/lib/avisos.ts";
import { esDelAvance, juntar } from "../site/src/lib/llevar.ts";

test("limpiar el alias: espacios simples, sin caracteres de control ni de dirección, hasta el largo máximo", () => {
  assert.equal(limpiarAlias("  Mar   cos \n"), "Mar cos");
  assert.equal(limpiarAlias("a‮b\u0000c"), "ab c", "sin caracteres de dirección ni de control");
  // Los de ancho cero y los rellenos en blanco no pasan: un alias que se ve vacío queda vacío.
  assert.equal(limpiarAlias("A\u200Bn\u2060a\uFEFF\u00AD"), "Ana");
  assert.equal(limpiarAlias("\u200B\u200C\u200D\u3164\u2800"), "");
  assert.equal(limpiarAlias(" \u200DAna\u200D "), "Ana", "un unidor suelto, en la punta, no queda");
  assert.equal(limpiarAlias("Ana 🧑‍💻"), "Ana 🧑‍💻", "el unidor de un emoji queda");
  assert.equal(limpiarAlias(`${"x".repeat(LARGO_ALIAS - 1)}🧑‍💻`), `${"x".repeat(LARGO_ALIAS - 1)}🧑`, "cortado en el unidor, no queda colgando");
  assert.equal(limpiarAlias("Ñandú 🌱"), "Ñandú 🌱");
  assert.equal([...limpiarAlias("x".repeat(100))].length, LARGO_ALIAS);
  assert.equal([...limpiarAlias("🌱".repeat(100))].length, LARGO_ALIAS, "cuenta caracteres, no unidades de UTF-16");
  assert.equal(limpiarAlias(42), "");
  assert.equal(limpiarAlias(undefined), "");
});

test("leer el alias: con fecha válida; si no, nada. Lo de adentro se limpia", () => {
  assert.deepEqual(leerAlias(JSON.stringify({ alias: " Ana ", fecha: "2026-12-01T10:00:00.000Z" })), { alias: "Ana", fecha: "2026-12-01T10:00:00.000Z" });
  assert.deepEqual(leerAlias(JSON.stringify({ alias: "", fecha: "2026-12-01T10:00:00.000Z" })), { alias: "", fecha: "2026-12-01T10:00:00.000Z" });
  for (const x of [null, undefined, "", "no es json", "null", "[]", JSON.stringify({ alias: "Ana" }), JSON.stringify({ alias: "Ana", fecha: "ayer" })]) assert.equal(leerAlias(x), null, String(x));
  const t = JSON.parse(textoAlias("  Ana  ", new Date("2026-12-02T00:00:00Z")));
  assert.deepEqual(t, { alias: "Ana", fecha: "2026-12-02T00:00:00.000Z" });
});

test("el alias viaja con el avance; lo de los avisos es de este dispositivo", () => {
  assert.ok(esDelAvance(CLAVE_ALIAS));
  assert.ok(!esDelAvance(CLAVE_AVISOS));
});

test("juntar el alias: gana el más nuevo, de cualquier lado; también un borrado", () => {
  const viejo = JSON.stringify({ alias: "Ana", fecha: "2026-12-01T10:00:00.000Z" });
  const nuevo = JSON.stringify({ alias: "Anita", fecha: "2026-12-03T10:00:00.000Z" });
  const borrado = JSON.stringify({ alias: "", fecha: "2026-12-05T10:00:00.000Z" });
  assert.equal(juntar({ [CLAVE_ALIAS]: viejo }, { [CLAVE_ALIAS]: nuevo }).avance[CLAVE_ALIAS], nuevo);
  assert.deepEqual(juntar({ [CLAVE_ALIAS]: nuevo }, { [CLAVE_ALIAS]: viejo }).cambiadas, []);
  assert.equal(juntar({ [CLAVE_ALIAS]: nuevo }, { [CLAVE_ALIAS]: borrado }).avance[CLAVE_ALIAS], borrado);
  // Si acá no había, se suma; si allá no hay, queda el de acá.
  assert.equal(juntar({}, { [CLAVE_ALIAS]: viejo }).avance[CLAVE_ALIAS], viejo);
  assert.equal(juntar({ [CLAVE_ALIAS]: viejo }, {}).avance[CLAVE_ALIAS], viejo);
  // Una fecha que no se lee pierde; un empate queda acá. Juntar dos veces no cambia nada.
  assert.equal(juntar({ [CLAVE_ALIAS]: viejo }, { [CLAVE_ALIAS]: JSON.stringify({ alias: "X", fecha: "?" }) }).avance[CLAVE_ALIAS], viejo);
  const empate = JSON.stringify({ alias: "Otra", fecha: "2026-12-01T10:00:00.000Z" });
  assert.equal(juntar({ [CLAVE_ALIAS]: viejo }, { [CLAVE_ALIAS]: empate }).avance[CLAVE_ALIAS], viejo);
  const { avance } = juntar({ [CLAVE_ALIAS]: viejo }, { [CLAVE_ALIAS]: nuevo });
  assert.deepEqual(juntar(avance, { [CLAVE_ALIAS]: nuevo }).cambiadas, []);
});

test("preguntar el alias: solo si nunca se escribió ni se borró, no se salteó acá y todavía no hay logros", () => {
  const sin = { logros: [] };
  assert.ok(tocaPreguntar(null, sin));
  assert.ok(!tocaPreguntar(null, { logros: ["empezada:gufa:a:b/01"] }), "después del primer paso, sin contestar, ya no pregunta");
  assert.ok(!tocaPreguntar(null, { ...sin, alias: "salteado" }));
  assert.ok(!tocaPreguntar({ alias: "Ana", fecha: "2026-12-01T10:00:00.000Z" }, sin));
  assert.ok(!tocaPreguntar({ alias: "", fecha: "2026-12-01T10:00:00.000Z" }, sin), "si lo borró, no vuelve a preguntar");
});

test("el aviso para guardar: sin llave, después del primer logro; descartado, vuelve con CADA logros más", () => {
  let a = leerAvisos(null);
  assert.deepEqual(a, { logros: [] });
  assert.ok(!tocaGuardar(a, false), "antes de aprender nada, no");
  a = conLogro(a, "clase:gufa:ejemplo:contar/01");
  assert.ok(tocaGuardar(a, false));
  assert.ok(!tocaGuardar(a, true), "con llave, nunca");
  assert.equal(conLogro(a, "clase:gufa:ejemplo:contar/01"), a, "el mismo logro cuenta una vez");
  a = descartar(a);
  assert.equal(a.descartado, 1);
  for (let i = 1; i < CADA; i++) {
    a = conLogro(a, `repaso:${i}`);
    assert.ok(!tocaGuardar(a, false), `descartado, con ${i} logro(s) más no vuelve`);
  }
  a = conLogro(a, "repaso:otro");
  assert.ok(tocaGuardar(a, false), `con ${CADA} logros más, vuelve`);
  // Lo guardado se lee igual, y lo que no se entiende se ignora.
  assert.deepEqual(leerAvisos(JSON.stringify(a)), a);
  assert.deepEqual(leerAvisos(JSON.stringify({ logros: [1, "x"], descartado: -2, alias: "otra" })), { logros: ["x"] });
  assert.deepEqual(leerAvisos("roto"), { logros: [] });
});

test("muchos logros: se olvidan los más viejos sin cambiar cuándo vuelve el aviso", () => {
  let a = { logros: [] };
  for (let i = 0; i < 199; i++) a = conLogro(a, `l${i}`);
  a = descartar(a);
  a = conLogro(a, "x1");
  a = conLogro(a, "x2");
  assert.equal(a.logros.length, 200);
  assert.ok(!tocaGuardar(a, false));
  a = conLogro(a, "x3");
  assert.ok(tocaGuardar(a, false));
});
