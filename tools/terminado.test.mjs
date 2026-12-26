// La aprobación de un tramo sin evaluación, por camino (site/src/lib/terminado.ts, docs/formato.md).
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claveTerminado, guardarTerminado, juntarTerminado, leerTerminado, terminadoLocal } from "../site/src/lib/terminado.ts";
import { avanceDeCarrera } from "../site/src/lib/avance.ts";
import { esDelAvance, juntar } from "../site/src/lib/llevar.ts";
import { avisoCorto, avisoLargo } from "../site/src/lib/programa-anterior.ts";
import { crearTraductor } from "../site/src/lib/traductor.ts";

const guardado = new Map();
beforeEach(() => {
  guardado.clear();
  globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => void guardado.set(k, v) };
});
afterEach(() => { delete globalThis.localStorage; });

const textos = (idioma) => crearTraductor(idioma, JSON.parse(readFileSync(new URL(`../site/src/textos/${idioma}.json`, import.meta.url), "utf8")));
const es = textos("es"), en = textos("en");
const F = "2026-12-20T10:00:00.000Z", G = "2026-12-22T10:00:00.000Z";
const tramo = (publicadas, profundizar, mas = {}) => ({ id: "comun", titulo: "", paso: 1, requiere: [], href: "", ambito: "base", clasesEnPrograma: publicadas.length, clases: publicadas.map((n) => ({ id: `comun/0${n}`, numero: n, pasos: 2, titulo: `T${n}` })), ...(profundizar ? { profundizar, conNiveles: true } : {}), ...mas });
const hechas = (...ns) => (_, clase) => (ns.includes(Number(clase.slice(-1))) ? { pasos: 2, fecha: clase.endsWith("2") ? G : F } : undefined);
const estado = (camino, m, ...ns) => avanceDeCarrera([m], (_, c) => (ns.includes(Number(c.slice(-1))) ? 2 : 0), undefined, false, (id) => terminadoLocal(camino, id)).get("comun");
const prendido = tramo([1, 2, 3], [3]), apagado = tramo([1, 2, 3]);

test("se guarda al terminar la última esencial, con la fecha de esa clase, y al apagar sigue aprobado solo en ese camino", () => {
  guardarTerminado("a", prendido, hechas(1));
  assert.equal(guardado.size, 0, "todavía le falta una esencial");
  guardarTerminado("a", prendido, hechas(1, 2));
  assert.deepEqual(terminadoLocal("a", "comun"), [{ fecha: G, clases: [1, 2], programa: [1, 2, 3] }]);
  assert.equal(estado("a", prendido, 1, 2).estado, "aprobada");
  assert.equal(estado("a", prendido, 1, 2).programaAnterior, undefined, "con lo de hoy alcanza");
  assert.deepEqual([estado("a", apagado, 1, 2).estado, estado("a", apagado, 1, 2).programaAnterior], ["aprobada", { fecha: G, esenciales: [], nuevas: [] }]);
  assert.equal(estado("b", apagado, 1, 2).estado, "en-curso", "el otro camino no gana la aprobación");
  // Una marca guardada no se toca.
  const antes = [...guardado];
  guardarTerminado("a", prendido, () => ({ pasos: 2, fecha: "2026-12-26T10:00:00.000Z" }));
  assert.deepEqual([...guardado], antes);
});

test("también con los niveles apagados: terminar todas las clases queda, aunque después se sume una", () => {
  guardarTerminado("a", apagado, hechas(1, 2));
  assert.equal(guardado.size, 0, "todavía le falta una");
  guardarTerminado("a", apagado, hechas(1, 2, 3));
  assert.deepEqual(terminadoLocal("a", "comun"), [{ fecha: G, clases: [1, 2, 3], programa: [1, 2, 3] }]);
  const mas = estado("a", tramo([1, 2, 3, 4]), 1, 2, 3);
  assert.deepEqual([mas.estado, avisoCorto(es, mas.programaAnterior)], ["aprobada", "Aprobado · Se sumó 1 clase nueva"]);
});

test("nunca por una lista vacía: sin clases, esenciales sin publicar o sin terminar", () => {
  for (const [m, ...ns] of [
    [tramo([], undefined)], [tramo([], [1], { clasesEnPrograma: 1 })], [tramo([1, 2], [1, 2]), 1], [tramo([1, 3], [3], { clasesEnPrograma: 3 }), 1, 3], [apagado, 1, 2],
    [{ ...prendido, evaluacion: { verdaderoFalso: true, pares: [] } }, 1, 2], [{ ...prendido, clases: prendido.clases.map((c) => ({ ...c, pasos: 0 })) }, 1, 2], [{ ...prendido, ambito: undefined }, 1, 2],
  ]) guardarTerminado("a", m, hechas(...ns));
  assert.equal(guardado.size, 0);
  // Lo guardado sin clases o mal formado no aprueba nada.
  assert.deepEqual(leerTerminado({ marcas: [{ fecha: F, clases: [], programa: [1] }, { fecha: F, clases: [1], programa: [] }, { fecha: "x", clases: [1], programa: [1] }, { clases: [1], programa: [1] }, null, 5] }), []);
  for (const x of [null, 5, "x", {}, { marcas: 1 }]) assert.deepEqual(leerTerminado(x), []);
  guardado.set(claveTerminado("a", "comun"), JSON.stringify({ marcas: [{ fecha: F, clases: [], programa: [1, 2, 3] }] }));
  for (const m of [prendido, apagado, tramo([1, 2, 3], [1, 2, 3])]) assert.notEqual(estado("a", m).estado, "aprobada");
});

test("si después cambia lo que pide, sigue aprobado y avisa qué cambió", () => {
  guardarTerminado("a", prendido, hechas(1, 2));
  const en = (m, ...ns) => { const a = estado("a", m, 1, 2, ...ns); return [a.estado, avisoCorto(es, a.programaAnterior)]; };
  assert.deepEqual(en(tramo([1, 2, 3], [])), ["aprobada", "Aprobado · 1 clase pasó a ser esencial"]);
  assert.deepEqual(en(tramo([1, 2, 3, 4], [3])), ["aprobada", "Aprobado · Se sumó 1 clase nueva"], "una esencial nueva");
  assert.deepEqual(en(tramo([1, 2, 3, 4, 5], [3])), ["aprobada", "Aprobado · Se sumaron 2 clases nuevas"]);
  assert.deepEqual(en(tramo([1, 2, 3, 4], [])), ["aprobada", "Aprobado · Ahora hay 2 clases esenciales más"], "una que ya estaba y una nueva");
  // Lo que no avisa: una nueva para profundizar, y una sin publicar hasta que se pueda abrir.
  assert.deepEqual(en(tramo([1, 2, 3, 4], [3, 4])), ["aprobada", null]);
  assert.deepEqual(en(tramo([1, 2, 3], [3], { clasesEnPrograma: 4 })), ["aprobada", null]);
  assert.deepEqual(en(tramo([1, 2, 3], undefined, { clasesEnPrograma: 4 })), ["aprobada", null]);
  // Apagados: las que eran para profundizar no entran en el aviso. Una nueva, sí.
  assert.deepEqual(en(apagado), ["aprobada", null]);
  assert.deepEqual(en(tramo([1, 2, 3, 4])), ["aprobada", "Aprobado · Se sumó 1 clase nueva"]);
  // Al terminarlas, sale del aviso. Sin ninguna, no hay aviso.
  assert.deepEqual(en(tramo([1, 2, 3, 4], []), 4), ["aprobada", "Aprobado · 1 clase pasó a ser esencial"]);
  assert.deepEqual(en(tramo([1, 2, 3, 4], []), 3, 4), ["aprobada", null]);
  // A una que ya se pedía se le sumó un paso: sigue aprobado, y no «pasó a ser esencial».
  assert.deepEqual(en({ ...prendido, clases: prendido.clases.map((c) => (c.numero === 2 ? { ...c, pasos: 3 } : c)) }), ["aprobada", null]);
  // Todo pasa a ser para profundizar: no avisa nada.
  assert.deepEqual(en(tramo([1, 2, 3, 4], [1, 2, 3, 4])), ["aprobada", null]);
  // Con dos marcas: la fecha es la más vieja y se conoce lo que tenía cualquiera de los dos programas.
  const dos = [{ fecha: G, clases: [1, 2], programa: [1, 2, 3] }, { fecha: F, clases: [1], programa: [1, 2, 4] }];
  for (const marcas of [dos, [...dos].reverse()]) {
    guardado.set(claveTerminado("c", "comun"), JSON.stringify({ marcas }));
    const { fecha, esenciales, nuevas } = estado("c", tramo([1, 2, 3, 4, 5], []), 1, 2).programaAnterior;
    assert.deepEqual([fecha, esenciales.map((c) => c.numero), nuevas.map((c) => c.numero)], [F, [3, 4], [5]]);
  }
  // El otro camino no gana nada.
  assert.equal(estado("b", tramo([1, 2, 3], []), 1, 2).estado, "en-curso");
  assert.equal(estado("b", tramo([1, 2, 3, 4], [3]), 1, 2).programaAnterior, undefined);
});

test("el aviso largo nombra cada clase, en los dos idiomas", () => {
  const c = (numero) => ({ numero, titulo: `T${numero}` });
  const dice = (t, esenciales, nuevas) => avisoLargo(t, { fecha: F, esenciales: esenciales.map(c), nuevas: nuevas.map(c) }, "HOY").map((x) => (typeof x === "string" ? x : `[${x.texto}]`)).join("");
  assert.equal(dice(es, [3], []), "el HOY terminaste las clases que pedía para aprobarlo. Después, [la clase 3, «T3»], pasó a ser esencial. Tu aprobado no cambia, pero te conviene hacerla: lo que sigue puede darla por sabida.");
  assert.equal(dice(es, [], [17]), "el HOY terminaste las clases que pedía para aprobarlo. Después se sumó [la clase 17, «T17»]. Tu aprobado no cambia, pero te conviene hacerla: lo que sigue puede darla por sabida.");
  assert.equal(dice(es, [3, 5, 6], [17, 18]), "el HOY terminaste las clases que pedía para aprobarlo. Después, [la clase 3, «T3»], [la clase 5, «T5»], y [la clase 6, «T6»], pasaron a ser esenciales. Después se sumaron [la clase 17, «T17»], y [la clase 18, «T18»]. Tu aprobado no cambia, pero te conviene hacerlas: lo que sigue puede darlas por sabidas.");
  assert.equal(dice(en, [3], []), "on HOY you finished the classes you needed to pass it. Later, [class 3, “T3”], became essential. You’re still passed, but it’s worth taking: what comes next may assume you know it.");
  assert.equal(dice(en, [], [17]), "on HOY you finished the classes you needed to pass it. [Class 17, “T17”], was added later. You’re still passed, but it’s worth taking: what comes next may assume you know it.");
  assert.equal(dice(en, [], [17, 18]), "on HOY you finished the classes you needed to pass it. [Class 17, “T17”], and [class 18, “T18”], were added later. You’re still passed, but they’re worth taking: what comes next may assume you know them.");
  const corto = (t, a, b) => avisoCorto(t, { esenciales: Array(a).fill(0), nuevas: Array(b).fill(0) });
  assert.deepEqual([[1, 0], [2, 0], [0, 1], [0, 2], [1, 1], [0, 0]].map(([a, b]) => corto(en, a, b)), ["Passed · 1 class is now essential", "Passed · 2 classes are now essential", "Passed · 1 new class was added", "Passed · 2 new classes were added", "Passed · 2 more classes are now essential", null]);
  assert.equal(corto(es, 2, 0), "Aprobado · 2 clases pasaron a ser esenciales");
});

test("una evaluación sin verdadero o falso ni casos no aprueba nada: cuentan las clases, y también queda guardado", () => {
  guardarTerminado("a", { ...prendido, evaluacion: { verdaderoFalso: false, pares: [] } }, hechas(1, 2));
  assert.deepEqual(terminadoLocal("a", "comun"), [{ fecha: G, clases: [1, 2], programa: [1, 2, 3] }]);
});

test("con clases sin publicar: una para profundizar entra en el programa, y una esencial falta", () => {
  guardarTerminado("a", tramo([1, 2], [3], { clasesEnPrograma: 3 }), hechas(1, 2));
  assert.deepEqual(terminadoLocal("a", "comun")[0].programa, [1, 2, 3]);
  assert.equal(estado("a", tramo([1, 2], undefined, { clasesEnPrograma: 3 }), 1, 2).estado, "aprobada", "apagado, la que falta publicar ya estaba");
  guardado.clear();
  guardarTerminado("a", tramo([1, 2, 3], [3], { clasesEnPrograma: 4 }), hechas(1, 2));
  assert.equal(guardado.size, 0, "prendido, falta publicar una esencial");
});

test("habilita lo que sigue en ese camino, y en otro no", () => {
  guardarTerminado("a", prendido, hechas(1, 2));
  const sigue = { ...tramo([1]), id: "sigue", requiere: ["comun"], clases: [{ id: "sigue/01", numero: 1, pasos: 2 }] };
  const en = (camino) => avanceDeCarrera([apagado, sigue], (_, c) => (["comun/01", "comun/02"].includes(c) ? 2 : 0), undefined, false, (id) => terminadoLocal(camino, id)).get("sigue").estado;
  assert.deepEqual([en("a"), en("b")], ["disponible", "bloqueada"]);
});

test("viaja con el avance: se junta sin perder ninguna y de las iguales queda la fecha más vieja", () => {
  const k = claveTerminado("a", "comun");
  assert.ok(esDelAvance(k), "así también se borra al salir");
  const m = (fecha, clases, programa = [1, 2, 3]) => ({ fecha, clases, programa }), con = (...marcas) => ({ [k]: JSON.stringify({ marcas }) });
  for (const [l, r] of [[con(m(F, [1, 2])), con(m(G, [1, 2]))], [con(m(G, [1, 2])), con(m(F, [1, 2]))]]) {
    const { avance } = juntar(l, r);
    assert.deepEqual(JSON.parse(avance[k]).marcas, [m(F, [1, 2])]);
    assert.deepEqual(juntar(avance, r).cambiadas, []);
  }
  assert.deepEqual(JSON.parse(juntar(con(m(F, [1, 2])), con(m(G, [1]))).avance[k]).marcas, [m(F, [1, 2]), m(G, [1])]);
  assert.deepEqual(juntar({}, con(m(F, [1]))).avance, con(m(F, [1])));
  assert.deepEqual(juntarTerminado([], []), []);
});
