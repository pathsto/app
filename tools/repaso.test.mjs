// La cola de repaso y lo demostrado por criterio de Mi avance (site/src/lib/repaso.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AFIRMACIONES_POR_REPASO,
  INTERVALOS_REPASO,
  colaDeRepaso,
  dia,
  diasEntre,
  evidenciaCasos,
  evidenciaVf,
  juntarRespuestas,
  leerRespuestasVf,
  proponer,
  repartir,
  resultadosCasos,
  resultadosVf,
  sumarDias,
} from "../site/src/lib/repaso.ts";

// Mediodía local de un día, para que la zona horaria no lo corra.
const el = (d) => new Date(`${d}T12:00:00`).toISOString();
const vf = (id, fecha, respuestas, repaso = false) => ({ id, fecha: el(fecha), repaso, respuestas });

test("los intervalos están en una sola constante y empiezan a 1 día y siguen a 7", () => {
  assert.deepEqual(INTERVALOS_REPASO.slice(0, 2), [1, 7]);
  assert.ok(AFIRMACIONES_POR_REPASO >= 1);
});

test("días: sumar y contar cruzando meses y años", () => {
  assert.equal(sumarDias("2026-12-28", 7), "2027-01-04");
  assert.equal(sumarDias("2026-03-01", -1), "2026-02-28");
  assert.equal(diasEntre("2026-12-28", "2027-01-04"), 7);
  assert.equal(dia("no es fecha"), "");
});

test("un error o «No sé» pone el criterio en la cola para el día siguiente; lo que estuvo todo bien, no", () => {
  const cola = colaDeRepaso(resultadosVf([vf("a", "2026-12-15", { "vf-a-01": "bien", "vf-a-02": "mal", "vf-b-01": "bien", "vf-c-01": "no-se" })]));
  assert.deepEqual(
    cola.map((r) => [r.criterio, r.fase, r.proxima, r.desde]),
    [
      ["vf-a", 0, "2026-12-16", "2026-12-15"],
      ["vf-c", 0, "2026-12-16", "2026-12-15"],
    ],
  );
  assert.deepEqual(cola[0].fallados, ["vf-a-02"]);
  assert.deepEqual(cola[0].vistos, ["vf-a-01", "vf-a-02"]);
});

test("acertarlo el día que toca lo espacia (1, 7, 21 días) y acertar el último lo saca de la cola", () => {
  const r = [vf("a", "2026-12-15", { "vf-a-01": "mal" })];
  r.push(vf("b", "2026-12-16", { "vf-a-02": "bien" }, true));
  let cola = colaDeRepaso(resultadosVf(r));
  assert.deepEqual([cola[0].fase, cola[0].proxima], [1, "2026-12-23"]);
  r.push(vf("c", "2026-12-24", { "vf-a-03": "bien" }, true));
  cola = colaDeRepaso(resultadosVf(r));
  assert.deepEqual([cola[0].fase, cola[0].proxima], [2, "2027-01-14"]);
  r.push(vf("d", "2027-01-14", { "vf-a-04": "bien" }, true));
  assert.deepEqual(colaDeRepaso(resultadosVf(r)), []);
});

test("equivocarse lo vuelve al primer intervalo; acertar antes de tiempo o repitiendo solo lo que tuvo mal no lo mueve", () => {
  const r = [vf("a", "2026-12-15", { "vf-a-01": "mal" }), vf("b", "2026-12-16", { "vf-a-02": "bien" }, true)];
  r.push(vf("c", "2026-12-18", { "vf-a-03": "bien" }, true)); // antes del 23: no cuenta
  let cola = colaDeRepaso(resultadosVf(r));
  assert.deepEqual([cola[0].fase, cola[0].proxima], [1, "2026-12-23"]);
  r.push(vf("d", "2026-12-23", { "vf-a-01": "bien" }, true)); // la misma que tuvo mal: no alcanza
  cola = colaDeRepaso(resultadosVf(r));
  assert.deepEqual([cola[0].fase, cola[0].proxima], [1, "2026-12-23"]);
  r.push(vf("e", "2026-12-23", { "vf-a-04": "no-se" }, true));
  cola = colaDeRepaso(resultadosVf(r));
  assert.deepEqual([cola[0].fase, cola[0].proxima, cola[0].desde], [0, "2026-12-24", "2026-12-15"]);
});

test("los intervalos se pueden cambiar", () => {
  const r = resultadosVf([vf("a", "2026-12-15", { "vf-a-01": "mal" })]);
  assert.equal(colaDeRepaso(r, [3, 10])[0].proxima, "2026-12-18");
});

test("repartir: lo que toca hoy (o ya tocaba) y lo que viene", () => {
  const cola = colaDeRepaso(resultadosVf([vf("a", "2026-12-10", { "vf-a-01": "mal" }), vf("b", "2026-12-15", { "vf-b-01": "mal" })]));
  const { hoy, despues } = repartir(cola, new Date(el("2026-12-15")));
  assert.deepEqual(hoy.map((r) => r.criterio), ["vf-a"]);
  assert.deepEqual(despues.map((r) => r.criterio), ["vf-b"]);
});

test("proponer: primero lo que no vio, después lo que tuvo bien y lo que tuvo mal solo si no queda otra", () => {
  const ya = { vistos: ["1", "2", "3"], fallados: ["1"] };
  const dos = proponer(["1", "2", "3", "4"], ya, 2);
  assert.equal(dos[0], "4");
  assert.ok(["2", "3"].includes(dos[1]));
  assert.ok(["2", "3"].includes(proponer(["1", "2", "3"], ya, 1)[0]));
  assert.deepEqual(proponer(["1"], ya, 2), ["1"]);
  assert.equal(proponer(["a", "b"], undefined, 5).length, 2);
});

// Una lista con tres criterios; el 0 y el 2 son esenciales. Casos A y su variante A2, B y B2.
const regla = {
  verdaderoFalso: false,
  pares: [
    { caso: "A", variante: "A2" },
    { caso: "B", variante: "B2" },
  ],
  criterios: [
    { logrado: [1], destacado: [2] },
    { logrado: [3], destacado: [] },
    { logrado: [4, 5], destacado: [] },
  ],
  esenciales: [0, 2],
  desafios: [],
};
const intento = (id, caso, fecha, casillas) => ({ id, caso, fecha: el(fecha), casillas, confianza: [] });

test("casos: un criterio esencial en «todavía no» entra en la cola, y lo saca otro caso logrado el día que toca", () => {
  const intentos = [intento("1", "A", "2026-12-15", { 1: "frase", 4: "frase" })];
  let cola = colaDeRepaso(resultadosCasos(regla, intentos));
  assert.deepEqual(cola.map((r) => [r.tipo, r.criterio, r.proxima, r.fallados]), [["casos", "2", "2026-12-16", ["A"]]]);
  assert.equal(proponer(["A", "A2", "B", "B2"], cola[0], 1)[0] !== "A", true, "propone otro caso");
  // El mismo caso al día siguiente no cuenta: ya vio «Para comparar».
  intentos.push(intento("2", "A", "2026-12-16", { 1: "f", 4: "f", 5: "f" }));
  assert.equal(colaDeRepaso(resultadosCasos(regla, intentos))[0].fase, 0);
  intentos.push(intento("3", "B", "2026-12-16", { 1: "f", 4: "f", 5: "f" }));
  cola = colaDeRepaso(resultadosCasos(regla, intentos));
  assert.deepEqual([cola[0].fase, cola[0].proxima], [1, "2026-12-23"]);
  // La práctica no cuenta, ni para entrar ni para salir.
  assert.deepEqual(colaDeRepaso(resultadosCasos(regla, [intento("4", "practica", "2026-12-15", {})])), []);
});

test("casos: sin esenciales marcados, cuentan todos los criterios", () => {
  const cola = colaDeRepaso(resultadosCasos({ ...regla, esenciales: [] }, [intento("1", "A", "2026-12-15", { 1: "f", 4: "f", 5: "f" })]));
  assert.deepEqual(cola.map((r) => r.criterio), ["1"]);
});

test("leer y juntar respuestas: tolera lo que no tiene forma y no repite ids", () => {
  assert.equal(leerRespuestasVf({ id: "a", fecha: "ayer", respuestas: { x: "bien" } }), null);
  assert.equal(leerRespuestasVf({ id: "a", fecha: el("2026-12-15"), respuestas: { x: "tal vez" } }), null);
  assert.deepEqual(leerRespuestasVf({ id: "a", fecha: el("2026-12-15"), respuestas: { x: "bien", y: 3 } }).respuestas, { x: "bien" });
  const a = vf("a", "2026-12-15", { x: "bien" });
  const b = vf("b", "2026-12-14", { x: "mal" });
  assert.deepEqual(juntarRespuestas([a], [a, b]).map((r) => r.id), ["b", "a"]);
});

test("lo demostrado del verdadero o falso: la última vez y en cuántos días distintos todo bien", () => {
  const r = [
    vf("a", "2026-12-10", { "vf-a-01": "bien", "vf-a-02": "bien", "vf-b-01": "mal" }),
    vf("b", "2026-12-10", { "vf-a-03": "bien" }, true),
    vf("c", "2026-12-12", { "vf-a-01": "bien", "vf-a-04": "no-se" }),
  ];
  const [a, b, c] = evidenciaVf(["vf-a", "vf-b", "vf-c"], r);
  assert.deepEqual(a.ultima, { fecha: el("2026-12-12"), bien: 1, mal: 0, noSe: 1 });
  assert.equal(a.diasSinError, 1);
  assert.deepEqual([b.ultima.mal, b.diasSinError], [1, 0]);
  assert.deepEqual(c, { criterio: "vf-c", ultima: null, diasSinError: 0 });
});

test("lo demostrado en los casos: en qué casos distintos quedó logrado y cómo quedó la última vez", () => {
  const intentos = [
    intento("1", "A", "2026-12-10", { 1: "f", 3: "f" }),
    intento("2", "A", "2026-12-11", { 1: "f" }),
    intento("3", "B2", "2026-12-12", { 3: "f" }),
    intento("4", "practica", "2026-12-13", { 1: "f", 3: "f", 4: "f", 5: "f" }),
  ];
  const [c0, c1, c2] = evidenciaCasos(regla, intentos);
  assert.deepEqual(c0.logrado, [{ caso: "A", fecha: el("2026-12-10") }]);
  assert.equal(c0.ultimo.nivel, "todavia-no");
  assert.deepEqual(c1.logrado.map((x) => x.caso), ["A", "B2"]);
  assert.deepEqual(c2.logrado, []);
  assert.deepEqual(c2.ultimo, { caso: "B2", fecha: el("2026-12-12"), nivel: "todavia-no" });
});

test("criterios flojos (el mínimo por criterio del verdadero o falso): se marcan, y un repaso fallado no les saca la marca", () => {
  // Mínimo 1: vf-a suma 1 − 1 = 0 (flojo); vf-b suma 1 + 1 − 1 = 1 (alcanza, pero tuvo un error: igual entra).
  const r = [vf("a", "2026-12-15", { "vf-a-01": "bien", "vf-a-02": "mal", "vf-b-01": "bien", "vf-b-02": "bien", "vf-b-03": "mal" })];
  let cola = colaDeRepaso(resultadosVf(r, 1));
  assert.deepEqual(cola.map((x) => [x.criterio, x.flojo]), [["vf-a", true], ["vf-b", false]]);
  r.push(vf("b", "2026-12-16", { "vf-a-03": "no-se" }, true));
  cola = colaDeRepaso(resultadosVf(r, 1));
  assert.equal(cola.find((x) => x.criterio === "vf-a").flojo, true);
  assert.equal(colaDeRepaso(resultadosVf(r)).find((x) => x.criterio === "vf-a").flojo, false, "sin el mínimo no se sabe");
});
