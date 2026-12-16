// El texto de los mensajes del foro (site/src/lib/foro-texto.ts): párrafos, bloques de código y links, sin HTML.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bloques, partes } from "../site/src/lib/foro-texto.ts";

test("párrafos con sus saltos de línea y bloques de código entre tres comillas", () => {
  assert.deepEqual(bloques("Hola\nqué tal\n\n```\nnc -l 80\n  <b>x</b>\n```\nchau"), [
    { tipo: "parrafo", partes: [{ texto: "Hola\nqué tal" }] },
    { tipo: "codigo", texto: "nc -l 80\n  <b>x</b>" },
    { tipo: "parrafo", partes: [{ texto: "chau" }] },
  ]);
  assert.deepEqual(bloques("```js\nsin cerrar"), [{ tipo: "codigo", texto: "sin cerrar" }]);
  assert.deepEqual(bloques("\n\n  \n"), []);
});

test("el HTML queda como texto: nada se interpreta", () => {
  assert.deepEqual(bloques('<script>alert(1)</script> <img src=x onerror="y">'), [
    { tipo: "parrafo", partes: [{ texto: '<script>alert(1)</script> <img src=x onerror="y">' }] },
  ]);
});

test("links: solo http y https, sin la puntuación de la frase", () => {
  assert.deepEqual(partes("Mirá https://ejemplo.org/a?b=1. Y (http://x.com/y)."), [
    { texto: "Mirá " },
    { link: "https://ejemplo.org/a?b=1" },
    { texto: ". Y (" },
    { link: "http://x.com/y" },
    { texto: ")." },
  ]);
  assert.deepEqual(partes("https://es.wikipedia.org/wiki/Puerto_(informática)"), [{ link: "https://es.wikipedia.org/wiki/Puerto_(informática)" }]);
  assert.deepEqual(partes("javascript:alert(1) data:text/html,x https://"), [{ texto: "javascript:alert(1) data:text/html,x https://" }]);
  assert.deepEqual(partes('https://a.com/"onmouseover=x'), [{ link: "https://a.com/" }, { texto: '"onmouseover=x' }]);
});
