// Las métricas sin mirar personas (docs/metricas.md): qué acepta la API y qué muestra a cualquiera. Sin base.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerEventos, publicable, publicables, resumen, MAX_EVENTOS, MENOS, type Fila } from "../src/metricas.ts";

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

test("resumen: ningún número menor a 20 se ve, tampoco despejado de otros, y el orden no delata a los chicos", () => {
  // Como llegan de publicables(): ya en decenas.
  const filas: Fila[] = [
    { tipo: "vista", clave: "/b/", n: 10 },
    { tipo: "vista", clave: "/a/", n: 0 },
    { tipo: "vista", clave: "/c/", n: 400 },
    { tipo: "vista", clave: "/d/", n: 20 },
    { tipo: "paso", clave: "x/m/01#02-lectura", n: 10 },
    { tipo: "paso", clave: "x/m/01#01-previa", n: 30 },
    { tipo: "pregunta", clave: "x/m/vf#a", n: 200, valor: "bien" },
    { tipo: "pregunta", clave: "x/m/vf#a", n: 10, valor: "mal" },
    { tipo: "pregunta", clave: "x/m/vf#b", n: 20, valor: "bien" },
    { tipo: "pregunta", clave: "x/m/vf#b", n: 60, valor: "mal" },
    { tipo: "pregunta", clave: "x/m/vf#c", n: 30, valor: "bien" },
    { tipo: "pregunta", clave: "x/m/vf#c", n: 30, valor: "no-se" },
    { tipo: "lcp", clave: "tactil", valor: "hasta-2.5s", n: 120 },
    { tipo: "lcp", clave: "tactil", valor: "mas", n: 10 },
  ].map((f) => ({ valor: "", ...f }));
  const r = resumen(filas);
  assert.deepEqual(r.vistas, [
    { clave: "/c/", n: 400 },
    { clave: "/d/", n: 20 },
    { clave: "/a/", n: MENOS },
    { clave: "/b/", n: MENOS },
  ]);
  assert.deepEqual(r.pasos, [{ clase: "x/m/01", pasos: [{ paso: "01-previa", n: 30 }, { paso: "02-lectura", n: MENOS }] }]);
  assert.deepEqual(r.preguntas, [
    { clave: "x/m/vf#b", respuestas: { bien: 20, mal: 60 }, fallas: 0.75 },
    { clave: "x/m/vf#c", respuestas: { bien: 30, "no-se": 30 }, fallas: 0.5 },
    // Con un número chico, la parte de fallas diría cuánto es: no se calcula.
    { clave: "x/m/vf#a", respuestas: { bien: 200, mal: MENOS }, fallas: null },
  ]);
  assert.deepEqual(r.velocidad, { lcp: { tactil: { "hasta-2.5s": 120, mas: MENOS } }, inp: {} });
});

test("publicable: una decena cerca del total, siempre la misma para esa fila y esa semana, y en promedio el total real", async () => {
  const f = (clave: string, n: number): Fila => ({ tipo: "vista", clave, valor: "", n });
  for (const n of [0, 3, 10, 17, 20, 253]) {
    const p = await publicable("clave", "2026-12-07", f("/", n));
    assert.equal(p % 10, 0);
    assert.ok(p === Math.floor(n / 10) * 10 || p === Math.floor(n / 10) * 10 + 10, `${n} → ${p}`);
    assert.equal(await publicable("clave", "2026-12-07", f("/", n)), p, "siempre el mismo");
  }
  // Sobre muchas filas, el promedio de lo publicado es el total real (el corrimiento es parejo de 0 a 9).
  const ps = await Promise.all(Array.from({ length: 2000 }, (_, i) => publicable("clave", "2026-12-07", f(`/p${i}/`, 23))));
  const promedio = ps.reduce((s, p) => s + p, 0) / ps.length;
  assert.ok(Math.abs(promedio - 23) < 0.6, `promedio ${promedio}`);
  // El ataque de mandar eventos a mano: quien suma 15 a una clave ve una decena que depende del número secreto. Para
  // cualquier cantidad real k, lo que puede ver con k y con k + 1 se pisa: lo que ve no dice cuántos había (un evento
  // real de más cambia lo publicado solo con una de cada diez claves).
  const vistos = async (reales: number) =>
    new Set(await Promise.all(Array.from({ length: 100 }, (_, i) => `s${i}`).map(async (sec) => resumen(await publicables(sec, "2026-12-07", [f("/x/", reales + 15)])).vistas[0].n)));
  for (let k = 0; k < 9; k++) {
    const [a, b] = [await vistos(k), await vistos(k + 1)];
    assert.ok([...a].some((v) => b.has(v)), `con ${k} y ${k + 1} reales se ve lo mismo`);
  }
  // Y con 10 en total (3 reales + 7 a mano), nunca se ve.
  for (const sec of ["s1", "s2", "s3", "s4"]) assert.equal(resumen(await publicables(sec, "2026-12-07", [f("/x/", 10)])).vistas[0].n, MENOS);
});
