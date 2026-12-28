// Las versiones de la evaluación en el sitio (site/src/lib/versiones.ts): cómo se leen los intentos guardados cuando cambia la
// lista, qué aprobación se guarda y qué se avisa de la prueba. La entrada de cada versión la arma tools/versiones.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { datosDe, diaLocal, faltaParaAprobar, intentoSuficiente, marcasNuevas, parLogrado, recortarIntentos } from "../site/src/lib/aprobacion.ts";
import { evidenciaCasos, resultadosCasos } from "../site/src/lib/repaso.ts";
import { crearTraductor } from "../site/src/lib/traductor.ts";
import { avisoDeHoy, avisoDePrueba, idConVersion, intentosDeHoy, marcasConVersiones, posicionesPara, recortarLista, reglaDeVersion, textoAvisoPrueba, versionDelBorrador, versionesDePrueba } from "../site/src/lib/versiones.ts";

/** Una versión con criterios escritos como «c01 c02 | c03»: logrado y destacado. */
const v = (version, criterios, mas = {}) => {
  const partes = criterios.map((c) => c.split("|").map((x) => x.trim().split(/\s+/).filter(Boolean)));
  return { version, ids: mas.ids ?? partes.flatMap(([l, d = []]) => [...l, ...d]), criterios: partes.map(([logrado, destacado = []]) => ({ logrado, destacado })), esenciales: mas.esenciales ?? partes.map((_, i) => i + 1), pares: [{ caso: "A", variante: "A2" }], ...(mas.clases ? { clases: mas.clases } : {}), ...(mas.prueba ? { prueba: mas.prueba } : {}) };
};
const regla = (versiones, sin_version = "1") => ({ ...reglaDeVersion(versiones.at(-1)), posiciones: { sin_version, versiones } });
const DIA = (n) => `2026-12-${String(n).padStart(2, "0")}T12:00:00.000Z`;
/** Un intento con esas posiciones marcadas; con version, la dice en el id. */
const intento = (caso, dia, posiciones, version, mas) => ({ id: `i-${caso}-${dia}${version ? `~v${version}` : ""}`, caso, fecha: DIA(dia), casillas: Object.fromEntries(posiciones.map((n) => [n, "porque sí"])), confianza: [], ...mas });
const prueba = (total, aprueba, mas) => ({ fecha: DIA(1), puntaje: aprueba, total, aprueba, aprobado: true, ...mas });
const aprobada = (r, vf, intentos, antes = []) => {
  const marcas = marcasConVersiones(r, vf, intentos, antes) ?? antes;
  return { falta: faltaParaAprobar(r, datosDe(vf, intentosDeHoy(r, intentos), marcas)), marcas };
};
const HECHO = [intento("A", 2, [0, 1, 2]), intento("A2", 3, [0, 1, 2])];
const V1 = v("1", ["c01 c02", "c03"]);

test("insertar, mover, sacar y reemplazar una casilla: cada intento sigue apuntando a la suya", () => {
  const marcadas = (v2, i = HECHO[0]) => { const r = regla([V1, v2]); const [x] = intentosDeHoy(r, [i]); return [Object.keys(x.casillas).map((k) => v2.ids[k]), x.cambiados ?? {}]; };
  assert.deepEqual(marcadas(v("2", ["c04 c01 c02", "c03"])), [["c01", "c02", "c03"], { 0: 1 }], "insertar: el primero pide algo más que ese día");
  assert.deepEqual(marcadas(v("2", ["c03", "c02 c01"])), [["c03", "c02", "c01"], {}], "mover");
  assert.deepEqual(marcadas(v("2", ["c01", "c03"])), [["c01", "c03"], {}], "sacar");
  assert.deepEqual(marcadas(v("2", ["c01 c04", "c03"])), [["c01", "c03"], { 0: 1 }], "reemplazar");
  assert.deepEqual(marcadas(v("2", ["c04 c01 c02 c05", "c06 c07 c08"])), [["c01", "c02"], { 0: 2, 1: "nuevo" }], "cuántas se sumaron a cada criterio, o si es nuevo entero");
  assert.deepEqual(marcadas(v("2", ["c01 c02", "c03", "c04"])), [["c01", "c02", "c03"], { 2: "nuevo" }], "un criterio más");
  // Con casillas que ese día estaban en otro lado, el criterio no es nuevo: se le sumaron.
  assert.deepEqual(marcadas(v("2", ["c01", "c03", "c02 c04"]))[1], { 2: 1 }, "una venía de otro criterio");
  assert.deepEqual(marcadas(v("2", ["c01 c02", "c04 | c03"]))[1], { 1: 1 }, "solo conserva la de destacado");
  assert.deepEqual(marcadas({ ...V1, version: "2" }, intento("A", 2, [0], "9")), [[], { 0: 0, 1: 0 }], "de una versión que no conoce, no se sabe");
  assert.deepEqual(marcadas(v("2", ["c01 c02 | c04", "c03"])), [["c01", "c02", "c03"], {}], "una de destacado no cambia lo logrado");
  // Lo que ya estaba flojo sigue flojo, aunque además se sume algo.
  assert.deepEqual(marcadas(v("2", ["c04 c01 c02", "c03"]), intento("A", 2, [0, 2])), [["c01", "c03"], {}]);
  // Una que era de destacado, o de otro criterio, ese día no se pedía ahí. Si igual la marcó, cuenta.
  assert.deepEqual(intentosDeHoy(regla([v("1", ["c01 | c02"]), v("2", ["c01 c02"])]), [intento("A", 2, [0])])[0].cambiados, { 0: 1 }, "de destacado a logrado");
  assert.equal(intentosDeHoy(regla([v("1", ["c01 | c02"]), v("2", ["c01 c02"])]), [intento("A", 2, [0, 1])])[0].cambiados, undefined, "y la tenía");
  assert.deepEqual(intentosDeHoy(regla([v("1", ["c01 c02", "c03 c04"]), v("2", ["c01", "c02 c03 c04"])]), [intento("A", 2, [0, 2, 3])])[0].cambiados, { 1: 1 }, "de un criterio a otro");
  // El intento guardado no se toca, y uno de la versión de hoy se lee tal cual.
  const r = regla([V1, v("2", ["c04 c01 c02", "c03"])]), nuevo = intento("A", 9, [0, 1, 2, 3], "2");
  assert.equal(intentosDeHoy(r, [nuevo])[0], nuevo);
  assert.equal(idConVersion("abc", r), "abc~v2");
  assert.equal(idConVersion("abc", reglaDeVersion(V1)), "abc", "sin versiones, el id de siempre");
  assert.deepEqual(intentosDeHoy(r, [intento("A", 9, [0, 1], "7")])[0].casillas, {}, "una versión que esta página no conoce no se adivina");
});

test("quien aprobó sigue aprobado, y quien no, no", () => {
  for (const v2 of [v("2", ["c04 c01 c02", "c03"]), v("2", ["c03", "c02 c01 c05"]), v("2", ["c04", "c05"])]) {
    const r = regla([V1, v2]);
    const si = aprobada(r, [], HECHO);
    assert.deepEqual(si.falta, []);
    assert.equal(si.marcas[0].fecha, DIA(3), "con la fecha de los intentos");
    assert.equal(marcasConVersiones(r, [], HECHO, si.marcas), null, "una sola vez");
    assert.deepEqual(aprobada(r, [], [HECHO[0], intento("A2", 3, [0, 1])]).falta, ["casos"]);
  }
});

test("combinar versiones no da un aprobado que ninguna daba", () => {
  // La 1 pide c01 y c02; la 2, c01 y c03. El caso cumple solo la 1 y su variante, solo la 2.
  const r = regla([v("1", ["c01 c02"]), v("2", ["c01 c03"])]);
  assert.deepEqual(aprobada(r, [], [intento("A", 2, [0, 1], "1"), intento("A2", 3, [0, 1], "2")]).falta, ["casos"]);
  assert.deepEqual(aprobada(r, [], [intento("A", 2, [0, 1], "1"), intento("A2", 3, [0, 1], "1")]).falta, []);
  assert.deepEqual(aprobada(r, [], [intento("A", 2, [0, 1], "2"), intento("A2", 3, [0, 1], "2")]).falta, []);
  // Con la prueba de hoy no se completa lo que pedía la de antes.
  const con = (total, aprueba) => ({ prueba: { total, aprueba, minimo_por_criterio: 1, criterios: ["vf-uno"], clases: [1] } });
  const s = regla([v("1", ["c01 c02"], con(4, 3)), v("2", ["c01 c03"], con(8, 6))]);
  const casos = [intento("A", 2, [0, 1], "1"), intento("A2", 3, [0, 1], "1")];
  assert.deepEqual(aprobada(s, [prueba(8, 6, { version: "2" })], casos).falta, ["casos"]);
  assert.deepEqual(aprobada(s, [prueba(4, 3)], casos).falta, []);
  // Un intento posterior no completa la regla vieja, aunque tenga sus casillas.
  const u = regla([v("1", ["c01"]), v("2", ["c01", "c02"])]);
  assert.deepEqual(aprobada(u, [], [intento("A", 2, [0], "1"), intento("A2", 3, [0], "2")]).falta, ["casos"]);
  assert.deepEqual(aprobada(u, [], [intento("A", 2, [0], "1"), intento("A2", 3, [0], "1")]).falta, []);
});

test("la aprobación de una versión queda aunque ya hubiera otra, que cubría menos", () => {
  // La 1 cubre dos clases; la 2, todo; la 3 suma una casilla. Aprobó la 1, y después la 2. Con la prueba de la 1 no alcanza.
  const vf = { prueba: { total: 4, aprueba: 3, minimo_por_criterio: 1, criterios: ["vf-uno"], clases: [1] } };
  const v1 = v("1", ["c01"], { clases: [1, 2], ...vf }), v2 = v("2", ["c01 c02"], vf), v3 = v("3", ["c01 c02 c03"], vf);
  const pruebas = [prueba(4, 3, { cubre: [1, 2] })], primeros = [intento("A", 2, [0], "1", { cubre: [1, 2] }), intento("A2", 3, [0], "1", { cubre: [1, 2] })];
  const uno = aprobada(regla([v1]), pruebas, primeros);
  assert.deepEqual([uno.falta, uno.marcas.map((m) => m.clases)], [[], [[1, 2]]]);
  const todos = [...primeros, intento("A", 5, [0, 1], "2", { cubre: "todo" }), intento("A2", 6, [0, 1], "2", { cubre: "todo" })];
  for (const r of [regla([v1, v2]), regla([v1, v2, v3])]) assert.deepEqual(aprobada(r, pruebas, todos, uno.marcas).marcas, uno.marcas, "la prueba de la 1 no vale por la de la 2");
  pruebas.push(prueba(4, 3, { cubre: "todo", version: "2" }));
  const tres = aprobada(regla([v1, v2, v3]), pruebas, todos, uno.marcas);
  assert.deepEqual([tres.falta, tres.marcas.map((m) => [m.clases, !!m.sinCubre]).sort()], [[], [[undefined, false], [[1, 2], false]].sort()]);
  assert.equal(marcasConVersiones(regla([v1, v2, v3]), pruebas, todos, tres.marcas), null, "una sola vez");
  assert.deepEqual(aprobada(regla([v1, v2, v3]), pruebas, primeros, uno.marcas).falta, ["casos"], "sin los casos de la 2, no");
});

test("una versión que nombraba todas las clases del plan cubría el tramo entero", () => {
  const vf = { prueba: { total: 4, aprueba: 3, minimo_por_criterio: 1, criterios: ["vf-uno"], clases: [1, 2] } };
  const versiones = [{ ...v("1", ["c01"], { clases: [1, 2], ...vf }), entero: true }, v("2", ["c01", "c02"], { prueba: { ...vf.prueba, total: 8, criterios: ["vf-uno", "vf-dos"] } })];
  const con = (exige) => { const p = posicionesPara({ sin_version: "1", versiones }, exige); return { ...reglaDeVersion(p.versiones.at(-1)), posiciones: p }; };
  const r = con(false), pruebas = [prueba(4, 3, { cubre: "todo" })], casos = [intento("A", 2, [0], undefined, { cubre: "todo" }), intento("A2", 3, [0], undefined, { cubre: "todo" })];
  const { falta, marcas } = aprobada(r, pruebas, casos);
  assert.deepEqual([falta, marcas.map((m) => [m.clases, m.sinCubre])], [[], [[undefined, undefined]]], "conserva el tramo entero");
  assert.deepEqual(avisoDePrueba(r, pruebas, []), { tipo: "anterior", clases: [1, 2] }, "se sabe con qué versión");
  assert.deepEqual(con(true).posiciones.versiones.map((x) => x.clases), [[1, 2], undefined], "un tramo que las dice siempre las conserva");
  assert.ok(con(false).posiciones.versiones.every((x) => !("entero" in x)));
});

test("con soloComprobadas no se guarda una aprobación que no se sabe qué cubría, ni de hoy ni de una versión anterior", () => {
  const casos = (version, mas) => [intento("A", 2, [0], version, mas), intento("A2", 3, [0], version, mas)];
  for (const r of [regla([V1, v("2", ["c01"])].slice(1), "2"), regla([v("1", ["c01"]), v("2", ["c01", "c02"])])]) {
    const suyos = casos(r.posiciones.versiones[0].version);
    assert.deepEqual(marcasConVersiones(r, [], suyos, []).map((m) => m.sinCubre), [true]);
    assert.equal(marcasConVersiones(r, [], suyos, [], [], true), null);
    assert.deepEqual(marcasConVersiones(r, [], suyos.map((i) => ({ ...i, cubre: "todo" })), [], [], true).map((m) => m.sinCubre), [undefined]);
  }
});

test("una prueba que sorteaba un criterio para profundizar se reconoce por cuántos sorteaba", () => {
  const r = regla([v("1", ["c01"], { prueba: { total: 28, aprueba: 23, minimo_por_criterio: 2, criterios: criteriosVf(6), sorteados: 7, clases: clases(6) } }), INTRO.posiciones.versiones[1]], "2");
  assert.deepEqual(avisoDePrueba(r, [prueba(28, 23, { criterios: 7 })], []), { tipo: "anterior", clases: clases(6) });
  assert.deepEqual(avisoDePrueba(r, [prueba(28, 23, { criterios: 6 })], []), { tipo: "desconocida" });
});

test("el primer borrador de una versión sale del último guardado, y uno vacío también vale", () => {
  const p = { sin_version: "1", versiones: ["1", "2", "3"].map((x) => v(x, ["c01"])) }, de = (...hay) => versionDelBorrador(p, (x) => hay.includes(x.version))?.version;
  assert.deepEqual([de(), de("1"), de("1", "2"), de("2"), de("3")], [undefined, "1", "2", "2", undefined]);
});

test("lo que se sumó después no queda flojo ni logrado en el repaso", () => {
  const r = regla([V1, v("2", ["c04 c01 c02", "c03", "c05"])]), vistos = intentosDeHoy(r, [HECHO[0]]);
  assert.deepEqual(resultadosCasos(r, vistos).map((x) => [x.criterio, x.fallados]), [["1", []]]);
  assert.deepEqual(evidenciaCasos(r, vistos).map((x) => x.ultimo?.nivel ?? null), [null, "logrado", null]);
});

// Introducción a la seguridad: 23 de 28 y las clases 1 a 7 antes; 49 de 60 y todo hoy. Los intentos sin versión se leen con la 2.
const criteriosVf = (n) => Array.from({ length: n }, (_, i) => `vf-${i + 1}`);
const clases = (n) => Array.from({ length: n }, (_, i) => i + 1);
const INTRO = regla([
  v("1", ["c01 c02", "c03"], { clases: clases(7), prueba: { total: 28, aprueba: 23, minimo_por_criterio: 2, criterios: criteriosVf(7), clases: clases(7) } }),
  v("2", ["c01 c02", "c03", "c04"], { prueba: { total: 60, aprueba: 49, minimo_por_criterio: 2, criterios: criteriosVf(15), clases: clases(16) } }),
], "2");
const t = Object.assign((clave, vars) => `${clave}${vars?.clases ? ` ${vars.clases}` : ""}`, { idioma: "es" });

test("la prueba de antes: qué cubría, y qué lo actualiza", () => {
  const vieja = prueba(28, 23), hoy = prueba(60, 49, { version: "2" });
  assert.deepEqual(avisoDePrueba(INTRO, [vieja], []), { tipo: "anterior", clases: clases(7) });
  assert.deepEqual(avisoDePrueba(INTRO, [vieja, { ...hoy, puntaje: 10, aprobado: false }], []), { tipo: "anterior", clases: clases(7) }, "desaprobar la de hoy no cambia nada");
  assert.equal(avisoDePrueba(INTRO, [vieja, hoy], []), undefined, "aprobar la de hoy saca el aviso");
  assert.equal(avisoDePrueba(INTRO, [vieja, prueba(60, 49)], []), undefined, "también si no dice su versión");
  assert.equal(avisoDePrueba(INTRO, [], []), undefined, "sin aprobarla no hay aviso");
  assert.deepEqual(avisoDePrueba(INTRO, [prueba(20, 16)], []), { tipo: "desconocida" });
  assert.deepEqual(avisoDePrueba(INTRO, [prueba(60, 49, { version: "9" })], []), { tipo: "desconocida" });
  // Si el intento dice algo que esa versión no tenía, no se afirma qué cubría.
  assert.deepEqual(avisoDePrueba(INTRO, [prueba(28, 23, { criterios: 7, cubre: clases(7) })], []), { tipo: "anterior", clases: clases(7) });
  for (const mas of [{ criterios: 4 }, { cubre: "todo" }, { cubre: clases(3) }]) assert.deepEqual(avisoDePrueba(INTRO, [prueba(28, 23, mas)], []), { tipo: "desconocida" });
  assert.deepEqual(avisoDePrueba(INTRO, [vieja, prueba(20, 16)], []), { tipo: "desconocida" }, "la duda va antes que una anterior");
  // La cobertura son los criterios y las clases: con uno solo no alcanza.
  for (const mas of [{ criterios: criteriosVf(2), clases: clases(1) }, { criterios: criteriosVf(1), clases: clases(2) }]) {
    const pide = (x) => ({ prueba: { total: 4, aprueba: 3, minimo_por_criterio: 1, ...x } });
    const r = regla([v("1", ["c01"], pide({ criterios: criteriosVf(1), clases: clases(1) })), v("2", ["c01"], pide({ ...mas, total: 8 }))]);
    assert.deepEqual(avisoDePrueba(r, [prueba(4, 3)], []), { tipo: "anterior", clases: [1] });
  }
  // Si el intento ya no está, queda en la aprobación guardada.
  assert.deepEqual(avisoDePrueba(INTRO, [], [{ fecha: DIA(1), prueba: vieja }]), { tipo: "anterior", clases: clases(7) });
  assert.equal(textoAvisoPrueba(t, { tipo: "anterior", clases: clases(7) }), "evaluarte.vf.version.anterior evaluarte.tramo.rango");
  assert.equal(textoAvisoPrueba(t, { tipo: "anterior", clases: [] }), "evaluarte.vf.version.sinClases");
  assert.equal(textoAvisoPrueba(t, { tipo: "desconocida" }), "evaluarte.vf.version.desconocida");
  // La prueba vieja sigue valiendo: con los casos de hoy, aprueba; sin ellos, faltan los casos.
  const casos = [intento("A", 2, [0, 1, 2, 3]), intento("A2", 3, [0, 1, 2, 3])];
  assert.deepEqual(aprobada(INTRO, [vieja], casos).falta, []);
  assert.deepEqual(aprobada(INTRO, [vieja], []).falta, ["casos"]);
});

test("una versión que medía todo lo de hoy y algo más: lo dice sin hablar de lo que se sumó", () => {
  const pide = (criterios, n, mas = {}) => ({ prueba: { total: n, aprueba: n - 1, minimo_por_criterio: 1, criterios: criteriosVf(criterios), clases: clases(criterios), ...mas } });
  const r = regla([v("1", ["c01"], pide(3, 6)), v("2", ["c01"], pide(1, 2)), v("3", ["c01"], pide(2, 4)), v("4", ["c01"], pide(2, 4, { minimo_por_criterio: 2 }))]);
  assert.deepEqual(avisoDePrueba(r, [prueba(6, 5)], []), { tipo: "mas" }, "solo se sacó");
  assert.deepEqual(avisoDePrueba(r, [prueba(2, 1)], []), { tipo: "anterior", clases: [1] }, "se sumó");
  assert.deepEqual(avisoDePrueba(r, [prueba(2, 1), prueba(6, 5), prueba(20, 16)], []), { tipo: "mas" }, "vale la que más medía");
  assert.equal(avisoDePrueba(r, [prueba(6, 5), prueba(4, 3, { version: "3" })], []), undefined, "si solo cambió el mínimo, no hay aviso");
});

test("si la versión actual solo sacó cosas, no se dice que se sumó algo, tampoco cuando no se sabe qué clases medía", () => {
  const con = (criterios, suyas, mas = {}) => ({ ...mas, prueba: { total: criterios * 2, aprueba: criterios, minimo_por_criterio: 1, criterios: criteriosVf(criterios), ...(suyas ? { clases: suyas } : {}) } });
  const aviso = (antes, hoy, otras = []) => avisoDePrueba(regla([v("1", ["c01"], antes), v("2", ["c01"], hoy)]), [prueba(antes.prueba.total, antes.prueba.aprueba, { version: "1" }), ...otras], []);
  assert.deepEqual(aviso(con(2, [1, 2]), con(1, [1])), { tipo: "mas" }, "se sabe qué clases medían las dos");
  const SIN = { tipo: "sinRegistro" };
  for (const [que, antes, hoy, dice] of [
    ["no lo dice ninguna", con(2), con(1), SIN], ["lo dice solo la de antes", con(2, [1, 2]), con(1)], ["lo dice solo la de hoy", con(2), con(1, [1]), SIN],
    ["los mismos criterios, y lo dice solo la de antes", con(1, [1]), con(1)], ["los mismos criterios, y lo dice solo la de hoy", con(1), con(1, [1]), SIN],
    ["no lo dice la prueba, y sí la evaluación de entonces", con(2, undefined, { clases: [1, 2] }), con(1)],
  ]) {
    assert.deepEqual(aviso(antes, hoy), dice, que);
    assert.deepEqual(aviso(antes, hoy, [prueba(20, 16)]), { tipo: "desconocida" }, `${que}, y otra que no se sabe cuál era`);
  }
  // Si la prueba misma nombra sus clases, quedó registrado.
  assert.equal(avisoDePrueba(regla([v("1", ["c01"], con(2)), v("2", ["c01"], con(1))]), [prueba(4, 2, { version: "1", cubre: [1, 2] })], []), undefined);
  // También si las nombra su aprobación guardada.
  const guardada = (mas) => { const p = prueba(4, 2, { version: "1" }); return avisoDePrueba(regla([v("1", ["c01"], con(2)), v("2", ["c01"], con(1))]), [p], [{ fecha: p.fecha, prueba: p, ...mas }]); };
  assert.deepEqual([guardada({ clases: [1, 2] }), guardada({ sinCubre: true }), guardada({ clases: [1, 2], sinCubre: true }), guardada({})], [undefined, SIN, SIN, SIN]);
  // Con dos aprobadas, si de una sí quedó registrado, no se dice.
  const mezcla = regla([v("1", ["c01"], con(3)), v("2", ["c01"], con(2, [1, 2, 3])), v("3", ["c01"], con(1))]), suyas = (xs) => avisoDePrueba(mezcla, xs.map((n) => prueba([6, 4][n - 1], [3, 2][n - 1], { version: String(n) })), []);
  assert.deepEqual([[1], [2], [1, 2], [2, 1]].map(suyas), [SIN, undefined, undefined, undefined]);
  // Tampoco si a esa la de hoy le sumó algo.
  const sumada = regla([v("1", ["c01"], con(1, [1])), v("2", ["c01"], con(3)), v("3", ["c01"], con(2))]);
  assert.deepEqual([[prueba(6, 3, { version: "2" })], [prueba(6, 3, { version: "2" }), prueba(2, 1, { version: "1" })]].map((xs) => avisoDePrueba(sumada, xs, [])), [SIN, undefined]);
  // Ni con otra más nueva, sin registro, que también sumó.
  const suya = (version, n, criterios, clases) => { const x = con(n, clases); x.prueba.criterios = criterios; return v(version, ["c01"], x); }, tres = regla([suya("1", 1, ["a"], [1]), suya("2", 1, ["b"]), suya("3", 3, ["a", "b", "c"]), suya("4", 2, ["a", "b"])]);
  const rendida = (n) => prueba([2, 2, 6][n - 1], [1, 1, 3][n - 1], { version: String(n) });
  assert.deepEqual([[2, 3], [1, 2, 3]].map((ns) => avisoDePrueba(tres, ns.map(rendida), [])), [SIN, undefined]);
  // Si sumó algo, sí: un criterio, aunque además haya sacado otro; una clase; o de algunas clases al tramo entero.
  const otro = con(2); otro.prueba.criterios = ["vf-1", "vf-9"];
  for (const [antes, hoy, suyas] of [[con(1), con(2), []], [con(2), otro, []], [con(1, [1]), con(1, [1, 2]), [1]]]) assert.deepEqual(aviso(antes, hoy), { tipo: "anterior", clases: suyas });
  const entera = (todas, versiones, pruebas) => avisoDePrueba({ ...regla(versiones, "2"), todas }, pruebas, []), parcial = v("1", ["c01"], con(1, undefined, { clases: [1, 2] })), hoy = v("3", ["c01"], con(1));
  assert.deepEqual(entera([1, 2, 3], [parcial, hoy], [prueba(2, 1, { version: "1" })]), { tipo: "anterior", clases: [] }, "pasó a cubrir una clase más");
  for (const todas of [[1, 2], undefined]) assert.equal(entera(todas, [parcial, hoy], [prueba(2, 1, { version: "1" })]), undefined, "el tramo entero son esas clases, o no se sabe cuáles son");
  // No dice su versión y pudo ser una de la que no se sabe que hoy sume algo.
  assert.equal(entera([1, 2, 3], [parcial, v("2", ["c01"], con(1, [1, 2])), hoy], [prueba(2, 1)]), undefined, "tiene que haber sumado con todas las que pudo ser");
  // Con dos pruebas, si a una hoy no le suma nada, tampoco se dice.
  const dos = [v("1", ["c01"], con(1)), v("2", ["c01"], con(3)), v("3", ["c01"], con(2))];
  assert.deepEqual([[1], [1, 2]].map((xs) => avisoDePrueba(regla(dos), xs.map((n) => prueba([2, 6][n - 1], [1, 3][n - 1], { version: String(n) })), [])), [{ tipo: "anterior", clases: [] }, SIN]);
});

// Los textos que ve quien aprobó la prueba de antes. aprobado: el tramo. falta: lo que le falta de ella.
const traduce = (i) => crearTraductor(i, JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")));
const CONOCIDA = { tipo: "anterior", clases: clases(7) }, OPCIONAL = { es: "Si querés, podés hacer la prueba actual. Si no la aprobás, no perdés lo que ya tenés.", en: "You can take the current test if you like. If you don’t pass, you keep what you already have." };
const VF = "verdadero-falso";

test("se sabe qué clases cubría la prueba y el tramo no está aprobado: se conserva, y dice que también hay que aprobar la actual", () => {
  for (const falta of [[VF], [VF, "casos"]]) {
    assert.equal(avisoDeHoy(traduce("es"), CONOCIDA, false, falta), "Prueba aprobada\u00a0· clases 1 a 7. Se conserva, pero lo que se sumó después no está evaluado: para aprobar el tramo, también tenés que aprobar la prueba actual.");
    assert.equal(avisoDeHoy(traduce("en"), CONOCIDA, false, falta), "Test passed\u00a0· classes 1 to 7. It’s kept, but what was added later hasn’t been assessed: to pass the stage, you also need to pass the current test.");
  }
  // Una sola clase, y una versión anterior de la que no se sabe qué clases cubría.
  assert.match(avisoDeHoy(traduce("es"), { tipo: "anterior", clases: [3] }, false, [VF]), /^Prueba aprobada\u00a0· clase 3\. Se conserva, /);
  assert.match(avisoDeHoy(traduce("en"), { tipo: "anterior", clases: [3] }, false, [VF]), /^Test passed\u00a0· class 3\. It’s kept, /);
  assert.equal(avisoDeHoy(traduce("es"), { tipo: "anterior", clases: [] }, false, [VF]), "Prueba aprobada con una versión anterior. Se conserva, pero lo que se sumó después no está evaluado: para aprobar el tramo, también tenés que aprobar la prueba actual.");
  assert.equal(avisoDeHoy(traduce("en"), { tipo: "anterior", clases: [] }, false, [VF]), "Test passed with an earlier version. It’s kept, but what was added later hasn’t been assessed: to pass the stage, you also need to pass the current test.");
});

test("no quedó registrada la versión de la prueba y el tramo no está aprobado: lo dice, y que también hay que aprobar la actual", () => {
  for (const falta of [[VF], [VF, "casos"]]) {
    assert.equal(avisoDeHoy(traduce("es"), { tipo: "desconocida" }, false, falta), "Prueba aprobada. No quedó registrado con qué versión, así que lo de hoy puede no estar evaluado. Se conserva, pero para aprobar el tramo también tenés que aprobar la prueba actual.");
    assert.equal(avisoDeHoy(traduce("en"), { tipo: "desconocida" }, false, falta), "Test passed. There’s no record of which version you took, so what’s in it today may not have been assessed. It’s kept, but to pass the stage you also need to pass the current test.");
  }
});

test("se sabe la versión pero no qué clases cubría: dice que no quedó registrado, solo si falta aprobar la actual", () => {
  const dice = (i, aprobado, falta) => avisoDeHoy(traduce(i), { tipo: "sinRegistro" }, aprobado, falta);
  for (const falta of [[VF], [VF, "casos"]]) {
    assert.equal(dice("es", false, falta), "Prueba aprobada con una versión anterior. Se conserva, pero no quedó registrado qué clases cubría: para aprobar el tramo, también tenés que aprobar la prueba actual.");
    assert.equal(dice("en", false, falta), "Test passed with an earlier version. It’s kept, but there’s no record of which classes it covered: to pass the stage, you also need to pass the current test.");
  }
  // Con el tramo aprobado, o si lo que falta es otra cosa, no se pide.
  for (const [aprobado, falta] of [[true, [VF]], [true, []], [false, ["casos"]], [false, []]]) assert.equal(dice("es", aprobado, falta), "");
});

test("la prueba actual es opcional solo con el tramo aprobado, y si la de antes alcanza no se pide otra", () => {
  for (const i of ["es", "en"]) for (const a of [CONOCIDA, { tipo: "desconocida" }, { tipo: "anterior", clases: [] }]) {
    const t = traduce(i), solo = textoAvisoPrueba(t, a);
    // Aprobado, también por terminar las clases antes de que hubiera evaluación.
    for (const falta of [[], [VF], [VF, "casos"]]) assert.equal(avisoDeHoy(t, a, true, falta), `${solo} ${OPCIONAL[i]}`);
    // Faltan los casos, o clases que la evaluación no cubre.
    for (const falta of [["casos"], []]) assert.equal(avisoDeHoy(t, a, false, falta), solo);
  }
  for (const [aprobado, falta] of [[true, []], [false, ["casos"]]]) assert.equal(avisoDeHoy(traduce("es"), { tipo: "mas" }, aprobado, falta), "Prueba aprobada con una versión anterior. La actual no suma nada nuevo, así que no hace falta que la hagas.");
});

test("los textos de lo que cambió, en los dos idiomas", () => {
  const de = (i) => crearTraductor(i, JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")));
  const dice = (i) => [...[1, 2].map((n) => de(i)("evaluarte.lista.cambio", { n })), de(i)("evaluarte.lista.criterioNuevo"), de(i)("evaluarte.lista.cambioAprobado"), ...[1, 2].flatMap((n) => [de(i)("evaluarte.lista.sueltas", { n }), de(i)("evaluarte.lista.sueltasNota", { n })]), ...[{ tipo: "anterior", clases: [] }, { tipo: "mas" }].map((a) => avisoDeHoy(de(i), a, true, [])), de(i)("evaluarte.vf.repasar")];
  assert.deepEqual(dice("es"), [
    "Se sumó una casilla después de que hiciste este criterio.", "Se sumaron 2 casillas después de que hiciste este criterio.", "Este criterio se sumó después de que hiciste la evaluación.", "Tu aprobado no cambia.",
    "Esta frase es de una casilla o de un caso que ya no está:", "Queda guardada para que la consultes, hasta que uses «Vaciar la lista», que también la borra. Si hacés un caso nuevo, escribí otra con los datos de ese caso.",
    "Estas frases son de casillas o de casos que ya no están:", "Quedan guardadas para que las consultes, hasta que uses «Vaciar la lista», que también las borra. Si hacés un caso nuevo, escribí otras con los datos de ese caso.",
    "Prueba aprobada con una versión anterior. Lo que se sumó después no está evaluado. Si querés, podés hacer la prueba actual. Si no la aprobás, no perdés lo que ya tenés.",
    "Prueba aprobada con una versión anterior. La actual no suma nada nuevo, así que no hace falta que la hagas.", "Volver a hacerla para repasar",
  ]);
  assert.deepEqual(dice("en"), [
    "A box was added after you did this criterion.", "2 boxes were added after you did this criterion.", "This criterion was added after you did the assessment.", "Your pass doesn’t change.",
    "This sentence is for a box or a case that is no longer here:", "It stays saved so you can look back at it, until you use “Clear the checklist”, which deletes it too. If you do a new case, write another one using that case’s facts.",
    "These sentences are for boxes or cases that are no longer here:", "They stay saved so you can look back at them, until you use “Clear the checklist”, which deletes them too. If you do a new case, write new ones using that case’s facts.",
    "Test passed with an earlier version. What was added later hasn’t been assessed. You can take the current test if you like. If you don’t pass, you keep what you already have.",
    "Test passed with an earlier version. The current one adds nothing new, so you don’t need to take it.", "Take it again to review",
  ]);
});

test("la versión de la prueba queda en la aprobación, y al recortar no se pierde la de ninguna", () => {
  const p = (version) => prueba(4, 3, { version, cubre: "todo" });
  const r = regla([v("1", ["c01"], { prueba: { total: 4, aprueba: 3, minimo_por_criterio: 1, criterios: ["vf-uno"] } })]);
  assert.equal(aprobada(r, [p("1")], [intento("A", 2, [0], "1", { cubre: "todo" }), intento("A2", 3, [0], "1", { cubre: "todo" })]).marcas[0].prueba.version, "1");
  const muchos = [p("1"), p("2"), ...Array.from({ length: 25 }, () => ({ ...p("2"), aprobado: false }))];
  assert.deepEqual(recortarIntentos(muchos).filter((i) => i.aprobado).map((i) => i.version), ["1", "2"]);
});

test("si las versiones posibles miden lo mismo y solo cambia el mínimo, no hay duda", () => {
  const p = (minimo_por_criterio, mas = {}) => ({ prueba: { total: 20, aprueba: 16, minimo_por_criterio, criterios: criteriosVf(5), clases: clases(15), ...mas } });
  const r = regla([v("1", ["c01"], p(1)), v("2", ["c01"], p(2))], "2");
  assert.equal(versionesDePrueba(r.posiciones, prueba(20, 16)).length, 2);
  for (const minimo of [undefined, 1, 2, 3]) assert.equal(avisoDePrueba(r, [prueba(20, 16, { minimo })], []), undefined);
  // Si además miden cosas distintas, sí la hay, salvo que el mínimo diga cuál era.
  const s = regla([v("1", ["c01"], p(1, { criterios: criteriosVf(3), clases: clases(9) })), v("2", ["c01"], p(2))], "2");
  assert.deepEqual(avisoDePrueba(s, [prueba(20, 16)], []), { tipo: "desconocida" });
  assert.deepEqual(avisoDePrueba(s, [prueba(20, 16, { minimo: 1 })], []), { tipo: "anterior", clases: clases(9) });
  assert.equal(avisoDePrueba(s, [prueba(20, 16, { minimo: 2 })], []), undefined);
  assert.deepEqual(avisoDePrueba(s, [prueba(20, 16, { minimo: 3 })], []), { tipo: "desconocida" });
});

test("al azar: con la misma lista, nadie pierde ni gana un aprobado, y con otra nadie pierde el suyo", () => {
  let semilla = 7;
  const azar = (n) => (semilla = (semilla * 48271) % 2147483647) % n;
  const ids = ["c01", "c02", "c03", "c04", "c05"];
  let aprobados = 0;
  for (let k = 0; k < 3000; k++) {
    const partir = (xs) => { const n = 1 + azar(xs.length - 1); return [xs.slice(0, n).join(" "), xs.slice(n).join(" ")]; };
    const mezcla = () => [...ids].sort(() => azar(3) - 1);
    const prueba1 = azar(2) ? { prueba: { total: 4, aprueba: 3, minimo_por_criterio: 1, criterios: ["vf-uno"], clases: [1] } } : {};
    const uno = v("1", partir(mezcla().slice(0, 2 + azar(3))), prueba1), dos = v("2", partir(mezcla().slice(0, 2 + azar(3))), prueba1);
    const intentos = Array.from({ length: 1 + azar(4) }, (_, i) => intento(azar(2) ? "A" : "A2", 1 + i + azar(2), uno.ids.map((_, n) => n).filter(() => azar(8)), undefined, azar(2) ? { cubre: "todo" } : {}));
    const vf = azar(3) ? [prueba(4, 3, azar(2) ? { cubre: "todo" } : {})] : [];
    const main = reglaDeVersion(uno), falta = (r, marcas) => faltaParaAprobar(r, datosDe(vf, intentosDeHoy(r, intentos), marcas ?? []));
    const antes = falta(main, marcasNuevas(main, vf, intentos, []));
    assert.deepEqual(falta(regla([uno]), marcasConVersiones(regla([uno]), vf, intentos, [])), antes, "la misma lista");
    // Con una aprobación guardada de antes, que quizá no alcanza.
    const previa = [{ fecha: DIA(1), clases: azar(2) ? [1] : undefined, ...(azar(2) ? { sinCubre: true } : {}) }].map((m) => JSON.parse(JSON.stringify(m)));
    const conPrevia = falta(main, marcasNuevas(main, vf, intentos, previa) ?? previa), dosV = regla([uno, dos]);
    if (!conPrevia.length) assert.deepEqual(falta(dosV, marcasConVersiones(dosV, vf, intentos, previa) ?? previa), [], "otra lista, con una aprobación de antes");
    if (!antes.length) {
      aprobados++;
      const r = regla([uno, dos]);
      assert.deepEqual(falta(r, marcasConVersiones(r, vf, intentos, [])), [], "otra lista, sin haber entrado antes");
    }
  }
  assert.ok(aprobados > 300, String(aprobados));
});

test("recortar los intentos de la lista no borra los que prueban un aprobado, ni cambia cuándo se cumplió", () => {
  const r = regla([V1]), flojo = (caso, dia, n) => ({ ...intento(caso, dia, [0]), id: `f${n}` });
  const flojos = (k) => Array.from({ length: k }, (_, n) => flojo("A", 20, n)), ids = (xs) => xs.map((i) => i.id);
  assert.deepEqual(recortarLista(r, [...HECHO, ...flojos(3)], 5), [...HECHO, ...flojos(3)], "si entran todos, quedan todos");
  assert.deepEqual(recortarLista(r, [...HECHO, ...flojos(9)], 5), [...HECHO, ...flojos(9).slice(-5)]);
  assert.deepEqual(recortarLista(r, flojos(9), 5), flojos(9).slice(-5), "uno que no alcanza no se guarda de más");
  assert.deepEqual(recortarLista(undefined, [...HECHO, ...flojos(9)], 5), flojos(9).slice(-5), "sin regla, los últimos");
  // Solo la mitad: la otra está en otro dispositivo.
  assert.deepEqual(ids(recortarLista(r, [HECHO[1], ...flojos(9)], 5))[0], HECHO[1].id);
  // Con otra medida, otra consigna, otra versión u otra cobertura es otra prueba, y también queda. Repetido, no.
  const otras = ["", "~ms1-2r1.1", "~mn1-2r1.1", "~cabcdef01"].map((x, n) => ({ ...intento("A", 2, [0, 1, 2]), id: `x${n}${x}` })), otra = { ...otras[0], id: "x9", cubre: [1, 2] };
  assert.deepEqual(ids(recortarLista(r, [...otras, otra, { ...otras[1], id: "z~ms1-2r1.1" }, ...flojos(9)], 5)).slice(0, -5), [...ids(otras), "x9"]);
  // Uno bueno para la versión en que se hizo queda, aunque la de hoy pida más.
  assert.deepEqual(ids(recortarLista(regla([V1, v("2", ["c04 c01 c02", "c03"])]), [...HECHO, ...flojos(9)], 5)).slice(0, 2), ids(HECHO));
  // De cada prueba quedan a lo sumo dos: el primero y el primero de otro día. Uno solo no alcanza si la variante es del mismo día.
  const seguidos = Array.from({ length: 9 }, (_, n) => ({ ...intento("A", 2 + Math.floor(n / 2), [0, 1, 2]), id: `s${n}` }));
  assert.deepEqual(ids(recortarLista(r, [...seguidos, ...flojos(9)], 5)).slice(0, -5), ["s0", "s2"]);
  // Con cualquier corte: si antes había un caso y su variante, bien y en días distintos, lo que queda también lo dice.
  // Con los bits altos: los bajos se alternan, y casi nunca tocarían dos casos el mismo día.
  let azar = 7, juntos = 0;
  const al = (n) => Math.floor(((azar = (azar * 48271) % 2147483647) / 2147483647) * n);
  for (let vez = 0; vez < 200; vez++) {
    const todos = Array.from({ length: 14 }, (_, n) => ({ ...intento(al(2) ? "A" : "A2", 1 + al(6), al(3) ? [0, 1, 2] : [0]), id: `r${n}`, fecha: `2026-12-0${1 + al(6)}T1${al(10)}:00:00.000Z` })).sort((a, b) => a.fecha.localeCompare(b.fecha));
    if (todos.some((a) => a.caso === "A" && intentoSuficiente(r, a) && todos.some((b) => b.caso === "A2" && intentoSuficiente(r, b) && diaLocal(a.fecha) === diaLocal(b.fecha)))) juntos++;
    let guardados = [];
    for (const i of todos) guardados = recortarLista(r, [...guardados, i], 2);
    for (const { fecha } of todos) { const hasta = (xs) => !!parLogrado(r, xs.filter((i) => i.fecha < fecha)); assert.equal(hasta(guardados), hasta(todos), `${vez} ${fecha}`); }
  }
  assert.ok(juntos > 100, `con los dos casos el mismo día: ${juntos}`);
});
