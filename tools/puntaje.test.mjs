// Lo que el verdadero o falso dice del puntaje (site/src/lib/verdadero-falso.ts), con los textos enteros, en castellano y en inglés.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NO_SE, evaluar, puntuar } from "./verdadero-falso.mjs";
import { crearTraductor } from "../site/src/lib/traductor.ts";
import { pruebaParcial } from "../site/src/lib/cobertura.ts";
import { aciertosParaElTotal, enPuntos, filasPorCriterio, numeroVf, partesRegla, textoRegla, textoRequisito, tituloResultado, varsPuntaje } from "../site/src/lib/verdadero-falso.ts";

const [es, en] = ["es", "en"].map((i) => crearTraductor(i, JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8"))));

// Como la prueba de Nube: 8 criterios de 4 afirmaciones, 26 puntos para aprobar y 2 en cada criterio.
const nube = { aprueba: 26, total: 32, minimoPorCriterio: 2 };
const prefijos = Array.from({ length: 8 }, (_, i) => `vf-c${i + 1}`);
const preguntas = prefijos.flatMap((p) => [1, 2, 3, 4].map((n) => ({ id: `${p}-0${n}`, correcta: n % 2 })));
/** Corrige con todo bien menos lo que diga cambios: { id: "mal" | "nose" }. */
const corregir = (cambios = {}, resto = "bien") => {
  const respuestas = Object.fromEntries(preguntas.map((q) => [q.id, { bien: q.correcta, mal: 1 - q.correcta, nose: NO_SE }[cambios[q.id] ?? resto]]));
  const r = puntuar(preguntas, respuestas);
  const e = evaluar({ ...nube, criterios: prefijos.map((prefijo) => ({ prefijo })) }, r);
  return { r, e, filas: filasPorCriterio(prefijos, preguntas, respuestas), titulo: (t) => tituloResultado(t, { ...nube, puntaje: r.puntaje, alcanza: e.aprobado, alcanzaTotal: e.alcanzaTotal, parcial: false }) };
};
const malas = (...ids) => Object.fromEntries(ids.map((id) => [id, "mal"]));

test("los puntos llevan el signo menos (−) y el singular en 1 y −1", () => {
  assert.deepEqual([-7, -1, 0, 1, 26].map((n) => enPuntos(es, n)), ["−7 puntos", "−1 punto", "0 puntos", "1 punto", "26 puntos"]);
  assert.deepEqual([-7, -1, 0, 1, 26].map((n) => enPuntos(en, n)), ["−7 points", "−1 point", "0 points", "1 point", "26 points"]);
  assert.deepEqual([numeroVf(es, 2.25), numeroVf(en, 2.25)], ["2,25", "2.25"], "lo que pide una parcial puede no ser entero");
});

test("el requisito dice puntos en los dos números", () => {
  assert.equal(textoRequisito(es, nube), "sumar al menos 26 puntos de 32 y al menos 2 puntos en cada criterio");
  assert.equal(textoRequisito(en, nube), "score at least 26 out of 32 points and at least 2 points in each criterion");
  assert.equal(textoRequisito(es, { ...nube, minimoPorCriterio: 1 }), "sumar al menos 26 puntos de 32 y al menos 1 punto en cada criterio");
  assert.equal(textoRequisito(en, { ...nube, minimoPorCriterio: 1 }), "score at least 26 out of 32 points and at least 1 point in each criterion");
});

test("la regla 3 dice cuántos aciertos son y que además está el mínimo de cada criterio", () => {
  assert.equal(
    textoRegla(es, "vf.reglas.aprueba", nube),
    "Para aprobar hay que sumar al menos 26 puntos de 32 y al menos 2 puntos en cada criterio. Son puntos, no aciertos: si contestás las 32 sin usar «No sé», necesitás al menos 29 aciertos para llegar a 26 puntos. Además tenés que llegar al mínimo de cada criterio: si te va mal en uno, no lo compensan los demás.",
  );
  assert.equal(
    textoRegla(en, "vf.reglas.aprueba", nube),
    "To pass you need to score at least 26 out of 32 points and at least 2 points in each criterion. These are points, not right answers: if you answer all 32 without using “I don't know”, you need at least 29 right answers to reach 26 points. You also need to reach the minimum in each criterion: if one goes badly, the others don't make up for it.",
  );
});

test("en la prueba parcial, la regla 3 lleva los números de esa prueba, también si no son enteros", () => {
  const parcial = { ...pruebaParcial(nube, [8, 8, 5]), minimoPorCriterio: 2 }; // 21 afirmaciones; 26 de 32 en proporción: 17,0625
  assert.equal(
    textoRegla(es, "vf.reglas.alcanza", parcial),
    "Te alcanza con sumar al menos 17,06 puntos de 21 y al menos 2 puntos en cada criterio. Son puntos, no aciertos: si contestás las 21 sin usar «No sé», necesitás al menos 20 aciertos para llegar a 17,06 puntos. Además tenés que llegar al mínimo de cada criterio: si te va mal en uno, no lo compensan los demás.",
  );
  assert.equal(
    textoRegla(en, "vf.reglas.alcanza", parcial),
    "It is enough to score at least 17.06 out of 21 points and at least 2 points in each criterion. These are points, not right answers: if you answer all 21 without using “I don't know”, you need at least 20 right answers to reach 17.06 points. You also need to reach the minimum in each criterion: if one goes badly, the others don't make up for it.",
  );
});

test("de la regla 3 se destaca solo el requisito", () => {
  assert.equal(partesRegla(es, "vf.reglas.aprueba", nube)[0], "Para aprobar hay que sumar al menos 26 puntos de 32 y al menos 2 puntos en cada criterio.");
  assert.equal(partesRegla(en, "vf.reglas.alcanza", nube)[0], "It is enough to score at least 26 out of 32 points and at least 2 points in each criterion.");
});

test("los aciertos de la regla 3 son los justos: con uno menos no llega al total", () => {
  for (let total = 1; total <= 40; total++)
    for (let aprueba = 0; aprueba <= total; aprueba += 0.25) {
      const a = aciertosParaElTotal({ aprueba, total });
      assert.ok(a <= total && a - (total - a) >= aprueba, `${a} aciertos de ${total} no llegan a ${aprueba}`);
      assert.ok(a - 1 - (total - a + 1) < aprueba, `${a - 1} aciertos de ${total} ya llegaban a ${aprueba}`);
    }
});

test("aprueba: el título dice los puntos y no sigue nada", () => {
  const { r, titulo } = corregir();
  assert.equal(r.errores, 0);
  assert.deepEqual(titulo(es), { titulo: "Aprobado: 32 puntos de 32.", sigue: "" });
  assert.deepEqual(titulo(en), { titulo: "Passed: 32 out of 32 points.", sigue: "" });
});

test("no llega al total: el título dice los puntos y sigue lo que hace falta", () => {
  const { r, titulo } = corregir({ ...Object.fromEntries(preguntas.slice(0, 17).map((q) => [q.id, "mal"])), ...Object.fromEntries(preguntas.slice(17, 22).map((q) => [q.id, "nose"])) });
  assert.deepEqual([r.aciertos, r.errores, r.noSe, r.puntaje], [10, 17, 5, -7]);
  assert.deepEqual(titulo(es), { titulo: "Todavía no: −7 puntos.", sigue: "Para aprobar hacen falta al menos 26, y al menos 2 en cada criterio." });
  assert.deepEqual(titulo(en), { titulo: "Not yet: −7 points.", sigue: "To pass you need at least 26, and at least 2 in each criterion." });
  assert.equal(es("vf.detalle", r), "Aciertos: 10 · Errores: 17 · «No sé»: 5");
  assert.equal(en("vf.detalle", r), "Right: 10 · Wrong: 17 · “I don't know”: 5");
  assert.equal(es("vf.resta", { ...r, puntaje: numeroVf(es, r.puntaje) }), "Cada error resta 1 punto: 10 − 17 = −7.");
  assert.equal(en("vf.resta", { ...r, puntaje: numeroVf(en, r.puntaje) }), "Each wrong answer takes away 1 point: 10 − 17 = −7.");
});

test("29 aciertos y los 3 errores en un criterio: 26 puntos, el total alcanza y no aprueba", () => {
  const { r, e, filas, titulo } = corregir(malas("vf-c5-01", "vf-c5-02", "vf-c5-03"));
  assert.deepEqual([r.aciertos, r.errores, r.puntaje], [29, 3, 26]);
  assert.deepEqual(e, { aprobado: false, alcanzaTotal: true, flojos: ["vf-c5"] });
  assert.deepEqual(titulo(es), { titulo: "Todavía no: 26 puntos.", sigue: "El total alcanza, pero hacen falta al menos 2 puntos en cada criterio." });
  assert.deepEqual(titulo(en), { titulo: "Not yet: 26 points.", sigue: "The total is enough, but you need at least 2 points in each criterion." });
  assert.deepEqual(filas[0], { prefijo: "vf-c5", puntos: -2, bien: 1, mal: 3, noSe: 0 }, "el flojo va primero");
  // Con los mismos 3 errores repartidos, aprueba: la nota no cambió.
  assert.equal(corregir(malas("vf-c1-01", "vf-c2-01", "vf-c3-01")).e.aprobado, true);
});

test("con un mínimo de 1, «hace falta al menos 1 punto»", () => {
  const con1 = (t) => tituloResultado(t, { ...nube, minimoPorCriterio: 1, puntaje: 26, alcanza: false, alcanzaTotal: true, parcial: false }).sigue;
  assert.equal(con1(es), "El total alcanza, pero hace falta al menos 1 punto en cada criterio.");
  assert.equal(con1(en), "The total is enough, but you need at least 1 point in each criterion.");
});

test("solo «No sé»: 0 puntos, en el total y en cada criterio", () => {
  const { r, filas, titulo } = corregir({}, "nose");
  assert.deepEqual([r.puntaje, r.errores, r.noSe], [0, 0, 32]);
  assert.equal(titulo(es).titulo, "Todavía no: 0 puntos.");
  assert.equal(titulo(en).titulo, "Not yet: 0 points.");
  assert.deepEqual(filas.map((f) => f.prefijo), prefijos, "los empates quedan en el orden de los criterios");
  assert.equal(es("vf.deCriterioNoSe", filas[0]), "0\u00a0bien, 0\u00a0mal, 4\u00a0«No sé»");
  assert.equal(en("vf.deCriterioNoSe", filas[0]), "0\u00a0right, 0\u00a0wrong, 4\u00a0“I don't know”");
});

test("qué hacer después: varios flojos, uno solo o ninguno sin llegar al total", () => {
  assert.equal(es("vf.flojos", { n: 5 }), "Te quedaron flojos 5 criterios. Empezá por los de menos puntos: abajo dice qué clase repasar. Esperá al menos un día antes de otro intento.");
  assert.equal(en("vf.flojos", { n: 5 }), "5 criteria were weak. Start with the ones with the fewest points: below you can see which class to review. Wait at least a day before another attempt.");
  assert.equal(es("vf.flojos", { n: 1 }), "Te quedó flojo un criterio: abajo dice qué clase repasar. Esperá al menos un día antes de otro intento.");
  assert.equal(en("vf.flojos", { n: 1 }), "One criterion was weak: below you can see which class to review. Wait at least a day before another attempt.");
  // Un error en cada criterio de los 4 primeros: 2 puntos en cada uno, ninguno flojo, y 24 en total.
  const { r, e } = corregir(malas("vf-c1-01", "vf-c2-01", "vf-c3-01", "vf-c4-01"));
  assert.deepEqual([r.puntaje, e.alcanzaTotal, e.flojos], [24, false, []]);
  assert.equal(es("vf.sinFlojos"), "Ningún criterio quedó flojo, pero el total no alcanza. Leé la explicación de las afirmaciones que erraste o respondiste «No sé», y esperá al menos un día antes de otro intento.");
  assert.equal(en("vf.sinFlojos"), "No criterion was weak, but the total is not enough. Read the explanation of the statements you got wrong or answered “I don't know”, and wait at least a day before another attempt.");
});

// En la cuenta de cada criterio, el número no se separa de su palabra al cortar el renglón (\u00a0).
test("por criterio: de menos a más puntos, sin cambiar las listas que recibe; uno que no se evaluó no tiene fila", () => {
  const orden = Object.freeze(["vf-a", "vf-b", "vf-c", "vf-d", "vf-fuera"]);
  const q = Object.freeze(["vf-a-01", "vf-b-01", "vf-c-01", "vf-d-01", "vf-d-02"].map((id) => Object.freeze({ id, correcta: 0 })));
  const respuestas = Object.freeze({ "vf-a-01": 0, "vf-b-01": NO_SE, "vf-c-01": 1, "vf-d-01": 0, "vf-d-02": 1 });
  assert.deepEqual(filasPorCriterio(orden, q, respuestas), [
    { prefijo: "vf-c", puntos: -1, bien: 0, mal: 1, noSe: 0 },
    { prefijo: "vf-b", puntos: 0, bien: 0, mal: 0, noSe: 1 },
    { prefijo: "vf-d", puntos: 0, bien: 1, mal: 1, noSe: 0 },
    { prefijo: "vf-a", puntos: 1, bien: 1, mal: 0, noSe: 0 },
  ]);
  assert.equal(es("vf.deCriterio", { bien: 1, mal: 3 }), "1\u00a0bien, 3\u00a0mal");
  assert.equal(en("vf.deCriterio", { bien: 1, mal: 3 }), "1\u00a0right, 3\u00a0wrong");
  assert.deepEqual([es("vf.puntos"), en("vf.puntos")], ["Puntos", "Points"]);
  assert.equal(es("vf.repasarNota", { puntosMin: enPuntos(es, 2) }), "Un criterio queda flojo si suma menos de 2 puntos.");
  assert.equal(en("vf.repasarNota", { puntosMin: enPuntos(en, 2) }), "A criterion is weak if it adds up to less than 2 points.");
});

test("la parcial, en sus tres casos: dice si alcanza en lo que ya se enseñó y que para aprobar vale la completa", () => {
  const parcial = (t, puntaje, cambios) => tituloResultado(t, { aprueba: 13, total: 16, minimoPorCriterio: 2, puntaje, alcanza: false, alcanzaTotal: false, parcial: true, ...cambios });
  const valeEs = "Para aprobar el tramo vale la prueba completa.", valeEn = "To pass the stage, the full quiz is what counts.";
  // Llega.
  const llega = { alcanza: true, alcanzaTotal: true };
  assert.deepEqual(parcial(es, 14, llega), { titulo: "Alcanza: 14 puntos de 16 en lo que ya se enseñó.", sigue: valeEs });
  assert.deepEqual(parcial(en, 14, llega), { titulo: "Enough: 14 out of 16 points on what has been taught.", sigue: valeEn });
  // No llega al total.
  assert.deepEqual(parcial(es, -1), { titulo: "Todavía no: −1 punto en lo que ya se enseñó.", sigue: `Hacen falta al menos 13, y al menos 2 en cada criterio. ${valeEs}` });
  assert.deepEqual(parcial(en, -1), { titulo: "Not yet: −1 point on what has been taught.", sigue: `You need at least 13, and at least 2 in each criterion. ${valeEn}` });
  // Llega al total y falla un criterio, con el mínimo en plural y en singular.
  const flojo = { alcanzaTotal: true };
  assert.deepEqual(parcial(es, 13, flojo), { titulo: "Todavía no: 13 puntos en lo que ya se enseñó.", sigue: `El total alcanza, pero hacen falta al menos 2 puntos en cada criterio. ${valeEs}` });
  assert.deepEqual(parcial(en, 13, flojo), { titulo: "Not yet: 13 points on what has been taught.", sigue: `The total is enough, but you need at least 2 points in each criterion. ${valeEn}` });
  assert.equal(parcial(es, 13, { ...flojo, minimoPorCriterio: 1 }).sigue, `El total alcanza, pero hace falta al menos 1 punto en cada criterio. ${valeEs}`);
  assert.equal(parcial(en, 13, { ...flojo, minimoPorCriterio: 1 }).sigue, `The total is enough, but you need at least 1 point in each criterion. ${valeEn}`);
});

test("un mínimo por criterio negativo, que el esquema acepta, también lleva el signo menos", () => {
  const sigue = (t, cambios) => tituloResultado(t, { ...nube, minimoPorCriterio: -2, puntaje: 0, alcanza: false, alcanzaTotal: false, parcial: false, ...cambios }).sigue;
  assert.equal(sigue(es), "Para aprobar hacen falta al menos 26, y al menos −2 en cada criterio.");
  assert.equal(sigue(en), "To pass you need at least 26, and at least −2 in each criterion.");
  assert.match(sigue(es, { parcial: true }), /^Hacen falta al menos 26, y al menos −2 en cada criterio\. /);
  assert.match(sigue(en, { parcial: true }), /^You need at least 26, and at least −2 in each criterion\. /);
});

test("el último intento dice los puntos; el de una parcial, sin el total", () => {
  const ultimo = (t, cual, puntaje) => t(`vf.ultimo.${cual}`, { fecha: "X", ...varsPuntaje(t, puntaje, 32) });
  const casos = [["aprobado", 26], ["todaviaNo", -7], ["parcial", 14], ["parcial", -1]];
  assert.deepEqual(casos.map(([cual, puntaje]) => ultimo(es, cual, puntaje)), [
    "Tu último intento, el X: 26 puntos de 32, aprobado.",
    "Tu último intento, el X: −7 puntos, todavía no.",
    "Tu último intento, el X: 14 puntos en lo que ya se enseñó.",
    "Tu último intento, el X: −1 punto en lo que ya se enseñó.",
  ]);
  assert.deepEqual(casos.map(([cual, puntaje]) => ultimo(en, cual, puntaje)), [
    "Your last attempt, on X: 26 out of 32 points, passed.",
    "Your last attempt, on X: −7 points, not yet.",
    "Your last attempt, on X: 14 points on what has been taught.",
    "Your last attempt, on X: −1 point on what has been taught.",
  ]);
});

test("en inglés, «I don't know» lleva siempre el mismo apóstrofo", () => {
  assert.doesNotMatch(readFileSync(new URL("../site/src/textos/en.json", import.meta.url), "utf8"), /don\u2019t know/i);
});
