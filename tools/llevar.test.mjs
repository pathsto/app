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
  assert.deepEqual(leer("gufa:e:contar/desafios").pasadas, [{ desafio: 1, fecha: "2026-05-01T00:00:00.000Z", salida: "" }, { desafio: 2, fecha: "2026-05-03T00:00:00.000Z", salida: "otra" }], "de cada desafío, la prueba más nueva");
  assert.deepEqual(juntar(avance, remoto).cambiadas, []);
});

test("que un tramo está aprobado viaja, y al juntar queda la fecha más vieja", () => {
  const k = "gufa:e:contar/evaluacion:aprobada";
  const con = (...marcas) => ({ [k]: J({ marcas }) });
  const vieja = { fecha: "2026-05-01T00:00:00.000Z" }, nueva = { fecha: "2026-06-01T00:00:00.000Z" }, tramo = { fecha: "2026-04-01T00:00:00.000Z", clases: [1, 2] };
  assert.ok(esDelAvance(k), "también se borra con lo demás al salir (sesion-cliente.ts)");
  for (const [l, r] of [[vieja, nueva], [nueva, vieja]]) {
    const { avance } = juntar(con(l), con(r));
    assert.deepEqual(JSON.parse(avance[k]), { marcas: [vieja] });
    assert.deepEqual(juntar(avance, con(r)).cambiadas, [], "la segunda vez no cambia nada");
  }
  assert.deepEqual(JSON.parse(juntar(con(nueva), con(tramo)).avance[k]), { marcas: [nueva, tramo] }, "lo que cubre otra cosa no se mezcla");
  assert.deepEqual(juntar({}, con(vieja)).avance, con(vieja));
  assert.deepEqual(JSON.parse(juntar(con(nueva), { [k]: J({ marcas: [{ fecha: "x" }] }) }).avance[k]), { marcas: [nueva] });
  assert.deepEqual(leerArchivo(J(archivoDe(con(vieja)))), con(vieja), "va en el respaldo");
});

test("de un intento repetido queda el que dice qué cubría la evaluación, esté de qué lado esté", () => {
  const k = "gufa:e:contar/evaluacion:intentos", sin = { id: "x", fecha: "2026-05-01T00:00:00.000Z" }, con = { ...sin, cubre: "todo" };
  for (const [l, r] of [[sin, con], [con, sin]]) assert.deepEqual(JSON.parse(juntar({ [k]: J({ intentos: [l] }) }, { [k]: J({ intentos: [r] }) }).avance[k]).intentos, [con]);
  // Igual con lo que midió, sin perder qué cubría.
  const v = k.replace(":intentos", ""), midio = { niveles: true, clases: [1], criterios: { "vf-a": 1 } }, dice = { ...con, midio };
  for (const [l, r, queda] of [[con, dice, dice], [dice, con, dice], [con, { ...sin, midio }, con]]) assert.deepEqual(JSON.parse(juntar({ [v]: J({ intentos: [l] }) }, { [v]: J({ intentos: [r] }) }).avance[v]).intentos, [queda]);
});

test("entregas: de dos distintas queda la más nueva, aunque sea la de allá; sin fecha, gana la que la tiene", () => {
  const clase = (entregas, entregadas) => J({ completos: ["p"], fechas: {}, entregas, ...(entregadas ? { entregadas } : {}), autoev: {} });
  // Este navegador tiene la v1 vieja; el servidor, la v2. Juntar no puede volver a la v1.
  const v1 = clase({ p: "v1", q: "solo acá" }, { p: "2026-05-01T00:00:00.000Z", q: "2026-05-01T00:00:00.000Z" });
  const v2 = clase({ p: "v2" }, { p: "2026-05-02T00:00:00.000Z" });
  let r = juntar({ "gufa:e:x/01": v1 }, { "gufa:e:x/01": v2 });
  let e = JSON.parse(r.avance["gufa:e:x/01"]);
  assert.deepEqual(e.entregas, { p: "v2", q: "solo acá" });
  assert.deepEqual(e.entregadas, { p: "2026-05-02T00:00:00.000Z", q: "2026-05-01T00:00:00.000Z" });
  assert.deepEqual(juntar(r.avance, { "gufa:e:x/01": v2 }).cambiadas, [], "se puede repetir");
  // Al revés: la nueva está acá y la vieja allá; queda la de acá y al servidor sube la nueva.
  e = JSON.parse(juntar({ "gufa:e:x/01": v2 }, { "gufa:e:x/01": v1 }).avance["gufa:e:x/01"]);
  assert.equal(e.entregas.p, "v2");
  // Una entrega de antes (sin fecha) pierde contra una con fecha, de cualquier lado; sin fecha en los dos, la de acá.
  assert.equal(JSON.parse(juntar({ "gufa:e:x/01": clase({ p: "vieja" }) }, { "gufa:e:x/01": v2 }).avance["gufa:e:x/01"]).entregas.p, "v2");
  assert.equal(JSON.parse(juntar({ "gufa:e:x/01": v2 }, { "gufa:e:x/01": clase({ p: "vieja" }) }).avance["gufa:e:x/01"]).entregas.p, "v2");
  assert.equal(JSON.parse(juntar({ "gufa:e:x/01": clase({ p: "acá" }) }, { "gufa:e:x/01": clase({ p: "allá" }) }).avance["gufa:e:x/01"]).entregas.p, "acá");
  // Misma fecha: la de acá.
  const empate = clase({ p: "otra" }, { p: "2026-05-02T00:00:00.000Z" });
  assert.equal(JSON.parse(juntar({ "gufa:e:x/01": v2 }, { "gufa:e:x/01": empate }).avance["gufa:e:x/01"]).entregas.p, "v2");
});

test("repasos de cápsulas: de cada uno, la fecha más nueva y su respuesta", () => {
  const unidad = (fecha, respuesta) => J({ completos: ["leer"], fechas: {}, entregas: {}, autoev: { "repaso-1-0-p": { respuesta, correcta: null } }, repasos: { "repaso-1-0-p": fecha } });
  const viejo = unidad("2026-05-01T00:00:00.000Z", "antes");
  const nuevo = unidad("2026-05-08T00:00:00.000Z", "después");
  for (const [local, remoto] of [[viejo, nuevo], [nuevo, viejo]]) {
    const { avance } = juntar({ "gufa:c:mirar/01": local }, { "gufa:c:mirar/01": remoto });
    const e = JSON.parse(avance["gufa:c:mirar/01"]);
    assert.equal(e.repasos["repaso-1-0-p"], "2026-05-08T00:00:00.000Z");
    assert.equal(e.autoev["repaso-1-0-p"].respuesta, "después");
    assert.deepEqual(juntar(avance, { "gufa:c:mirar/01": remoto }).cambiadas, []);
  }
});

test("desmarcar un desafío viaja: la marca con fecha le gana a una prueba más vieja, y una prueba más nueva le gana a la marca", () => {
  const k = "gufa:e:contar/desafios";
  const pasado = J({ pasadas: [{ desafio: 1, fecha: "2026-05-01T00:00:00.000Z", salida: "ok" }, { desafio: 2, fecha: "2026-05-01T00:00:00.000Z", salida: "" }] });
  const desmarcado = J({ pasadas: [{ desafio: 2, fecha: "2026-05-01T00:00:00.000Z", salida: "" }], desmarcadas: [{ desafio: 1, fecha: "2026-05-02T00:00:00.000Z" }] });
  for (const [local, remoto] of [[pasado, desmarcado], [desmarcado, pasado]]) {
    const { avance } = juntar({ [k]: local }, { [k]: remoto });
    const d = JSON.parse(avance[k]);
    assert.deepEqual(d.pasadas.map((p) => p.desafio), [2], "el desmarcado no llegó");
    assert.deepEqual(d.desmarcadas, [{ desafio: 1, fecha: "2026-05-02T00:00:00.000Z" }], "la marca tiene que seguir viajando");
    assert.deepEqual(juntar(avance, { [k]: remoto }).cambiadas, []);
  }
  // Volver a marcarlo después: la prueba nueva gana y la marca se va.
  const otraVez = J({ pasadas: [{ desafio: 1, fecha: "2026-05-03T00:00:00.000Z", salida: "de nuevo" }, { desafio: 2, fecha: "2026-05-01T00:00:00.000Z", salida: "" }] });
  const d = JSON.parse(juntar({ [k]: desmarcado }, { [k]: otraVez }).avance[k]);
  assert.deepEqual(d.pasadas.map((p) => [p.desafio, p.salida]), [[1, "de nuevo"], [2, ""]]);
  assert.ok(!("desmarcadas" in d));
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
  assert.deepEqual(clase.entregadas, { practica: "2026-03-02T00:00:00.000Z" }, "con su fecha, para juntarla con otra");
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
  assert.equal(link, `https://pathsto.org/en/mi-avance/#${clave}`);
  assert.equal(claveDeTexto(link), clave);
  assert.equal(claveDeTexto(`  https://pathsto.org/mi-avance/#${clave.slice(0, 10)}\n${clave.slice(10)} `), clave);
  assert.equal(claveDeTexto(clave), clave);
  assert.equal(claveDeTexto("https://pathsto.org/mi-avance/"), null);
  assert.equal(claveDeTexto(`https://pathsto.org/mi-avance/#${clave}x`), null);
});

test("ocultar las clases para profundizar no entra en el avance que se lleva con la llave ni en el archivo", () => {
  const avance = [["gufa:ejemplo:contar/01", JSON.stringify({ completos: ["previa"] })]];
  assert.deepEqual(avanceDe([...avance, ["gufa-profundizar-ejemplo", "no"]]), avanceDe(avance));
});
