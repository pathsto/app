// Qué cuenta en un atajo con optativas y un grupo de elección (site/src/lib/plan-atajo.ts), con el ejemplo de docs/atajos.md:
// obligatorias pedido/01, pedido/02, entrega/03 y entrega/01 (51 min); optativas entrega/04 (15) y
// pedido/03 (5); cierre, entrega/05 (30) o
// informe/01 (45).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cuenta, cuentanEnLaEtapa, enElRapido, minutosDelPlan, partesDelPlan, seguirEnElPlan, terminado } from "../site/src/lib/plan-atajo.ts";

const partes = partesDelPlan(JSON.parse(readFileSync(join(import.meta.dirname, "fixtures/atajo-lecciones/atajos/entregas-a-tiempo/atajo.json"), "utf8")));
const OBLIGATORIAS = ["pedido/01", "pedido/02", "entrega/03", "entrega/01"];
const leidas = (...ids) => new Set(ids);
const todas = leidas(...OBLIGATORIAS);
const con = (...ids) => leidas(...OBLIGATORIAS, ...ids);
const en = (id, seccion = "lectura") => ({ lugar: { id, seccion } });
/** Seguir con esas leídas y, si hace falta, dónde quedó y lo empezado o apartado. */
const seguir = (leidas, lugar = null, { empezadas = [], apartadas = [] } = {}, plan = partes) => seguirEnElPlan(plan, { leidas, empezadas: new Set(empezadas), apartadas: new Set(apartadas) }, lugar);
const ids = (lista) => lista?.map((p) => p.id);

test("«Seguir» va por las obligatorias, en el orden del plan, y saltea optativas y grupos", () => {
  assert.deepEqual(seguir(leidas()), en("pedido/01"));
  assert.deepEqual(seguir(leidas("pedido/01", "pedido/02")), en("entrega/03"));
  assert.deepEqual(seguir(leidas("pedido/01"), { id: "entrega/01", seccion: "practica" }), en("entrega/01", "practica"), "donde quedó");
  assert.deepEqual(seguir(leidas(), { id: "otra/01", seccion: "lectura" }), en("pedido/01"), "un lugar que ya no está");
  // Haber hecho un cierre antes no lo cambia.
  assert.deepEqual(seguir(leidas("informe/01", "pedido/01")), en("pedido/02"));
});

test("abrir una optativa o un cierre no cuenta; empezados, se retoman y se puede volver al recorrido", () => {
  for (const id of ["entrega/04", "informe/01"]) {
    const lugar = { id, seccion: "memoria" };
    assert.deepEqual(seguir(leidas("pedido/01"), lugar), en("pedido/02"), "solo abierta");
    const paso = seguir(leidas("pedido/01"), lugar, { empezadas: [id] });
    assert.deepEqual([paso.lugar, paso.volver], [lugar, en("pedido/02")]);
    assert.deepEqual(seguir(leidas("pedido/01"), lugar, { empezadas: [id], apartadas: [id] }), en("pedido/02"), "apartada");
    assert.deepEqual(seguir(leidas("pedido/01", id), lugar, { empezadas: [id] }), en("pedido/02"), "leída");
  }
  // Sin obligatorias pendientes, se vuelve a elegir; con todo hecho, no hay a dónde volver.
  const optativa = [{ id: "entrega/04", seccion: "lectura" }, { empezadas: ["entrega/04"] }];
  assert.deepEqual(ids(seguir(todas, ...optativa).volver.elegir), ["informe/01", "entrega/05"]);
  assert.deepEqual(seguir(con("informe/01"), ...optativa), en("entrega/04"), "tampoco ofrece otras");
});

test("sin obligatorias pendientes ofrece elegir; con un cierre hecho, no queda nada", () => {
  assert.deepEqual(ids(seguir(todas).elegir), ["informe/01", "entrega/05"]);
  assert.deepEqual(ids(seguir(todas, { id: "informe/01", seccion: "lectura" }).elegir), ["informe/01", "entrega/05"], "abrir uno no lo elige");
  for (const cierre of [["entrega/05"], ["informe/01"], ["entrega/05", "informe/01"]]) assert.equal(seguir(con(...cierre)), null);
});

test("con un cierre empezado vuelve a ese, aunque después haya mirado otra parte, y ofrece el otro", () => {
  for (const [id, otro] of [["entrega/05", "informe/01"], ["informe/01", "entrega/05"]])
    for (const lugar of [null, { id: otro, seccion: "lectura" }, { id, seccion: "lectura" }]) {
      const { otras, ...paso } = seguir(todas, lugar, { empezadas: [id] });
      assert.deepEqual([paso, ids(otras)], [en(id), [otro]]);
    }
  // Con los dos empezados, el último en el que estuvo. Con uno hecho, el segundo se retoma sin ofrecer el primero.
  const los2 = { empezadas: ["entrega/05", "informe/01"] };
  assert.deepEqual(seguir(todas, { id: "informe/01", seccion: "lectura" }, los2).lugar.id, "informe/01");
  assert.deepEqual(seguir(con("entrega/05"), { id: "informe/01", seccion: "lectura" }, los2), en("informe/01"));
  // Uno apartado queda detrás del otro empezado. Si es el único, se vuelve a ofrecer.
  const lugar = { id: "informe/01", seccion: "lectura" };
  assert.equal(seguir(todas, lugar, { ...los2, apartadas: ["informe/01"] }).lugar.id, "entrega/05");
  assert.equal(seguir(todas, lugar, { empezadas: ["informe/01"], apartadas: ["informe/01"] }).lugar.id, "informe/01");
});

test("lo leído de una etapa cuenta las obligatorias y lo que se leyó", () => {
  const etapa = partes.filter((p) => p.id.startsWith("entrega/"));
  assert.deepEqual(ids(cuentanEnLaEtapa(etapa, leidas())), ["entrega/03", "entrega/01"]);
  assert.deepEqual(ids(cuentanEnLaEtapa(etapa, leidas("entrega/04"))), ["entrega/03", "entrega/01", "entrega/04"]);
});

test("terminado: las obligatorias y un cierre; las optativas no suman ni restan", () => {
  for (const [hecho, hechas, listo] of [
    [leidas(), 0, false],
    [leidas("entrega/04"), 0, false],
    [todas, 4, false],
    [leidas("entrega/05", "informe/01"), 1, false],
    [con("entrega/05"), 5, true],
    [con("informe/01"), 5, true],
    [con("entrega/05", "informe/01", "entrega/04"), 5, true],
  ]) {
    assert.deepEqual(cuenta(partes, hecho), { hechas, total: 5 }, [...hecho.keys()].join());
    assert.equal(terminado(partes, hecho), listo);
  }
});

test("el tiempo: las obligatorias y el cierre más largo; las optativas, aparte", () => {
  assert.deepEqual(minutosDelPlan(partes), { paraTerminar: 96, optativas: 20 });
});

test("con dos grupos y ninguna obligatoria, van de a uno, en el orden del plan, y suman los dos", () => {
  const plan = [["a/01", 10, "uno"], ["a/02", 20, "otro"], ["b/01", 13, "uno"], ["b/02", 26, "otro"]].map(([id, minutos, grupo]) => ({ id, minutos, grupo }));
  const elige = (...leidas) => ids(seguir(new Set(leidas), null, {}, plan)?.elegir);
  assert.deepEqual([elige(), elige("b/01"), elige("a/02"), elige("a/01", "b/02")], [["a/01", "b/01"], ["a/02", "b/02"], ["a/01", "b/01"], undefined]);
  assert.deepEqual(minutosDelPlan(plan), { paraTerminar: 39, optativas: 0 });
  assert.deepEqual(cuenta(plan, leidas("a/01", "b/01")), { hechas: 1, total: 2 });
});

test("sin optativas ni grupos, cuenta todo", () => {
  const plan = [{ id: "a/01", minutos: 5 }, { id: "a/02", minutos: 7 }];
  assert.deepEqual(minutosDelPlan(plan), { paraTerminar: 12, optativas: 0 });
  assert.deepEqual(cuenta(plan, leidas("a/02")), { hechas: 1, total: 2 });
  assert.equal(seguir(leidas("a/01", "a/02"), null, {}, plan), null);
});

// En el ejemplo, el rápido es entrega/03 (con 4 min de preparación), entrega/01 e informe/01, que está antes en el plan.
const rapido = enElRapido(partes);

test("el rápido va por sus lecciones y termina en su cierre, sin elegir, aunque esté antes en el plan", () => {
  const va = (...ids) => seguir(leidas(...ids), null, {}, rapido);
  assert.deepEqual([va(), va("entrega/03"), va("entrega/03", "entrega/01"), va("entrega/03", "entrega/01", "informe/01")], [en("entrega/03"), en("entrega/01"), en("informe/01"), null]);
  assert.deepEqual(minutosDelPlan(rapido).paraTerminar, 25 + 4 + 8 + 45);
  assert.deepEqual(ids(rapido), ids(partes), "las mismas, en el mismo orden");
});

test("cambiar de recorrido cambia lo que falta, no lo hecho: el otro cierre no termina el rápido", () => {
  const hecho = con("entrega/05");
  assert.deepEqual([cuenta(partes, hecho), cuenta(rapido, hecho)], [{ hechas: 5, total: 5 }, { hechas: 2, total: 3 }]);
  assert.deepEqual(seguir(hecho, null, {}, rapido), en("informe/01"));
  assert.deepEqual(cuenta(rapido, leidas("entrega/05")), { hechas: 0, total: 3 });
  assert.equal(terminado(rapido, leidas("entrega/03", "entrega/01", "informe/01")), true);
  // Una de afuera, empezada, se retoma como una optativa y se puede volver.
  const paso = seguir(leidas("entrega/03"), { id: "pedido/01", seccion: "practica" }, { empezadas: ["pedido/01"] }, rapido);
  assert.deepEqual([paso.lugar.id, paso.volver], ["pedido/01", en("entrega/01")]);
});

test("sin marcas no hay rápido, y el completo no suma las preparaciones", () => {
  assert.equal(partes.filter((p) => p.rapida).length, 3);
  assert.equal(minutosDelPlan(partes).paraTerminar, 96);
});
