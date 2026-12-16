// Las métricas sin mirar personas (docs/metricas.md): qué acepta la API y qué muestra a cualquiera. Sin base.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerEventos, resumen, MAX_EVENTOS, MENOS, type Fila } from "../src/metricas.ts";

test("leerEventos: solo formas conocidas, cada una una vez, y como mucho 50 por pedido", () => {
  const buenos = [
    ["vista", "/"],
    ["vista", "/ciberseguridad/materias/redes/03/"],
    ["paso", "ciberseguridad/redes/03#04-autoevaluacion"],
    ["pregunta", "base/logica/01#p1", "bien"],
    ["pregunta", "ciberseguridad/redes/vf#rec-07", "no-se"],
    ["pregunta", "ciberseguridad/redes/01#abierta", "a-medias"],
    ["lcp", "tactil", "hasta-2.5s"],
    ["inp", "puntero", "mas"],
  ];
  assert.deepEqual(
    leerEventos({ eventos: buenos })!.map((e) => [e.tipo, e.clave, e.valor]),
    buenos.map(([t, c, v = ""]) => [t, c, v]),
  );
  const malos = [
    ["vista", "/con?consulta/"],
    ["vista", "/sin-barra"],
    ["vista", "/MAYUSCULAS/"],
    ["vista", "/" + "a/".repeat(9)],
    ["vista", "/", "algo"],
    ["paso", "ciberseguridad/redes/03#autoevaluacion"],
    ["pregunta", "ciberseguridad/redes/03#p1", "quizás"],
    ["pregunta", "ciberseguridad/redes/03#p1"],
    ["lcp", "telefono", "mas"],
    ["inp", "tactil", "hasta-4s"],
    ["ip", "203.0.113.1"],
    ["constructor", "x"],
    ["vista"],
    "vista",
    { tipo: "vista" },
    ["vista", "/", "", "extra"],
  ];
  assert.deepEqual(leerEventos({ eventos: malos }), []);
  // Repetir un evento en el pedido no suma más.
  assert.equal(leerEventos({ eventos: [["vista", "/"], ["vista", "/"], ["vista", "/", ""]] })!.length, 1);
  assert.equal(leerEventos({ eventos: Array(MAX_EVENTOS + 1).fill(["vista", "/"]) }), null);
  assert.equal(leerEventos({ eventos: "todo" }), null);
  assert.equal(leerEventos(null), null);
});

test("resumen: ningún número menor a 10 se ve, tampoco despejado de otros, y el orden no delata a los chicos", () => {
  const filas: Fila[] = [
    { tipo: "vista", clave: "/b/", n: 3 },
    { tipo: "vista", clave: "/a/", n: 1 },
    { tipo: "vista", clave: "/c/", n: 40 },
    { tipo: "vista", clave: "/d/", n: 10 },
    { tipo: "paso", clave: "x/m/01#02-lectura", n: 9 },
    { tipo: "paso", clave: "x/m/01#01-previa", n: 30 },
    { tipo: "pregunta", clave: "x/m/vf#a", n: 20, valor: "bien" },
    { tipo: "pregunta", clave: "x/m/vf#a", n: 2, valor: "mal" },
    { tipo: "pregunta", clave: "x/m/vf#b", n: 10, valor: "bien" },
    { tipo: "pregunta", clave: "x/m/vf#b", n: 30, valor: "mal" },
    { tipo: "pregunta", clave: "x/m/vf#c", n: 15, valor: "bien" },
    { tipo: "pregunta", clave: "x/m/vf#c", n: 15, valor: "no-se" },
    { tipo: "lcp", clave: "tactil", valor: "hasta-2.5s", n: 12 },
    { tipo: "lcp", clave: "tactil", valor: "mas", n: 1 },
  ].map((f) => ({ valor: "", ...f }));
  const r = resumen(filas);
  assert.deepEqual(r.vistas, [
    { clave: "/c/", n: 40 },
    { clave: "/d/", n: 10 },
    { clave: "/a/", n: MENOS },
    { clave: "/b/", n: MENOS },
  ]);
  assert.deepEqual(r.pasos, [{ clase: "x/m/01", pasos: [{ paso: "01-previa", n: 30 }, { paso: "02-lectura", n: MENOS }] }]);
  assert.deepEqual(r.preguntas, [
    { clave: "x/m/vf#b", respuestas: { bien: 10, mal: 30 }, fallas: 0.75 },
    { clave: "x/m/vf#c", respuestas: { bien: 15, "no-se": 15 }, fallas: 0.5 },
    // Con un número chico, la parte de fallas diría cuánto es: no se calcula.
    { clave: "x/m/vf#a", respuestas: { bien: 20, mal: MENOS }, fallas: null },
  ]);
  assert.deepEqual(r.velocidad, { lcp: { tactil: { "hasta-2.5s": 12, mas: MENOS } }, inp: {} });
  assert.ok(!JSON.stringify(r).match(/"n":[0-9](?![0-9])/), "ningún n de un dígito");
});
