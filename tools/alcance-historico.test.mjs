// Lo guardado de una evaluación que decía cubrir más clases de las que cubría (tools/alcance-historico.mjs, conAlcance).
import { test } from "node:test";
import assert from "node:assert/strict";
import { alcanceHistorico, exigeClases } from "./alcance-historico.mjs";
import { aprobadaHistorica, conAlcance, faltaParaAprobar, superaLaHistorica } from "../site/src/lib/aprobacion.ts";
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
  for (const m of [{ clases: h.clases, prueba }, { clases: LAS_15, prueba }, { sinCubre: true, prueba }]) assert.deepEqual(de(m), { fecha, ...m }, "las que dicen sus clases o que no están comprobadas quedan igual");
  const una = leer({ aprobadas: [{ fecha, prueba }] });
  assert.deepEqual(conAlcance(h, una), una, "leerla dos veces da lo mismo");
});

test("la aprobación histórica conserva el tramo y lo que habilita, y no aprueba la evaluación ampliada", () => {
  const regla = (clases) => ({ verdaderoFalso: true, pares: [], criterios: [], esenciales: [], clases });
  const clases = LAS_15.map((numero) => ({ id: `sa/${numero}`, numero, pasos: 2 }));
  const plan = (r) => [
    { id: "sa", titulo: "SA", paso: 1, requiere: [], href: "/", ambito: "c", clasesEnPrograma: 15, clases, evaluacion: r },
    { id: "otro", titulo: "Otro", paso: 2, requiere: ["sa"], href: "/", ambito: "c", clasesEnPrograma: 1, clases: [{ id: "otro/01", numero: 1, pasos: 1 }] },
  ];
  const { aprobadas } = leer({ aprobadas: [{ fecha, prueba }] }), datos = { verdaderoFalso: false, intentos: [], desafios: [], aprobadas };
  for (const [r, falta] of [[regla(h.clases), []], [regla(LAS_15), ["verdadero-falso"]]]) {
    assert.deepEqual(faltaParaAprobar(r, datos), falta);
    const a = avanceDeCarrera(plan(r), () => 0, (_, m) => (m === "sa" ? datos : undefined)), sa = a.get("sa");
    assert.deepEqual([sa.estado, sa.evaluadas, sa.clasesHechas, sa.pasosHechos, a.get("otro").estado], ["aprobada", h.clases, 0, 0, "disponible"]);
  }
  // Con una aprobación de las 15, se muestra esa. Una de las clases 1 a 7, no: el tramo sigue aprobado por la histórica.
  const con = (m) => ({ ...datos, aprobadas: [...aprobadas, m] });
  assert.equal(superaLaHistorica(regla(LAS_15), con({ fecha, clases: LAS_15 })), true);
  assert.equal(superaLaHistorica(regla(h.clases), con({ fecha, clases: h.clases })), false);
  assert.equal(superaLaHistorica(regla(LAS_15), con({ fecha, clases: LAS_15, sinCubre: true })), false);
  const genuina = avanceDeCarrera(plan(regla(LAS_15)), () => 0, (_, m) => (m === "sa" ? con({ fecha, clases: LAS_15 }) : undefined)).get("sa");
  assert.deepEqual([genuina.estado, genuina.evaluadas, genuina.tramo.clases], ["aprobada", undefined, LAS_15]);
  assert.equal(aprobadaHistorica({ aprobadas: [{ fecha }] }), undefined, "sin leer con el alcance no hay históricas");
});
