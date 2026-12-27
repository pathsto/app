// La aprobación de un tramo sin evaluación, por camino (site/src/lib/terminado.ts, docs/formato.md).
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claveTerminado, guardarRecuperado, guardarTerminado, juntarTerminado, leerTerminado, terminadoLocal, terminadoQueVale } from "../site/src/lib/terminado.ts";
import { avanceDeCarrera } from "../site/src/lib/avance.ts";
import { esDelAvance, juntar } from "../site/src/lib/llevar.ts";
import { avisoCorto, avisoLargo, sinAviso } from "../site/src/lib/programa-anterior.ts";
import { crearTraductor } from "../site/src/lib/traductor.ts";

import { conTerminado, erroresDeTerminados, programaDeTramo, sinRegistrar, terminadosHistoricos } from "./tramo-terminado.mjs";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
  assert.deepEqual([estado("a", apagado, 1, 2).estado, estado("a", apagado, 1, 2).programaAnterior], ["aprobada", { fecha: G, pedia: 2, quedan: 1, esenciales: [], nuevas: [] }]);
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
  assert.deepEqual([mas.estado, avisoCorto(es, mas.programaAnterior)], ["aprobada", "Aprobado\u00a0· Se sumó 1 clase nueva"]);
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
  assert.deepEqual(en(tramo([1, 2, 3], [])), ["aprobada", "Aprobado\u00a0· 1 clase pasó a ser esencial"]);
  assert.deepEqual(en(tramo([1, 2, 3, 4], [3])), ["aprobada", "Aprobado\u00a0· Se sumó 1 clase nueva"], "una esencial nueva");
  assert.deepEqual(en(tramo([1, 2, 3, 4, 5], [3])), ["aprobada", "Aprobado\u00a0· Se sumaron 2 clases nuevas"]);
  assert.deepEqual(en(tramo([1, 2, 3, 4], [])), ["aprobada", "Aprobado\u00a0· Ahora hay 2 clases esenciales más"], "una que ya estaba y una nueva");
  // Lo que no avisa: una nueva para profundizar, y una sin publicar hasta que se pueda abrir.
  assert.deepEqual(en(tramo([1, 2, 3, 4], [3, 4])), ["aprobada", null]);
  assert.deepEqual(en(tramo([1, 2, 3], [3], { clasesEnPrograma: 4 })), ["aprobada", null]);
  assert.deepEqual(en(tramo([1, 2, 3], undefined, { clasesEnPrograma: 4 })), ["aprobada", null]);
  // Apagados: las que eran para profundizar no entran en el aviso. Una nueva, sí.
  assert.deepEqual(en(apagado), ["aprobada", null]);
  assert.deepEqual(en(tramo([1, 2, 3, 4])), ["aprobada", "Aprobado\u00a0· Se sumó 1 clase nueva"]);
  // Al terminarlas, sale del aviso. Sin ninguna, no hay aviso.
  assert.deepEqual(en(tramo([1, 2, 3, 4], []), 4), ["aprobada", "Aprobado\u00a0· 1 clase pasó a ser esencial"]);
  assert.deepEqual(en(tramo([1, 2, 3, 4], []), 3, 4), ["aprobada", null]);
  // A una que ya se pedía se le sumó un paso: sigue aprobado, y no «pasó a ser esencial».
  assert.deepEqual(en({ ...prendido, clases: prendido.clases.map((c) => (c.numero === 2 ? { ...c, pasos: 3 } : c)) }), ["aprobada", null]);
  // Todo pasa a ser para profundizar: no avisa nada.
  assert.deepEqual(en(tramo([1, 2, 3, 4], [1, 2, 3, 4])), ["aprobada", null]);
  // Con dos marcas: la fecha es la más vieja y se conoce lo que tenía cualquiera de los dos programas.
  const dos = [{ fecha: G, clases: [1, 2], programa: [1, 2, 3] }, { fecha: F, clases: [1], programa: [1, 2, 4] }];
  for (const marcas of [dos, [...dos].reverse()]) {
    guardado.set(claveTerminado("c", "comun"), JSON.stringify({ marcas }));
    const { fecha, pedia, esenciales, nuevas } = estado("c", tramo([1, 2, 3, 4, 5], []), 1, 2).programaAnterior;
    assert.deepEqual([fecha, pedia, esenciales.map((c) => c.numero), nuevas.map((c) => c.numero)], [F, 1, [3, 4], [5]]);
  }
  // El otro camino no gana nada.
  assert.equal(estado("b", tramo([1, 2, 3], []), 1, 2).estado, "en-curso");
  assert.equal(estado("b", tramo([1, 2, 3, 4], [3]), 1, 2).programaAnterior, undefined);
});

test("el aviso largo nombra cada clase, en los dos idiomas", () => {
  const c = (numero) => ({ numero, titulo: `T${numero}` });
  const dice = (t, esenciales, nuevas, pedia = 2) => avisoLargo(t, { fecha: F, pedia, quedan: 1, esenciales: esenciales.map(c), nuevas: nuevas.map(c) }, "HOY").map((x) => (typeof x === "string" ? x : `[${x.texto}]`)).join("");
  assert.equal(dice(es, [3], []), "el HOY terminaste las clases que pedía para aprobarlo. Después, [la clase 3, «T3»], pasó a ser esencial. Tu aprobado no cambia, pero te conviene hacerla: lo que sigue puede darla por sabida.");
  assert.equal(dice(es, [], [17]), "el HOY terminaste las clases que pedía para aprobarlo. Después se sumó [la clase 17, «T17»]. Tu aprobado no cambia, pero te conviene hacerla: lo que sigue puede darla por sabida.");
  assert.equal(dice(es, [3, 5, 6], [17, 18]), "el HOY terminaste las clases que pedía para aprobarlo. Después, [la clase 3, «T3»], [la clase 5, «T5»], y [la clase 6, «T6»], pasaron a ser esenciales. Además se sumaron [la clase 17, «T17»], y [la clase 18, «T18»]. Tu aprobado no cambia, pero te conviene hacerlas: lo que sigue puede darlas por sabidas.");
  assert.equal(dice(en, [3], []), "on HOY you finished the classes you needed to pass it. Later, [class 3, “T3”], became essential. This stage still counts as passed, but the class is worth taking: what comes next may assume you know it.");
  assert.equal(dice(en, [], [17]), "on HOY you finished the classes you needed to pass it. [Class 17, “T17”], was added later. This stage still counts as passed, but the class is worth taking: what comes next may assume you know it.");
  assert.equal(dice(en, [], [17, 18]), "on HOY you finished the classes you needed to pass it. [Class 17, “T17”], and [class 18, “T18”], were added later. This stage still counts as passed, but the classes are worth taking: what comes next may assume you know them.");
  // Si pedía una sola clase ese día, en singular, también si se sumó más de una.
  assert.match(dice(es, [], [4], 1), /^el HOY terminaste la clase que pedía para aprobarlo\. Después/);
  assert.match(dice(en, [], [4, 5], 1), /^on HOY you finished the class you needed to pass it\. \[Class 4/);
  const conEvaluacion = (t, nuevas) => avisoLargo(t, { fecha: F, pedia: 2, quedan: 1, esenciales: [], nuevas: nuevas.map(c), evaluacion: true }, "HOY").map((x) => (typeof x === "string" ? x : `[${x.texto}]`)).join("");
  assert.equal(conEvaluacion(es, []), "el HOY terminaste las clases que pedía para aprobarlo. Después se sumó [una evaluación]. Para vos es opcional: tu aprobado no cambia, la hagas o no.");
  assert.equal(conEvaluacion(en, []), "on HOY you finished the classes you needed to pass it. [An assessment] was added later. It’s optional for you: your pass doesn’t change, whether you take it or not.");
  assert.equal(dice(es, [1], [13]), "el HOY terminaste las clases que pedía para aprobarlo. Después, [la clase 1, «T1»], pasó a ser esencial. Además se sumó [la clase 13, «T13»]. Tu aprobado no cambia, pero te conviene hacerlas: lo que sigue puede darlas por sabidas.");
  assert.equal(conEvaluacion(es, [4]), "el HOY terminaste las clases que pedía para aprobarlo. Después se sumó [la clase 4, «T4»]. Te conviene hacerla: lo que sigue puede darla por sabida. También se sumó [una evaluación], que para vos es opcional. Tu aprobado no cambia, hagas o no cualquiera de las dos.");
  assert.equal(conEvaluacion(en, [4]), "on HOY you finished the classes you needed to pass it. [Class 4, “T4”], was added later. It’s worth taking: what comes next may assume you know it. [An assessment] was also added, which is optional for you. This stage still counts as passed either way.");
  assert.equal(conEvaluacion(es, [4, 5]), "el HOY terminaste las clases que pedía para aprobarlo. Después se sumaron [la clase 4, «T4»], y [la clase 5, «T5»]. Te conviene hacerlas: lo que sigue puede darlas por sabidas. También se sumó [una evaluación], que para vos es opcional. Tu aprobado no cambia, hagas o no las clases o la evaluación.");
  assert.equal(conEvaluacion(en, [4, 5]), "on HOY you finished the classes you needed to pass it. [Class 4, “T4”], and [class 5, “T5”], were added later. They’re worth taking: what comes next may assume you know them. [An assessment] was also added, which is optional for you. This stage still counts as passed either way.");
  const corto = (t, a, b) => avisoCorto(t, { esenciales: Array(a).fill(0), nuevas: Array(b).fill(0) });
  assert.deepEqual([[1, 0], [2, 0], [0, 1], [0, 2], [1, 1], [0, 0]].map(([a, b]) => corto(en, a, b)), ["Passed\u00a0· 1 class is now essential", "Passed\u00a0· 2 classes are now essential", "Passed\u00a0· 1 new class was added", "Passed\u00a0· 2 new classes were added", "Passed\u00a0· 2 more classes are now essential", null]);
  assert.equal(corto(es, 2, 0), "Aprobado\u00a0· 2 clases pasaron a ser esenciales");
});

test("sin nada que avisar: cuándo terminó, y las que quedan solo si queda alguna", () => {
  const dice = (t, pedia, quedan) => sinAviso(t, { fecha: F, pedia, quedan, esenciales: [], nuevas: [] }, "HOY");
  const una = "el HOY terminaste la clase que pedía para aprobarlo.", varias = "el HOY terminaste las clases que pedía para aprobarlo.";
  assert.deepEqual([0, 1, 2].map((n) => dice(es, 1, n)), [una, `${una} La clase que todavía no hiciste la podés hacer cuando quieras.`, `${una} Las clases que todavía no hiciste las podés hacer cuando quieras.`]);
  assert.deepEqual([0, 1, 2].map((n) => dice(es, 2, n)), [varias, ...Array(2).fill(`${varias} Las que todavía no hiciste las podés hacer cuando quieras.`)]);
  const one = "on HOY you finished the class you needed to pass it.", many = "on HOY you finished the classes you needed to pass it.";
  assert.deepEqual([0, 1, 2].map((n) => dice(en, 1, n)), [one, `${one} You can take the class you haven’t done whenever you like.`, `${one} You can take the classes you haven’t done whenever you like.`]);
  assert.deepEqual([0, 1, 2].map((n) => dice(en, 2, n)), [many, ...Array(2).fill(`${many} You can take the ones you haven’t done whenever you like.`)]);
  // Cuentan las publicadas sin terminar, también las de profundizar y aunque estén ocultas. Una sin publicar todavía no se puede hacer.
  guardarTerminado("a", prendido, hechas(1, 2));
  const quedan = (m, ocultas, ...ns) => avanceDeCarrera([m], (_, c) => (ns.includes(Number(c.slice(-1))) ? 2 : 0), undefined, ocultas, (id) => terminadoLocal("a", id)).get("comun").programaAnterior?.quedan;
  const sinPublicar = tramo([1, 2, 3], undefined, { clasesEnPrograma: 4 });
  assert.deepEqual([quedan(apagado, false, 1, 2), quedan(sinPublicar, false, 1, 2), quedan(sinPublicar, false, 1, 2, 3)], [1, 1, 0]);
  // A las que se pedían se les sumó un paso: ya las hizo.
  assert.deepEqual([quedan(apagado, false), quedan(apagado, false, 2), quedan(apagado, false, 3), quedan(sinPublicar, false, 1, 3)], [1, 1, 0, 0]);
  const conProfundas = tramo([1, 2, 3, 4], [3], { clasesEnPrograma: 5 });
  for (const ocultas of [false, true]) assert.equal(quedan(conProfundas, ocultas, 1, 2, 4), 1);
});

test("una evaluación sin verdadero o falso ni casos no aprueba nada: cuentan las clases, y también queda guardado", () => {
  guardarTerminado("a", { ...prendido, evaluacion: { verdaderoFalso: false, pares: [] } }, hechas(1, 2));
  assert.deepEqual(terminadoLocal("a", "comun"), [{ fecha: G, clases: [1, 2], programa: [1, 2, 3] }]);
});

test("se suma una evaluación: sigue aprobado en ese camino y no se da por hecha; quien no había terminado se rige por ella", () => {
  guardarTerminado("a", prendido, hechas(1, 2));
  const regla = { verdaderoFalso: true, pares: [], criterios: [], esenciales: [] };
  const con = (m, camino, ns, pasada, clases) => {
    const a = avanceDeCarrera([{ ...m, evaluacion: { ...regla, ...(clases ? { clases } : {}) } }], (_, c) => (ns.includes(Number(c.slice(-1))) ? 2 : 0), () => ({ verdaderoFalso: pasada, intentos: [], desafios: [] }), false, (id) => terminadoLocal(camino, id)).get("comun");
    return [a.estado, avisoCorto(es, a.programaAnterior), a.faltaEvaluacion.length];
  };
  const mas = tramo([1, 2, 3, 4], [3]), SE_SUMO = "Aprobado\u00a0· Se sumó una evaluación", CLASE = "Aprobado\u00a0· Se sumó 1 clase nueva", CAMBIOS = "Aprobado\u00a0· Hay cambios en el tramo";
  for (const m of [prendido, apagado]) {
    assert.deepEqual(con(m, "a", [1, 2], false), ["aprobada", SE_SUMO, 1]);
    assert.deepEqual(con(m, "a", [1, 2], true), ["aprobada", null, 0], "la pasó: aprobado por la evaluación");
    const paso = avanceDeCarrera([{ ...m, evaluacion: regla }], (_, c) => (/[12]$/.test(c) ? 2 : 0), () => ({ verdaderoFalso: true, intentos: [], desafios: [] }), false, (id) => terminadoLocal("a", id)).get("comun");
    assert.equal(paso.programaAnterior, undefined, "y Mi avance dice eso, no que terminó las clases");
    for (const ns of [[1], [1, 2]]) assert.deepEqual(con(m, "b", ns, false), ["en-curso", null, 1], "sin la marca, rige la evaluación");
  }
  // Con una clase nueva también: al resolver una cosa, queda el aviso de la otra.
  for (const clases of [undefined, [1, 2]]) {
    assert.deepEqual(con(mas, "a", [1, 2], false, clases), ["aprobada", CAMBIOS, 1]);
    assert.deepEqual(con(mas, "a", [1, 2], true, clases), ["aprobada", CLASE, 0]);
    assert.deepEqual(con(mas, "a", [1, 2, 4], false, clases), ["aprobada", SE_SUMO, 1]);
    assert.deepEqual(con(mas, "a", [1, 2, 4], true, clases), ["aprobada", null, 0]);
  }
  assert.equal(con(mas, "b", [1, 2], true, [1, 2])[0], "en-curso", "el otro camino no gana la clase que falta");
  // Desde que hay evaluación, terminar las clases no guarda nada.
  guardarTerminado("b", { ...prendido, evaluacion: regla }, hechas(1, 2));
  assert.deepEqual(terminadoLocal("b", "comun"), []);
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

// Un cambio registrado (tramos-terminados.json). Son datos inventados.
const CAMBIO = "2026-12-21T10:00:00.000Z", TARDE = "2026-12-23T10:00:00.000Z", PASOS = ["leer", "hacer"];
const pedia = (ns, mas = {}) => ({ hasta: CAMBIO, clases: Object.fromEntries(ns.map((n) => [n, PASOS])), programa: ns, ...mas });
/** Lo guardado en un navegador: clase → la fecha de cada paso. */
const pasos = (x) => (_, clase) => { const f = x[Number(clase.slice(-1))]; return f ? { completos: Object.keys(f), fechas: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) } : null; };
const toda = (fecha) => ({ leer: fecha, hacer: fecha });
/** Cómo queda el tramo en el camino «a» con esos pasos. */
const queda = (m, leer) => avanceDeCarrera([m], (a, c) => leer(a, c)?.completos.length ?? 0, undefined, false, () => terminadoQueVale("a", m, leer)).get("comun");
const cambiado = (mas) => tramo([1, 2, 3], undefined, { terminados: [pedia([1, 2])], ...mas });

test("sincronización tardía: con todos los pasos de antes del cambio recupera el aprobado, con la fecha del último", () => {
  const m = cambiado(), leer = pasos({ 1: toda(F), 2: { leer: F, hacer: "2026-12-20T18:00:00.000Z" } });
  // Un dispositivo solo no alcanza. Con lo del otro, sí.
  guardarRecuperado("a", m, pasos({ 1: toda(F) }));
  assert.equal(guardado.size, 0);
  guardarRecuperado("a", m, leer);
  assert.deepEqual(terminadoLocal("a", "comun"), [{ fecha: "2026-12-20T18:00:00.000Z", clases: [1, 2], programa: [1, 2] }]);
  const a = queda(m, leer);
  assert.deepEqual([a.estado, avisoCorto(es, a.programaAnterior)], ["aprobada", "Aprobado\u00a0· Se sumó 1 clase nueva"]);
  assert.deepEqual(terminadoLocal("b", "comun"), [], "solo en ese camino");
  const antes = [...guardado];
  guardarRecuperado("a", m, leer);
  assert.deepEqual([...guardado], antes, "una sola vez");
});

test("sin la evidencia completa no se recupera nada", () => {
  const recupera = (x, m = cambiado()) => { guardado.clear(); guardarRecuperado("a", m, pasos(x)); return guardado.size > 0; };
  assert.ok(recupera({ 1: toda(F), 2: toda(F) }));
  for (const [que, x] of [
    ["falta un paso", { 1: toda(F), 2: { leer: F } }], ["un paso sin fecha", { 1: toda(F), 2: { leer: F, hacer: "" } }], ["una fecha que no se lee", { 1: toda(F), 2: { leer: F, hacer: "ayer" } }],
    ["un paso de después", { 1: toda(F), 2: { leer: F, hacer: TARDE } }], ["justo en el cambio", { 1: toda(F), 2: { leer: F, hacer: CAMBIO } }], ["los pasos son otros", { 1: toda(F), 2: { leer: F, otro: F } }], ["nada", {}],
  ]) assert.equal(recupera(x), false, que);
  const x = { 1: toda(F), 2: toda(F) };
  assert.equal(recupera(x, tramo([1, 2, 3])), false, "un cambio que no está registrado");
  assert.equal(recupera(x, cambiado({ terminados: [pedia([1, 2], { clases: { 1: PASOS, 2: [] } })] })), false, "pedía una sin publicar");
  assert.equal(recupera(x, cambiado({ ambito: undefined })), false);
});

test("si se sumó una evaluación, recuperar no la da por rendida", () => {
  const m = cambiado({ evaluacion: { verdaderoFalso: true, pares: [], criterios: [], esenciales: [] } }), leer = pasos({ 1: toda(F), 2: toda(F) });
  guardarRecuperado("a", m, leer);
  const a = avanceDeCarrera([m], () => 2, () => ({ verdaderoFalso: false, intentos: [], desafios: [] }), false, () => terminadoQueVale("a", m, leer)).get("comun");
  assert.deepEqual([a.estado, a.faltaEvaluacion, avisoCorto(es, a.programaAnterior)], ["aprobada", ["verdadero-falso"], "Aprobado\u00a0· Se sumó una evaluación"]);
  assert.deepEqual([...guardado.keys()], [claveTerminado("a", "comun")]);
});

const marcar = (...marcas) => guardado.set(claveTerminado("a", "comun"), JSON.stringify({ marcas: marcas.map(([fecha, clases, programa = clases]) => ({ fecha, clases, programa })) }));

test("una pestaña vieja que termina después del cambio no aprueba, y lo guardado no se borra", () => {
  const m = cambiado(), tarde = pasos({ 1: toda(F), 2: toda(TARDE) }), marca = [{ fecha: TARDE, clases: [1, 2], programa: [1, 2] }];
  guardarTerminado("a", tramo([1, 2]), (_, c) => ({ pasos: 2, fecha: c.endsWith("2") ? TARDE : F }));
  guardarRecuperado("a", m, tarde);
  assert.deepEqual([terminadoLocal("a", "comun"), terminadoQueVale("a", m, tarde), queda(m, tarde).estado], [marca, [], "en-curso"]);
  assert.equal(queda(tramo([1, 2, 3]), tarde).estado, "aprobada", "sin el registro no se puede saber");
  // Llega de otro dispositivo que había terminado antes: queda la fecha más vieja.
  const antes = pasos({ 1: toda(F), 2: toda(F) });
  guardarRecuperado("a", m, antes);
  assert.deepEqual([terminadoLocal("a", "comun"), queda(m, antes).estado], [[{ ...marca[0], fecha: F }], "aprobada"]);
});

test("recuperar suma: las otras aprobaciones guardadas quedan", () => {
  guardado.clear();
  marcar([F, [1, 2, 3]]);
  guardarRecuperado("a", cambiado(), pasos({ 1: toda(F), 2: toda(F) }));
  assert.deepEqual(terminadoLocal("a", "comun").map((x) => [x.fecha, x.clases]).sort(), [[F, [1, 2]], [F, [1, 2, 3]]]);
});

test("la aprobación guardada se conserva si no se sabe que sea de una pestaña vieja", () => {
  const nada = () => null, vale = (m, ...marcas) => { marcar(...marcas); return terminadoQueVale("a", m, nada).length; };
  assert.equal(vale(cambiado(), [F, [1, 2]]), 1, "es de antes del cambio, y los pasos ya no están");
  assert.equal(vale(cambiado(), [TARDE, [1, 2, 3]]), 1, "nombra lo que pide hoy");
  assert.equal(vale(cambiado(), [TARDE, [1, 2], [1, 2, 9]]), 1, "nombra unas clases que no están registradas, por ejemplo de otros niveles");
  assert.equal(vale(cambiado(), [CAMBIO, [1, 2]]), 0, "justo en el cambio, ya no");
  // Un paso sin fecha, de un respaldo viejo, alcanza solo con una marca de cuando se pedía eso. Dejó de pedirlo dos veces.
  const sinFecha = pasos({ 1: toda(F), 2: { leer: F, hacer: "" } }), m = cambiado({ terminados: [pedia([1, 2]), pedia([1, 2], { hasta: "2026-12-27T10:00:00.000Z" })] });
  for (const [marcas, cuantas] of [[[], 0], [[[TARDE, [1, 2]]], 1], [[[TARDE, [1, 2], [1, 2, 9]]], 1], [[["2026-12-27T10:00:00.000Z", [1, 2]]], 0]]) { marcar(...marcas); assert.equal(terminadoQueVale("a", m, sinFecha).length, cuantas, JSON.stringify(marcas)); }
});

test("volver a pedir lo de antes: terminarlo mientras tanto vale, y con el cambio siguiente se conserva", () => {
  // Pedía 1 y 2; sumó la 3; volvió atrás, y en otro cambio sumó la 4.
  const OTRO = "2026-12-27T10:00:00.000Z", vuelto = tramo([1, 2, 4], undefined, { terminados: [pedia([1, 2]), pedia([1, 2], { hasta: OTRO }), { clases: { 1: PASOS, 2: PASOS, 4: PASOS }, programa: [1, 2, 4] }] });
  const estado = (m, fecha) => { marcar([fecha, [1, 2]]); return queda(m, pasos({ 1: toda(F), 2: toda(fecha) })).estado; };
  assert.deepEqual([F, TARDE, "2026-12-26T10:00:00.000Z"].map((f) => estado({ ...tramo([1, 2]), terminados: cambiado().terminados }, f)), ["aprobada", "aprobada", "aprobada"], "mientras pide lo de antes");
  assert.deepEqual([F, TARDE, "2026-12-26T10:00:00.000Z", OTRO].map((f) => estado(vuelto, f)), ["aprobada", "aprobada", "aprobada", "en-curso"], "después del cambio siguiente");
});

test("lo que quedó pidiendo desde el último cambio registrado no aprueba por sí solo: puede haber salido otro", () => {
  const todo = pasos({ 1: toda(F), 2: toda(TARDE), 3: toda(TARDE) }), terminados = [pedia([1, 2]), { clases: { 1: PASOS, 2: PASOS, 3: PASOS }, programa: [1, 2, 3] }];
  const conClase = tramo([1, 2, 3, 4], undefined, { terminados }), conEvaluacion = tramo([1, 2, 3], undefined, { terminados, evaluacion: { verdaderoFalso: true, pares: [], criterios: [], esenciales: [] } });
  assert.deepEqual([conClase, conEvaluacion].map((m) => [terminadoQueVale("a", m, todo).length, queda(m, todo).estado === "aprobada"]), [[0, false], [0, false]]);
  // Con su marca, sí.
  guardarTerminado("a", tramo([1, 2, 3]), () => ({ pasos: 2, fecha: TARDE }));
  assert.deepEqual([conClase, conEvaluacion].map((m) => terminadoQueVale("a", m, todo).length), [1, 1]);
});

test("si solo se suma un paso, una pestaña vieja no gana, tampoco con otro cambio después", () => {
  const MAS = [...PASOS, "mas"], T2 = "2026-12-25T10:00:00.000Z", con = (dos) => ({ 1: PASOS, 2: dos }), primero = { hasta: CAMBIO, clases: con(PASOS), programa: [1, 2] };
  const unPaso = tramo([1, 2], undefined, { terminados: [primero, { clases: con(MAS), programa: [1, 2] }] }); unPaso.clases[1].pasos = 3;
  const otraClase = tramo([1, 2, 3], undefined, { terminados: [primero, { hasta: T2, clases: con(MAS), programa: [1, 2] }, { clases: { ...con(MAS), 3: PASOS }, programa: [1, 2, 3] }] }); otraClase.clases[1].pasos = 3;
  const estados = (dos) => { marcar([TARDE, [1, 2]]); const leer = pasos({ 1: toda(F), 2: dos }); return [queda(unPaso, leer).estado, queda(otraClase, leer).estado]; };
  assert.deepEqual(estados(toda(TARDE)), ["en-curso", "en-curso"], "le falta el paso nuevo");
  // La marca ya estaba guardada con las mismas clases. El paso lo hizo después, antes del cambio siguiente.
  assert.deepEqual(estados({ ...toda(TARDE), mas: "2026-12-24T10:00:00.000Z" }), ["aprobada", "aprobada"]);
  assert.deepEqual(estados({ ...toda(TARDE), mas: "2026-12-26T10:00:00.000Z" }), ["aprobada", "en-curso"]);
});

test("al azar: aprueba quien terminó un programa mientras se pedía, y nadie más", () => {
  // El sitio cambia y siempre se registra. Alguien hace pasos en orden cualquiera; una pestaña vieja puede guardar marcas de un programa cerrado.
  let semilla = 7; const azar = (n) => { semilla = (semilla + 0x6d2b79f5) | 0; let x = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) % n; }, dia = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString();
  let si = 0, no = 0;
  for (let vez = 0; vez < 4000; vez++) {
    const programas = [{ 1: ["a"], ...(azar(2) ? { 2: ["a"] } : {}) }], cierres = [];
    for (let t = 10; t < 40; t += 10) {
      const ultimo = structuredClone(programas.at(-1)), que = azar(3), n = 1 + azar(4);
      if (que === 0 && programas.length > 1) { cierres.push(t); programas.push(structuredClone(programas[azar(programas.length - 1)])); continue; }
      ultimo[n] = [...(ultimo[n] ?? []), `p${t}`]; cierres.push(t); programas.push(ultimo);
    }
    const hecho = {}; for (let n = 1; n < 5; n++) for (const p of ["a", "p10", "p20", "p30"]) if (azar(8)) hecho[`${n}${p}`] = azar(45);
    const terminoEn = (p) => Math.max(...Object.entries(p).flatMap(([n, ps]) => ps.map((x) => hecho[n + x] ?? Infinity)));
    const numerosDe = (p) => Object.keys(p).map(Number), leer = (_, c) => { const n = c.slice(-1), suyos = Object.keys(hecho).filter((k) => k[0] === n); return { completos: suyos.map((k) => k.slice(1)), fechas: Object.fromEntries(suyos.map((k) => [k.slice(1), dia(hecho[k])])) }; };
    // Las marcas de quien terminó un programa con la página abierta desde entonces, en el orden que sea.
    const marcas = programas.filter((p) => terminoEn(p) < Infinity && azar(2)).map((p) => [dia(terminoEn(p)), numerosDe(p)]); marcar(...marcas);
    const m = { ...tramo(numerosDe(programas.at(-1))), terminados: programas.map((p, i) => ({ ...(cierres[i] ? { hasta: dia(cierres[i]) } : {}), clases: p, programa: numerosDe(p) })) };
    guardarRecuperado("a", m, leer);
    // Quien cumple lo de hoy está aprobado aunque no tenga marca.
    const debe = programas.some((p, i) => terminoEn(p) < (cierres[i] ?? Infinity));
    assert.equal(terminadoQueVale("a", m, leer).length > 0 || terminoEn(programas.at(-1)) < Infinity, debe, JSON.stringify({ programas, hecho, marcas }));
    debe ? si++ : no++;
  }
  assert.ok(si > 400 && no > 400, `${si} y ${no}`);
});

const plan = (ns, mas = {}) => programaDeTramo({ clases: ns.map((n) => ({ numero: n, carpeta: `0${n}`, ...(mas[n] ?? {}) })), ...(mas.evaluacion ? { evaluacion: mas.evaluacion } : {}) }, (c) => c.pasos ?? PASOS, true);
const HEX = { a: "a".repeat(40), b: "b".repeat(40), c: "c".repeat(40) }, sitio = (armado, commit) => ({ armado, repos: { "o/r": commit } });
const opciones = { anterior: sitio("2026-12-20T09:00:00Z", HEX.a), publicado: sitio("2026-12-21T09:58:00Z", HEX.b), repo: "o/r", a: HEX.b, ahora: Date.parse("2026-12-28T00:00:00Z") };

test("lo que pide el registro es lo mismo que cuenta el sitio", () => {
  const P = { nivel: "profundizar" };
  assert.deepEqual(plan([1, 2, 3], { 3: P }), { clases: { 1: PASOS, 2: PASOS }, programa: [1, 2, 3] });
  assert.deepEqual(plan([1, 2], { 1: P, 2: P }), { clases: { 1: PASOS, 2: PASOS }, programa: [1, 2] }, "si son todas para profundizar, van todas");
  assert.deepEqual(plan([1, 2], { 2: { ...P, carpeta: null } }).programa, [1, 2]);
  assert.deepEqual(plan([1, 2], { 2: { carpeta: null } }), { clases: { 1: PASOS, 2: [] }, programa: [1] });
  assert.equal(plan([1], { evaluacion: { examinador: "x" } }).evaluacion, undefined, "sin prueba ni casos no aprueba nada");
});

test("el registro pide un cambio que se haya publicado y que pida más, y el version.json de antes y el de después", () => {
  const va = (antes, hoy, mas = {}, todos = {}, fecha = CAMBIO) => conTerminado(todos, "a/comun", antes, hoy, fecha, { ...opciones, ...mas });
  const uno = plan([1, 2]), dos = plan([1, 2, 3]), tres = plan([1, 2, 3, 4]), hecho = va(uno, dos), AHORA = opciones.ahora;
  assert.deepEqual(hecho["a/comun"], [{ hasta: CAMBIO, ...uno, despues: dos, repo: "o/r", de: HEX.a, a: HEX.b, desde: opciones.anterior.armado, armado: opciones.publicado.armado }]);
  assert.deepEqual(erroresDeTerminados(hecho, AHORA), []);
  for (const [antes, hoy, dice] of [[plan([1, 2], { evaluacion: { verdadero_falso: {} } }), dos, /ya tenía una evaluación/], [plan([1, 2], { 2: { carpeta: null } }), dos, /sin publicar/], [dos, uno, /no pide nada más/], [uno, uno, /no pide nada más/]]) assert.throws(() => va(antes, hoy), dice);
  for (const [mas, dice] of [
    [{ publicado: { ...opciones.publicado, repos: {} } }, /--publicado no dice con qué commit/], [{ anterior: { ...opciones.anterior, repos: {} } }, /--antes no dice con qué commit/], [{ publicado: sitio(opciones.publicado.armado, HEX.c) }, /la carpeta está en/],
    [{ publicado: { repos: opciones.publicado.repos } }, /cuándo se armó/], [{ publicado: sitio("2026", HEX.b) }, /cuándo se armó/], [{ anterior: sitio("2026-12-21T09:59:00Z", HEX.a) }, /no es anterior/], [{ publicado: sitio("2026-12-21T11:00:00Z", HEX.b) }, /misma consulta/], [{ ahora: Date.parse(F) }, /futura/],
  ]) assert.throws(() => va(uno, dos, mas), dice);
  // Un segundo cambio va después del primero, con el sitio que ya lo tenía. Si en el medio hubo otro sin registrar, avisa.
  const luego = { anterior: opciones.publicado, publicado: sitio("2026-12-23T09:00:00Z", HEX.c), a: HEX.c };
  assert.throws(() => va(dos, tres, luego, hecho, "2026-12-21T10:00:00Z"), /misma consulta/);
  assert.throws(() => va(dos, tres, { ...luego, anterior: opciones.anterior }, hecho, TARDE), /es de antes de ese/);
  const bien = va(dos, tres, luego, hecho, TARDE);
  assert.deepEqual([bien["a/comun"].length, erroresDeTerminados(bien, AHORA), sinRegistrar(bien["a/comun"]), sinRegistrar(hecho["a/comun"])], [2, [], false, false]);
  assert.equal(sinRegistrar(va(uno, tres, luego, hecho, TARDE)["a/comun"]), true);
  assert.equal(sinRegistrar(va(dos, tres, luego, va(uno, plan([1, 2], { evaluacion: { verdadero_falso: {} } })), TARDE)["a/comun"]), true, "había sumado una evaluación");
  // Con algo registrado, también va uno que vuelve a lo de antes.
  const vuelto = va(dos, uno, luego, hecho, TARDE);
  assert.deepEqual([vuelto["a/comun"].length, erroresDeTerminados(vuelto, AHORA)], [2, []]);
  assert.throws(() => va(dos, dos, luego, hecho, TARDE), /no pide nada más/);
  // El sitio recibe hasta cuándo se pidió cada cosa y lo que pide desde el último cambio, salvo que haya sumado una evaluación.
  const archivo = join(mkdtempSync(join(tmpdir(), "gufa-")), "t.json"), lee = (x, t = "comun") => { writeFileSync(archivo, JSON.stringify(x)); return terminadosHistoricos("a", t, archivo); };
  assert.deepEqual(lee(bien), [{ hasta: CAMBIO, ...uno }, { hasta: TARDE, ...dos }, tres]);
  assert.deepEqual(lee(va(uno, plan([1, 2], { evaluacion: { verdadero_falso: {} } }))), [{ hasta: CAMBIO, ...uno }]);
  assert.equal(lee(bien, "otro"), undefined);
  // Un registro mal escrito corta el validador.
  const e = hecho["a/comun"][0];
  for (const roto of [{ x: [] }, { "a/b": {} }, { "a/b": [] }, ...[{}, null, { ...e, hasta: "2026" }, { ...e, hasta: "2026-12-21T10:00" }, { ...e, hasta: "2027-01-01T00:00:00Z" }, { ...e, armado: undefined }, { ...e, armado: TARDE }, { ...e, desde: undefined }, { ...e, desde: e.armado }, { ...e, despues: undefined }, { ...e, despues: uno }, { ...e, despues: { ...dos, evaluacion: 1 } },
    { ...e, evaluacion: true }, { ...e, clases: { 1: [] } }, { ...e, clases: {} }, { ...e, programa: [2, 1] }, { ...e, programa: [1] }, { ...e, repo: undefined }, { ...e, de: "abc" }, { ...e, a: e.de }].map((x) => ({ "a/b": [x] })), { "a/b": [e, e] }]) assert.equal(erroresDeTerminados(roto, AHORA).length, 1, JSON.stringify(roto).slice(0, 200));
});

test("la herramienta lee de Git lo que pedía, y el camino y sus niveles de la app", () => {
  const tools = import.meta.dirname, raiz = mkdtempSync(join(tmpdir(), "gufa-")), dir = join(raiz, "camino"), archivo = join(raiz, "t.json"), tramoDir = join(dir, "tramos/medir");
  cpSync(join(tools, "ejemplo"), dir, { recursive: true });
  const git = (...x) => execFileSync("git", ["-C", dir, "-c", "user.name=Prueba", "-c", "user.email=prueba@example.invalid", ...x], { encoding: "utf8" }).trim();
  const ruta = join(tramoDir, "tramo.json"), t = JSON.parse(readFileSync(ruta, "utf8")), camino = JSON.parse(readFileSync(join(dir, "camino.json"), "utf8"));
  // El tramo de ejemplo tiene sus clases sin publicar: se publican una esencial y una para profundizar, y después otra.
  const publica = (...ns) => {
    for (const n of ns) cpSync(join(dir, "tramos/contar/clases/01-contar-renglones"), join(tramoDir, `clases/0${n}-x`), { recursive: true });
    writeFileSync(ruta, JSON.stringify({ ...t, evaluacion: undefined, clases: ns.map((n) => ({ numero: n, titulo: "X", carpeta: `0${n}-x`, nivel: n === 2 ? "profundizar" : "esencial" })) }));
    git("add", "-A"); git("commit", "-qm", "x");
    return git("rev-parse", "HEAD");
  };
  git("init", "-q");
  git("add", "-A"); git("commit", "-qm", "x");
  const antes = publica(1, 2), despues = publica(1, 2, 3), version = (nombre, armado, commit) => { const r = join(raiz, nombre); writeFileSync(r, JSON.stringify({ armado, repos: { [camino.repo]: commit } })); return r; };
  const viejo = version("antes.json", "2026-01-01T10:00:00Z", antes), nuevo = version("version.json", "2026-01-02T10:00:00Z", despues);
  const correr = (id, env = {}, de = viejo) => { writeFileSync(archivo, "{}"); return spawnSync(process.execPath, [join(tools, "tramo-terminado.mjs"), tramoDir, "--camino", id, "--antes", de, "--publicado", nuevo, "--efectiva", "2026-01-02T10:05:00Z"], { encoding: "utf8", env: { ...process.env, CAMINOS: dir, TRAMOS_TERMINADOS: archivo, ...env } }); };
  const guardada = () => JSON.parse(readFileSync(archivo, "utf8"))[`${camino.id}/medir`]?.[0];
  assert.match(correr("otro").stderr, /no está el camino otro/);
  assert.match(correr(camino.id, {}, version("igual.json", "2026-01-01T10:00:00Z", despues)).stderr, /no pide nada más/);
  const ajeno = correr(camino.id, {}, version("ajeno.json", "2026-01-01T10:00:00Z", HEX.a));
  assert.match(ajeno.stderr, /no es anterior/);
  assert.equal(guardada(), undefined, "si algo falla, no se guarda nada");
  const r = correr(camino.id);
  assert.equal(r.status, 0, r.stderr);
  const e = guardada();
  assert.deepEqual([Object.keys(e.clases), e.programa, e.despues.programa, e.de, e.a, e.repo, e.armado], [["1", "2"], [1, 2], [1, 2, 3], antes, despues, camino.repo, "2026-01-02T10:00:00Z"]);
  assert.deepEqual(e.clases[1], JSON.parse(readFileSync(join(tramoDir, "clases/01-x/clase.json"), "utf8")).pasos.map((p) => p.id));
  assert.equal(correr(camino.id, { NIVELES_DE_PRUEBA: dir }).status, 0);
  assert.deepEqual([Object.keys(guardada().clases), guardada().programa], [["1"], [1, 2]], "con los niveles prendidos en ese camino, la de profundizar no se pide");
  assert.equal(r.stderr, "", "sin avisos");
  // Un camino que no pide ese tramo.
  const otro = join(raiz, "otro"); cpSync(dir, otro, { recursive: true });
  const suPlan = (cambia) => { const x = structuredClone(camino); cambia(x); writeFileSync(join(otro, "camino.json"), JSON.stringify(x)); };
  suPlan((x) => { x.id = "otro"; x[x.tramos ? "tramos" : "materias"] = (x.tramos ?? x.materias).filter((y) => y.id !== "medir"); });
  assert.match(correr("otro", { CAMINOS: `${dir},${otro}` }).stderr, /no pide el tramo medir/);
  // Entre los dos commits, el tramo pidió otra cosa: pudo salir publicada.
  const ultimo = publica(1, 2, 3, 4); version("version.json", "2026-01-02T10:00:00Z", ultimo);
  const saltea = correr(camino.id);
  assert.deepEqual([saltea.status, /pidió otra cosa/.test(saltea.stderr), saltea.stderr.includes(despues.slice(0, 7))], [0, true, true], saltea.stderr);
  // Un registro mal escrito corta el validador.
  writeFileSync(archivo, JSON.stringify({ "x/y": [] }));
  const valida = spawnSync(process.execPath, [join(tools, "validar.mjs"), join(tools, "ejemplo")], { encoding: "utf8", env: { ...process.env, BASES: join(tools, "ejemplo-base"), CAPSULAS: "", ATAJOS: "", WIKIPEDIA: "no", TRAMOS_TERMINADOS: archivo } });
  assert.deepEqual([valida.status, /tramos-terminados\.json: x\/y/.test(valida.stderr)], [1, true], valida.stderr.slice(-500));
  writeFileSync(ruta, `${readFileSync(ruta, "utf8")} `);
  assert.match(correr(camino.id).stderr, /cambios sin guardar/);
});
