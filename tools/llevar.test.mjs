// «Llevar mi avance» (site/src/lib/llevar.ts y llave.ts): qué viaja, cómo se juntan dos avances, el archivo (también el de
// la cuenta vieja) y el cifrado con la llave.
import { test } from "node:test";
import assert from "node:assert/strict";
import { archivoDe, avanceDe, desdeCuentaVieja, esDelAvance, firma, juntar, leerArchivo } from "../site/src/lib/llevar.ts";
import { aBase64url, cifrar, claveDeTexto, derivar, descifrar, linkDe, nuevaClave, RE_CLAVE } from "../site/src/lib/llave.ts";
import { RE_NOMBRE } from "../site/src/lib/nombres.ts";

const J = JSON.stringify;

test("viaja el avance; las preferencias de este dispositivo y lo que no es de Paths To, no", () => {
  for (const k of ["gufa:ejemplo:contar/01", "gufa:base:leer/02", "gufa:ejemplo:contar/evaluacion", "gufa:ejemplo:contar/evaluacion:intentos", "gufa:ejemplo:contar/desafios", "gufa:borrador:ejemplo:contar/01:practica", "gufa:capsulas-ficticias:mirar/01"]) {
    assert.ok(esDelAvance(k), k);
  }
  for (const k of ["gufa:vista", "gufa:contenidos", "gufa:letra", "gufa:voz:velocidad", "gufa:voz:voz:en", "gufa:sesion", "gufa-tema", "gufa-llave", "otra-cosa"]) assert.ok(!esDelAvance(k), k);
  assert.deepEqual(avanceDe([["gufa:a:b/01", "{}"], ["gufa:vista", "todo"], ["gufa:x:y/01", null]]), { "gufa:a:b/01": "{}" });
});

test("juntar una clase: suma pasos, de cada fecha la más vieja, y de lo que está en los dos lados queda lo de acá", () => {
  const local = { "gufa:e:contar/01": J({ completos: ["a", "b"], fechas: { a: "2026-05-02T10:00:00.000Z" }, entregas: { b: "mío" }, autoev: { q1: { respuesta: "1", correcta: true } } }) };
  const remoto = {
    "gufa:e:contar/01": J({ completos: ["b", "c"], fechas: { a: "2026-05-01T10:00:00.000Z", c: "2026-05-03T10:00:00.000Z" }, entregas: { b: "otro", c: "nuevo" }, autoev: { q1: { respuesta: "0", correcta: false }, q2: { respuesta: "x", correcta: null } } }),
    "gufa:e:contar/02": J({ completos: ["a"], fechas: {}, entregas: {}, autoev: {} }),
  };
  const { avance, cambiadas } = juntar(local, remoto);
  assert.deepEqual(cambiadas.sort(), ["gufa:e:contar/01", "gufa:e:contar/02"]);
  const e = JSON.parse(avance["gufa:e:contar/01"]);
  assert.deepEqual(e.completos, ["a", "b", "c"]);
  assert.deepEqual(e.fechas, { a: "2026-05-01T10:00:00.000Z", c: "2026-05-03T10:00:00.000Z" });
  assert.deepEqual(e.entregas, { b: "mío", c: "nuevo" });
  assert.deepEqual(e.autoev, { q1: { respuesta: "1", correcta: true }, q2: { respuesta: "x", correcta: null } });
  assert.equal(avance["gufa:e:contar/02"], remoto["gufa:e:contar/02"]);
  // Juntar otra vez no cambia nada: se puede repetir.
  assert.deepEqual(juntar(avance, remoto).cambiadas, []);
  assert.deepEqual(juntar(avance, {}).cambiadas, []);
});

test("juntar cápsulas, intentos, respuestas, desafíos y borradores", () => {
  const local = {
    "gufa:c:mirar/01": J({ completos: ["leer"], fechas: {}, entregas: {}, autoev: {}, repasos: { "repaso-1-0-p": "2026-05-01T00:00:00.000Z" } }),
    "gufa:e:contar/evaluacion": J({ intentos: [{ fecha: "2026-05-01T00:00:00.000Z", puntaje: 8, aprobado: true }] }),
    "gufa:e:contar/evaluacion:intentos": J({ intentos: [{ id: "aaaaaaaa", fecha: "2026-05-02T00:00:00.000Z", caso: "A1" }] }),
    "gufa:e:contar/evaluacion:respuestas": J({ respuestas: [{ id: "r1", fecha: "2026-05-02T00:00:00.000Z", respuestas: {} }] }),
    "gufa:e:contar/desafios": J({ pasadas: [{ desafio: 2, fecha: "2026-05-02T00:00:00.000Z", salida: "mía" }] }),
    "gufa:borrador:e:contar/01:practica": "lo que estoy escribiendo",
  };
  const remoto = {
    "gufa:c:mirar/01": J({ completos: ["leer"], fechas: {}, entregas: {}, autoev: {}, repasos: { "repaso-3-0-p": "2026-05-04T00:00:00.000Z" } }),
    "gufa:e:contar/evaluacion": J({ intentos: [{ fecha: "2026-04-01T00:00:00.000Z", puntaje: 5, aprobado: false }, { fecha: "2026-05-01T00:00:00.000Z", puntaje: 8, aprobado: true }] }),
    "gufa:e:contar/evaluacion:intentos": J({ intentos: [{ id: "bbbbbbbb", fecha: "2026-05-01T00:00:00.000Z", caso: "A2" }, { id: "aaaaaaaa", fecha: "2026-05-02T00:00:00.000Z", caso: "A1" }] }),
    "gufa:e:contar/evaluacion:respuestas": J({ respuestas: [{ id: "r2", fecha: "2026-05-01T00:00:00.000Z", respuestas: {} }] }),
    "gufa:e:contar/desafios": J({ pasadas: [{ desafio: 2, fecha: "2026-05-03T00:00:00.000Z", salida: "otra" }, { desafio: 1, fecha: "2026-05-01T00:00:00.000Z", salida: "" }] }),
    "gufa:borrador:e:contar/01:practica": "otro borrador",
    "gufa:vista": "todo",
  };
  const { avance, cambiadas } = juntar(local, remoto);
  assert.ok(!cambiadas.includes("gufa:vista") && !("gufa:vista" in avance), "las preferencias no se traen");
  assert.ok(!cambiadas.includes("gufa:borrador:e:contar/01:practica"));
  const leer = (k) => JSON.parse(avance[k]);
  assert.deepEqual(Object.keys(leer("gufa:c:mirar/01").repasos).sort(), ["repaso-1-0-p", "repaso-3-0-p"]);
  assert.deepEqual(leer("gufa:e:contar/evaluacion").intentos.map((i) => i.puntaje), [5, 8]);
  assert.deepEqual(leer("gufa:e:contar/evaluacion:intentos").intentos.map((i) => i.id), ["bbbbbbbb", "aaaaaaaa"]);
  assert.deepEqual(leer("gufa:e:contar/evaluacion:respuestas").respuestas.map((r) => r.id), ["r2", "r1"]);
  assert.deepEqual(leer("gufa:e:contar/desafios").pasadas, [{ desafio: 1, fecha: "2026-05-01T00:00:00.000Z", salida: "" }, { desafio: 2, fecha: "2026-05-02T00:00:00.000Z", salida: "mía" }]);
  assert.deepEqual(juntar(avance, remoto).cambiadas, []);
});

test("lo que no se puede leer no rompe nada: queda lo de acá, o lo de allá si acá está roto", () => {
  assert.equal(juntar({ "gufa:e:x/01": "{roto" }, { "gufa:e:x/01": J({ completos: ["a"] }) }).avance["gufa:e:x/01"], J({ completos: ["a"] }));
  assert.equal(juntar({ "gufa:e:x/01": J({ completos: ["a"] }) }, { "gufa:e:x/01": "{roto" }).avance["gufa:e:x/01"], J({ completos: ["a"] }));
  assert.deepEqual(juntar({}, { "gufa:e:x/01": 5, otra: "x" }).cambiadas, []);
});

test("firma: cambia si cambia el avance, no por el orden de las claves", () => {
  assert.equal(firma({ a: "1", b: "2" }), firma({ b: "2", a: "1" }));
  assert.notEqual(firma({ a: "1" }), firma({ a: "2" }));
});

test("el archivo: se baja y se vuelve a leer; otra cosa no es un avance", () => {
  const avance = { "gufa:e:contar/01": J({ completos: ["a"] }) };
  const archivo = archivoDe({ ...avance, "gufa:vista": "todo" });
  assert.equal(archivo.formato, "pathsto-avance");
  assert.deepEqual(leerArchivo(J(archivo)), avance);
  assert.equal(leerArchivo("no es json"), null);
  assert.equal(leerArchivo(J({ formato: "otro" })), null);
});

test("el archivo de la cuenta vieja (/api/exportar) queda como lo guarda este navegador", () => {
  const exportado = {
    exportado: "2026-12-01T00:00:00.000Z",
    alumno: { nombre: "puma-cobalto", alta: "2026-01-01T00:00:00.000Z" },
    pasos: [
      { carrera: "ejemplo", clase: "contar/01", paso: "previa", version: "1.0.0", completado: "2026-03-01T10:00:00.000Z" },
      { carrera: "ejemplo", clase: "contar/01", paso: "practica", version: "1.0.0", completado: null },
    ],
    entregas: [
      { carrera: "ejemplo", clase: "contar/01", paso: "practica", version: "1.0.0", contenido: "segunda", creada: "2026-03-02T00:00:00.000Z" },
      { carrera: "ejemplo", clase: "contar/01", paso: "practica", version: "1.0.0", contenido: "primera", creada: "2026-03-01T00:00:00.000Z" },
    ],
    autoevaluaciones: [
      { carrera: "ejemplo", clase: "contar/01", pregunta: "q1", version: "1.0.0", respuesta: "1", correcta: true, creada: "2026-03-01T00:00:00.000Z" },
      { carrera: "ejemplo", clase: "contar/evaluacion", pregunta: "verdadero-falso-aprobado", version: "1.0.0", respuesta: J({ fecha: "2026-03-05T00:00:00.000Z", puntaje: 9, total: 10, aprueba: 8, aprobado: true, criterios: {} }), correcta: true, creada: "x" },
    ],
    intentos: [{ carrera: "ejemplo", materia: "contar", id: "aaaaaaaa-1", caso: "A1", version: "1.0.0", fecha: "2026-03-06T00:00:00.000Z", casillas: { 1: "porque" }, confianza: [3], creado: "x" }],
    desafios: [{ carrera: "ejemplo", materia: "contar", desafio: 1, version: "1.0.0", fecha: "2026-03-07T00:00:00.000Z", salida: "ok", creado: "x" }],
    respuestasVf: [{ carrera: "ejemplo", materia: "contar", id: "r1b2c3d4-1", version: "1.0.0", fecha: "2026-03-08T00:00:00.000Z", repaso: false, respuestas: { a1: "bien" }, creado: "x" }],
  };
  const a = leerArchivo(J(exportado));
  assert.deepEqual(desdeCuentaVieja(exportado), a);
  const clase = JSON.parse(a["gufa:ejemplo:contar/01"]);
  assert.deepEqual(clase.completos, ["previa", "practica"]);
  assert.deepEqual(clase.fechas, { previa: "2026-03-01T10:00:00.000Z" });
  assert.deepEqual(clase.entregas, { practica: "segunda" }, "de las entregas, la última");
  assert.deepEqual(clase.autoev, { q1: { respuesta: "1", correcta: true } });
  assert.deepEqual(JSON.parse(a["gufa:ejemplo:contar/evaluacion"]), { intentos: [{ fecha: "2026-03-05T00:00:00.000Z", puntaje: 9, total: 10, aprueba: 8, aprobado: true }] });
  assert.deepEqual(JSON.parse(a["gufa:ejemplo:contar/evaluacion:intentos"]), { intentos: [{ id: "aaaaaaaa-1", caso: "A1", fecha: "2026-03-06T00:00:00.000Z", casillas: { 1: "porque" }, confianza: [3] }] });
  assert.deepEqual(JSON.parse(a["gufa:ejemplo:contar/desafios"]), { pasadas: [{ desafio: 1, fecha: "2026-03-07T00:00:00.000Z", salida: "ok" }] });
  assert.deepEqual(JSON.parse(a["gufa:ejemplo:contar/evaluacion:respuestas"]), { respuestas: [{ id: "r1b2c3d4-1", fecha: "2026-03-08T00:00:00.000Z", repaso: false, respuestas: { a1: "bien" } }] });
  assert.ok(!J(a).includes("puma-cobalto"), "el nombre de la cuenta vieja no viaja");
});

test("la llave: id, token y nombre salen siempre iguales de la misma clave, y no la contienen", async () => {
  const clave = nuevaClave();
  assert.match(clave, RE_CLAVE);
  const a = await derivar(clave);
  const b = await derivar(clave);
  assert.deepEqual(a, b);
  assert.match(a.id, /^[A-Za-z0-9_-]{22}$/);
  assert.match(a.token, /^[A-Za-z0-9_-]{43}$/);
  assert.match(a.nombre, RE_NOMBRE);
  assert.notEqual(a.id, clave);
  assert.ok(!a.token.includes(clave));
  const otra = await derivar(nuevaClave());
  assert.notEqual(otra.id, a.id);
  await assert.rejects(derivar("corta"));
  // Un valor fijo, para que un cambio en la derivación no pase sin que se note (los links ya repartidos dejarían de andar).
  const fija = await derivar(aBase64url(new Uint8Array(16)));
  assert.equal(fija.id, (await derivar("AAAAAAAAAAAAAAAAAAAAAA")).id);
  assert.equal(fija.id, "jepqWHeeHi2W5BnrK-e62Q");
});

test("cifrar y descifrar: solo con la misma llave, y el bulto no deja ver nada", async () => {
  const llave = await derivar(nuevaClave());
  const texto = J({ formato: "pathsto-avance", avance: { "gufa:e:contar/01": J({ completos: ["previa"], entregas: { practica: "secreto ".repeat(200) } }) } });
  const bulto = await cifrar(llave, texto);
  assert.equal(bulto[0], 1);
  assert.ok(bulto.length < texto.length, "va comprimido");
  assert.ok(!new TextDecoder().decode(bulto).includes("secreto"));
  assert.equal(await descifrar(llave, bulto), texto);
  await assert.rejects(descifrar(await derivar(nuevaClave()), bulto), "con otra llave no se abre");
  await assert.rejects(descifrar({ ...llave, id: (await derivar(nuevaClave())).id }, bulto), "ni pegado a otro id");
  const tocado = bulto.slice();
  tocado[20] ^= 1;
  await assert.rejects(descifrar(llave, tocado), "si se tocó, no se abre");
});

test("el link: la clave va después del #, y se lee del link entero, con espacios o sola", () => {
  const clave = "AbCdEfGhIjKlMnOpQrStUv";
  const link = linkDe("https://pathsto.org", "/en", clave);
  assert.equal(link, `https://pathsto.org/en/avance/#${clave}`);
  assert.equal(claveDeTexto(link), clave);
  assert.equal(claveDeTexto(`  https://pathsto.org/avance/#${clave.slice(0, 10)}\n${clave.slice(10)} `), clave);
  assert.equal(claveDeTexto(clave), clave);
  assert.equal(claveDeTexto("https://pathsto.org/avance/"), null);
  assert.equal(claveDeTexto(`https://pathsto.org/avance/#${clave}x`), null);
});
