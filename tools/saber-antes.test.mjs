// «Qué conviene saber antes» armado desde las correlativas (cosasParaSaber en site/src/lib/saber-antes.ts): en la línea
// de arriba de una clase, con una o dos correlativas, cada título con su «qué vas a entender»; con más de dos, solo los
// títulos enlazados, para que no se vuelva un párrafo. Las frases se unen sin repetir el signo final. Node corre el .ts
// sacándole los tipos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { cosasParaSaber, unaLinea } = await import("../site/src/lib/saber-antes.ts");
const { crearTraductor } = await import("../site/src/lib/traductor.ts");
const textos = (idioma) => JSON.parse(readFileSync(new URL(`../site/src/textos/${idioma}.json`, import.meta.url), "utf8"));
const es = crearTraductor("es", textos("es"), textos("es"));
const en = crearTraductor("en", textos("en"), textos("es"));

// Como intro-seguridad/06: pide las clases 1 a 5, cada una con dos frases que terminan en punto.
const clase = (n) => ({
  titulo: `Clase ${n}: un título con dos puntos`,
  href: `/c/tramos/t/0${n}/`,
  entender: [`Qué pasa sin permiso en el caso ${n}.`, `Por qué importa ${n}.`],
});
const cinco = [1, 2, 3, 4, 5].map(clase);
const palabras = (html) => html.replace(/<[^>]+>/g, "").split(/\s+/).filter(Boolean).length;

test("con más de dos correlativas, la línea lleva solo los títulos enlazados", () => {
  const linea = unaLinea(cosasParaSaber(es, "es", [], cinco, "linea"));
  assert.equal(
    linea,
    'lo que se ve en «<a href="/c/tramos/t/01/">Clase 1: un título con dos puntos</a>», «<a href="/c/tramos/t/02/">Clase 2: un título con dos puntos</a>», «<a href="/c/tramos/t/03/">Clase 3: un título con dos puntos</a>», «<a href="/c/tramos/t/04/">Clase 4: un título con dos puntos</a>» y «<a href="/c/tramos/t/05/">Clase 5: un título con dos puntos</a>».',
  );
  assert.doesNotMatch(linea, /sin permiso/, "el detalle queda en la página de cada una");
  assert.ok(palabras(linea) < 45, `una línea, no un párrafo (${palabras(linea)} palabras)`);
  assert.match(unaLinea(cosasParaSaber(en, "en", [], cinco, "linea")), /^what is covered in “<a href="\/c\/tramos\/t\/01\/">[^]*”, and “<a href="\/c\/tramos\/t\/05\/">/);
});

test("con una o dos correlativas, cada título con su «qué vas a entender», sin el punto repetido", () => {
  const linea = unaLinea(cosasParaSaber(es, "es", [], cinco.slice(0, 2), "linea"));
  assert.equal(
    linea,
    '«<a href="/c/tramos/t/01/">Clase 1: un título con dos puntos</a>» (qué pasa sin permiso en el caso 1; por qué importa 1); «<a href="/c/tramos/t/02/">Clase 2: un título con dos puntos</a>» (qué pasa sin permiso en el caso 2; por qué importa 2).',
  );
  assert.doesNotMatch(linea, /\.;|\.\)|;;/);
  const una = unaLinea(cosasParaSaber(es, "es", [], [{ titulo: "Una sin página" }], "linea"));
  assert.equal(una, "lo que se ve en «Una sin página».");
});

test("en la página del tramo (plegable) cada correlativa va con su detalle, aunque sean muchas", () => {
  const cosas = cosasParaSaber(es, "es", [], cinco, "plegable");
  assert.equal(cosas.length, 5);
  assert.equal(cosas[0], '«<a href="/c/tramos/t/01/">Clase 1: un título con dos puntos</a>»: qué pasa sin permiso en el caso 1; por qué importa 1');
});

test("lo escrito a mano va tal cual, y en la línea sin el punto repetido", () => {
  assert.equal(unaLinea(cosasParaSaber(es, "es", ["Abrir una terminal.", "Leer un archivo"], cinco, "linea")), "Abrir una terminal; Leer un archivo.");
  assert.deepEqual(cosasParaSaber(es, "es", ["Abrir una terminal."], [], "plegable"), ["Abrir una terminal."]);
  assert.deepEqual(cosasParaSaber(es, "es", [], [], "linea"), []);
});
