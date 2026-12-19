// El foro por tramo (site/src/lib/foro.ts): qué hilo es cada página, cómo se limpia un mensaje, los links, el autor y el
// nombre que se muestra. Lo mismo corre en el navegador y en la API (api/test/foro.test.ts prueba la API contra D1).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LARGO_MENSAJE,
  MOTIVOS,
  autorDe,
  contarLinks,
  esHilo,
  hiloDe,
  largo,
  limpiarMensaje,
  nombreGenerado,
  nombreParaMostrar,
  problemaDelMensaje,
} from "../site/src/lib/foro.ts";
import { RE_NOMBRE, nombreDeBytes } from "../site/src/lib/nombres.ts";
import { deBase64url } from "../site/src/lib/llave.ts";

test("el hilo de un tramo y el de una clase, por idioma", () => {
  assert.equal(hiloDe("es", "base", "logica"), "es/base/logica");
  assert.equal(hiloDe("en", "ciberseguridad", "arquitectura-so", "02"), "en/ciberseguridad/arquitectura-so/02");
  for (const h of ["es/base/logica", "en/base/logica/01", "es/a-b/c-d-e/99"]) assert.ok(esHilo(h), h);
  for (const h of ["", "es/base", "fr/base/logica", "es/base/logica/1", "es/base/logica/001", "es/Base/logica", "es/base/-logica", "es/base/logica/01/x", "es/../x", 42, null]) {
    assert.ok(!esHilo(h), String(h));
  }
  assert.ok(!esHilo(`es/${"a".repeat(200)}/b`), "con un largo máximo");
});

test("limpiar un mensaje: saltos de línea normales, sin control ni invisibles, sin blancos de más", () => {
  assert.equal(limpiarMensaje("  hola\r\nchau\r  "), "hola\nchau");
  assert.equal(limpiarMensaje("a\n\n\n\n\nb"), "a\n\nb", "una línea en blanco como mucho");
  assert.equal(limpiarMensaje("a   \nb\u00A0\n"), "a\nb", "sin espacios al final de cada renglón");
  assert.equal(limpiarMensaje("a\u0000b\u0007c\u202Ed\u200Be"), "abcde");
  assert.equal(limpiarMensaje("\tcódigo"), "código", "las puntas sin blancos");
  assert.equal(limpiarMensaje("x\n\tif (a) {\n\t\tb();\n\t}"), "x\n  if (a) {\n    b();\n  }", "las tabulaciones, dos espacios");
  assert.equal(limpiarMensaje("Ana 🧑‍💻"), "Ana 🧑‍💻", "el unidor de un emoji queda");
  assert.equal(limpiarMensaje("e\u0301"), "é", "NFC");
  assert.equal(limpiarMensaje("a\u2028b"), "a\nb");
  assert.equal(limpiarMensaje(42), "");
  assert.equal(limpiarMensaje("<b>hola</b>"), "<b>hola</b>", "el HTML queda como texto: se muestra con textContent");
});

test("qué le falta a un mensaje: largo en caracteres y hasta dos links", () => {
  assert.equal(problemaDelMensaje(""), "corto");
  assert.equal(problemaDelMensaje("a"), "corto");
  assert.equal(problemaDelMensaje("ok"), null);
  assert.equal(problemaDelMensaje("a".repeat(LARGO_MENSAJE)), null);
  assert.equal(problemaDelMensaje("a".repeat(LARGO_MENSAJE + 1)), "largo");
  assert.equal(largo("🌱".repeat(10)), 10, "un emoji cuenta uno");
  assert.equal(problemaDelMensaje("🌱".repeat(LARGO_MENSAJE)), null);
  assert.equal(contarLinks("ver https://a.example, http://b.example y www.c.example"), 3);
  assert.equal(contarLinks("HTTPS://A.EXAMPLE"), 1);
  assert.equal(contarLinks("la palabra awww. no cuenta"), 0);
  assert.equal(problemaDelMensaje("https://a.example https://b.example"), null);
  assert.equal(problemaDelMensaje("https://a.example https://b.example https://c.example"), "links");
  assert.deepEqual([...MOTIVOS], ["spam", "agresion", "datos", "otro"]);
});

test("el autor sale del id del bulto y su nombre generado no es el de la llave", async () => {
  const id = "AAECAwQFBgcICQoLDA0ODw";
  const autor = await autorDe(id);
  assert.match(autor, /^[0-9a-f]{64}$/);
  assert.equal(await autorDe(id), autor, "siempre el mismo");
  assert.notEqual(await autorDe("AAECAwQFBgcICQoLDA0OEA"), autor);
  assert.ok(!autor.includes(id));
  const nombre = nombreGenerado(autor);
  assert.match(nombre, RE_NOMBRE);
  assert.notEqual(nombre, nombreDeBytes(deBase64url(id)), "no es el nombre que se ve en Mi avance");
});

test("el nombre que se muestra: el alias limpio o el generado; nadie se pone el nombre generado de otro", async () => {
  const autor = await autorDe("AAECAwQFBgcICQoLDA0ODw");
  const propio = nombreGenerado(autor);
  assert.equal(nombreParaMostrar("", autor), propio);
  assert.equal(nombreParaMostrar(undefined, autor), propio);
  assert.equal(nombreParaMostrar(" \u200B ", autor), propio, "un alias que se ve vacío");
  assert.equal(nombreParaMostrar("  Ana   María ", autor), "Ana María");
  assert.equal([...nombreParaMostrar("x".repeat(100), autor)].length, 40, "el largo del alias");
  const ajeno = propio === "puma-cobalto-42" ? "puma-cobalto-43" : "puma-cobalto-42";
  assert.equal(nombreParaMostrar(ajeno, autor), propio);
  assert.equal(nombreParaMostrar(ajeno.toUpperCase(), autor), propio);
  assert.equal(nombreParaMostrar(propio, autor), propio);
  assert.equal(nombreParaMostrar("puma cobalto", autor), "puma cobalto", "sin la forma exacta, es un alias como cualquiera");
});

test("los textos del foro están en castellano y en inglés, con las mismas claves", () => {
  const leer = (i) => JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")).foro;
  const claves = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? claves(v, `${p}${k}.`) : [`${p}${k}`])).sort();
  const es = leer("es");
  const en = leer("en");
  assert.deepEqual(claves(en), claves(es));
  for (const m of MOTIVOS) assert.ok(es.motivo[m] && en.motivo[m], m);
  for (const c of ["corto", "largo", "links", "repetido", "limite", "dia", "sin-llave", "propio", "red", "servidor"]) assert.ok(es.error[c] && en.error[c], c);
});
