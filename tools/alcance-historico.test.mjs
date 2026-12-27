// Lo guardado de una evaluación que decía cubrir más clases de las que cubría (tools/alcance-historico.mjs, conAlcance).
import { test } from "node:test";
import assert from "node:assert/strict";
import { alcanceHistorico, exigeClases } from "./alcance-historico.mjs";
import { aprobadaHistorica, conAlcance, evaluadasConHistorica, faltaParaAprobar, superaLaHistorica } from "../site/src/lib/aprobacion.ts";
import { avanceDeCarrera } from "../site/src/lib/avance.ts";

const h = alcanceHistorico("ciberseguridad", "seguridad-agentes"), LAS_15 = Array.from({ length: 15 }, (_, i) => i + 1);
const fecha = "2026-12-27T03:10:00.000Z", prueba = { fecha, puntaje: 28, total: 28, aprueba: 23, criterios: 7, minimo: 2, cubre: "todo" };
const congelar = (x) => { for (const v of Object.values(x)) if (v && typeof v === "object") congelar(v); return Object.freeze(x); };
const leer = (d) => conAlcance(h, congelar({ vf: [], intentos: [], aprobadas: [], ...d }));

test("vale solo para ese tramo de ese camino", () => {
  assert.deepEqual(h.clases, [1, 2, 3, 4, 5, 6, 7]);
  for (const [a, m] of [["base", "seguridad-agentes"], ["ciberseguridad", "agentes"], ["ciberseguridad", "constructor"], ["", "toString"]]) assert.deepEqual([alcanceHistorico(a, m), exigeClases(a, m)], [undefined, false], `${a}/${m}`);
});

test("un intento que no nombra sus clases es de la lista de entonces; uno que las nombra queda igual", () => {
  const intentos = [{ cubre: "todo" }, {}, { cubre: "cualquier cosa" }, { cubre: LAS_15 }, { cubre: [1, 2] }];
  for (const cual of ["vf", "intentos"]) assert.deepEqual(leer({ [cual]: intentos })[cual].map((i) => i.cubre), [h.clases, h.clases, h.clases, LAS_15, [1, 2]]);
  assert.deepEqual(leer({ vf: [null] }).vf, [null], "lo que no tiene forma pasa igual");
});

test("una aprobación del tramo dice qué se evaluó solo con la firma de aquella prueba", () => {
  const de = (m) => leer({ aprobadas: [{ fecha, ...m }] }).aprobadas[0];
  const { cubre: _, ...sinCubre } = prueba;
  for (const p of [prueba, sinCubre]) assert.deepEqual([de({ prueba: p }).historica, de({ prueba: p }).clases], [true, h.clases]);
  for (const p of [undefined, { ...prueba, total: 60 }, { ...prueba, criterios: 15 }, { ...prueba, aprueba: 20 }, { ...prueba, cubre: LAS_15 }]) assert.deepEqual([de({ prueba: p }).historica, de({ prueba: p }).clases], [true, []]);
  for (const m of [{ clases: h.clases, prueba }, { clases: LAS_15, prueba }]) assert.deepEqual(de(m), { fecha, ...m }, "las que dicen sus clases quedan igual");
  // Salió de intentos que no cubrían lo mismo: el tramo se conserva, y no se sabe qué se evaluó, tampoco con la firma.
  assert.deepEqual(de({ sinCubre: true, prueba }), { fecha, sinCubre: true, prueba, clases: [], historica: true });
  const una = leer({ aprobadas: [{ fecha, prueba }] });
  assert.deepEqual(conAlcance(h, una), una, "leerla dos veces da lo mismo");
});

const regla = (clases) => ({ verdaderoFalso: true, pares: [], criterios: [], esenciales: [], clases });
const deLas = (n) => Array.from({ length: n }, (_, i) => i + 1);
const plan = (r) => [
  { id: "sa", titulo: "SA", paso: 1, requiere: [], href: "/", ambito: "c", clasesEnPrograma: 15, clases: LAS_15.map((numero) => ({ id: `sa/${numero}`, numero, pasos: 2 })), evaluacion: r },
  { id: "otro", titulo: "Otro", paso: 2, requiere: ["sa"], href: "/", ambito: "c", clasesEnPrograma: 1, clases: [{ id: "otro/01", numero: 1, pasos: 1 }] },
];
const con = (...marcas) => ({ verdaderoFalso: false, intentos: [], desafios: [], ...leer({ aprobadas: marcas }) });
const avance = (r, datos, hechas = []) => avanceDeCarrera(plan(r), (_, c) => (hechas.includes(Number(c.split("/")[1])) ? 2 : 0), (_, m) => (m === "sa" ? datos : undefined));

test("la aprobación histórica conserva el tramo y lo que habilita, y no aprueba la evaluación ampliada", () => {
  const suya = { fecha, prueba }, datos = con(suya);
  for (const [r, falta] of [[regla(h.clases), []], [regla(LAS_15), ["verdadero-falso"]]]) {
    assert.deepEqual(faltaParaAprobar(r, datos), falta);
    const a = avance(r, datos), sa = a.get("sa");
    assert.deepEqual([sa.estado, sa.evaluadas.clases, sa.clasesHechas, sa.pasosHechos, a.get("otro").estado], ["aprobada", h.clases, 0, 0, "disponible"]);
  }
  // Con una aprobación de las 15, se muestra esa. Una de las clases 1 a 7, no: el tramo sigue aprobado por la histórica.
  assert.equal(superaLaHistorica(regla(LAS_15), con(suya, { fecha, clases: LAS_15 })), true);
  assert.equal(superaLaHistorica(regla(h.clases), con(suya, { fecha, clases: h.clases })), false);
  assert.equal(superaLaHistorica(regla(LAS_15), con(suya, { fecha, clases: LAS_15, sinCubre: true })), false);
  const genuina = avance(regla(LAS_15), con(suya, { fecha, clases: LAS_15 })).get("sa");
  assert.deepEqual([genuina.estado, genuina.evaluadas, genuina.tramo.clases], ["aprobada", undefined, LAS_15]);
  assert.equal(aprobadaHistorica({ aprobadas: [{ fecha }] }), undefined, "sin leer con el alcance no hay históricas");
});

test("sin comprobar qué cubría, la aprobación conserva el tramo y no aprueba ninguna evaluación", () => {
  const datos = con({ fecha, sinCubre: true, prueba });
  for (const n of [7, 10, 15]) {
    const a = avance(regla(deLas(n)), datos), sa = a.get("sa");
    assert.deepEqual(faltaParaAprobar(regla(deLas(n)), datos), ["verdadero-falso"], `1 a ${n}`);
    assert.deepEqual([sa.estado, sa.evaluadas, sa.aprobadaAntes, sa.tramo, sa.clasesHechas, a.get("otro").estado], ["aprobada", { clases: [], corregida: false }, fecha, undefined, 0, "disponible"], `1 a ${n}`);
  }
});

test("con una aprobación de más clases, pero no de todas, dice esas: con la evaluación de entonces y después de ampliarla", () => {
  const suya = { fecha, prueba }, hasta10 = { fecha, clases: deLas(10) };
  assert.deepEqual(evaluadasConHistorica(con(suya)), { clases: h.clases, corregida: true });
  assert.deepEqual(evaluadasConHistorica(con(suya, { fecha, clases: h.clases })), { clases: h.clases, corregida: true });
  assert.deepEqual(evaluadasConHistorica(con(suya, { ...hasta10, sinCubre: true })), { clases: h.clases, corregida: true }, "una sin comprobar no suma");
  assert.deepEqual(evaluadasConHistorica(con({ fecha }, { fecha, clases: h.clases })), { clases: h.clases, corregida: false }, "la histórica no dice qué se evaluó y la otra sí");
  assert.equal(evaluadasConHistorica(con(hasta10)), undefined);
  for (const dos of [[hasta10, { fecha, clases: deLas(12) }], [{ fecha, clases: deLas(12) }, hasta10]]) assert.deepEqual(evaluadasConHistorica(con(suya, ...dos)).clases, deLas(12), "de dos, la que más cubre");
  for (const [n, supera] of [[10, true], [15, false]]) {
    assert.equal(superaLaHistorica(regla(deLas(n)), con(suya, hasta10)), supera, `1 a ${n}`);
    const sa = avance(regla(deLas(n)), con(suya, hasta10)).get("sa");
    assert.deepEqual([sa.estado, sa.evaluadas, sa.tramo], ["aprobada", { clases: deLas(10), corregida: false }, undefined], `1 a ${n}`);
  }
});

test("terminar las clases 8 a 15 no quita la explicación de qué se evaluó", () => {
  const sa = avance(regla(h.clases), con({ fecha, prueba }), LAS_15.slice(7)).get("sa");
  assert.deepEqual([sa.estado, sa.evaluadas, sa.clasesHechas], ["aprobada", { clases: h.clases, corregida: true }, 8]);
});
