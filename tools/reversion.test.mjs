// Quien cumplió con los niveles prendidos y juntó sus dispositivos después de que se apagaron (reversiones.json; site/src/lib/reversiones.ts y
// tools/reversion.mjs; docs/formato.md, «Apagar los niveles de un camino»). Son datos inventados.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { marcasNuevas } from "../site/src/lib/aprobacion.ts";
import { avanceDeCarrera } from "../site/src/lib/avance.ts";
import { claveEsencial, combinadaLocal, guardarCombinada, guardarEsenciales } from "../site/src/lib/combinada.ts";
import { juntar } from "../site/src/lib/llevar.ts";
import { conSusAprobaciones, marcasDeReversiones } from "../site/src/lib/reversiones.ts";
import { guardarRecuperado, guardarTerminado, terminadoQueVale } from "../site/src/lib/terminado.ts";
import { datosDeHoy, marcasConVersiones } from "../site/src/lib/versiones.ts";
import { avisosDeCiclo, avisosDeNombres, conReversion, erroresDePruebas, erroresDeReversiones, huellaDe, loRevertido, publicadasQueFaltan, reversionesDe, revisarReversiones, tramoRevertido } from "./reversion.mjs";

const guardado = new Map();
beforeEach(() => {
  guardado.clear();
  globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => void guardado.set(k, v) };
});
afterEach(() => { delete globalThis.localStorage; });

const D = (n, hora = 12) => `2026-12-${String(n).padStart(2, "0")}T${String(hora).padStart(2, "0")}:00:00.000Z`, hasta = (b, a = 1) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const CORTE = D(20), JUSTO_ANTES = "2026-12-20T11:59:59.999Z", PASOS = ["leer", "hacer"], numero = (n) => String(n).padStart(2, "0");
const conPasos = (ns) => Object.fromEntries(ns.map((n) => [n, PASOS]));

// Un tramo con una evaluación de la 1 a la 4 que pide además la 5; la 6 y la 7 son para profundizar, y la 7 no está publicada. Otro lo pide.
const CUBRE = hasta(4), LISTA = { ids: ["c01", "c02"], criterios: [{ logrado: ["c01"], destacado: ["c02"] }], esenciales: [1], pares: [{ caso: "A", variante: "A2" }] };
const version = (v, clases = CUBRE, mas = {}) => ({ version: v, ...LISTA, clases, prueba: { total: 4, aprueba: 3, minimo_por_criterio: 1, criterios: ["vf-a"], clases }, ...mas });
const regla = (versiones = [version("1")]) => ({ verdaderoFalso: true, pares: LISTA.pares, criterios: [{ logrado: [0], destacado: [1] }], esenciales: [0], clases: versiones.at(-1).clases, posiciones: { sin_version: "1", versiones } });
const REVERSION = { armado: CORTE, clases: conPasos([5]), optativas: [6, 7], evaluacion: { clases: CUBRE, version: "1" } };
const tramo = (mas = {}) => ({ id: "parte", titulo: "", paso: 1, requiere: [], href: "", ambito: "base", clasesEnPrograma: 7, clases: hasta(6).map((n) => ({ id: `parte/${numero(n)}`, numero: n, pasos: 2 })), evaluacion: regla(), revertidas: [REVERSION], ...mas });
const PRENDIDO = { profundizar: [6, 7], conNiveles: true, revertidas: undefined };

// Lo que guarda cada dispositivo, con las claves del sitio.
const EV = "gufa:base:parte/evaluacion", MIDIO = { niveles: true, clases: CUBRE, criterios: { "vf-a": 1 } };
const prueba = (fecha, { marca = true, ...mas } = {}) => ({ fecha, puntaje: 4, total: 4, aprueba: 3, aprobado: true, criterios: 1, minimo: 1, cubre: CUBRE, version: "1", ...(marca ? { midio: MIDIO } : {}), ...mas });
const caso = (cual, fecha, { marca = true, ...mas } = {}) => ({ id: `${cual}${fecha}${marca ? "~ms1-4r1" : ""}~v1`, caso: cual, fecha, casillas: { 0: "una frase" }, confianza: [], cubre: CUBRE, ...mas });
const conPruebas = (...xs) => ({ [EV]: JSON.stringify({ intentos: xs }) }), conCasos = (...xs) => ({ [`${EV}:intentos`]: JSON.stringify({ intentos: xs }) });
const clase = (n, fecha, tramo = "parte") => ({ [`gufa:base:${tramo}/${numero(n)}`]: JSON.stringify({ completos: PASOS, fechas: fecha ? Object.fromEntries(PASOS.map((p) => [p, fecha])) : {}, entregas: {}, autoev: {} }) });
const leer = (ambito, c) => JSON.parse(guardado.get(`gufa:${ambito}:${c}`) ?? "null");
const lista = (k, campo) => JSON.parse(guardado.get(k) ?? "null")?.[campo] ?? [];

/** Abrir una página, como Mi avance: guarda lo que corresponda y dice cómo quedan el tramo y el que lo pide. */
function entrar(m, camino = "a") {
  const vf = lista(EV, "intentos"), casos = lista(`${EV}:intentos`, "intentos");
  let aprobadas = lista(`${EV}:aprobada`, "marcas"), datos;
  if (m.evaluacion) {
    const nuevas = marcasConVersiones(m.evaluacion, vf, casos, aprobadas);
    if (nuevas) guardado.set(`${EV}:aprobada`, JSON.stringify({ marcas: (aprobadas = nuevas) }));
    datos = { ...datosDeHoy(m.evaluacion, vf, casos, aprobadas), desafios: [] };
    guardarCombinada(camino, m, leer, datos);
    guardarEsenciales(camino, m.id, marcasDeReversiones(m, leer, { vf, intentos: casos, aprobadas }));
  }
  guardarTerminado(camino, m, (a, c) => { const e = leer(a, c); return e ? { pasos: e.completos.length, fecha: Object.values(e.fechas).sort().at(-1) } : undefined; });
  guardarRecuperado(camino, m, leer);
  const sigue = { id: "sigue", titulo: "", paso: 2, requiere: [m.id], href: "", ambito: "base", clasesEnPrograma: 1, clases: [{ id: "sigue/01", numero: 1, pasos: 1 }] };
  const a = avanceDeCarrera([m, sigue], (x, c) => leer(x, c)?.completos.length ?? 0, (_, id) => (id === m.id ? datos : undefined), false, (id) => (id === m.id ? terminadoQueVale(camino, m, leer) : []), (id) => combinadaLocal(camino, id));
  return [a.get(m.id).estado, a.get("sigue").estado, a.get(m.id)];
}
const poner = (x) => { guardado.clear(); for (const [k, v] of Object.entries(x)) guardado.set(k, v); };
/** Junta lo de dos dispositivos, en los dos órdenes, y abre la página. */
const juntos = (m, a, b, espera, que) => { for (const [x, y] of [[a, b], [b, a]]) { poner(juntar(x, y).avance); const [suyo, sigue] = entrar(m); assert.deepEqual([suyo, sigue], espera ? ["aprobada", "disponible"] : ["en-curso", "bloqueada"], que); } };
const marca = () => lista(claveEsencial("a", "parte"), "marcas");

test("con una evaluación parcial: lo que hicieron dos dispositivos antes del corte se recupera al juntarlos después, con marca o sin ella", () => {
  for (const conMarca of [{}, { marca: false }]) {
    const A = conPruebas(prueba(D(10), conMarca)), B = { ...conCasos(caso("A", D(11), conMarca), caso("A2", D(13), conMarca)), ...clase(5, D(12)) };
    juntos(tramo({ revertidas: undefined }), A, B, false, "sin el registro queda en curso");
    juntos(tramo(), A, B, true, "con el registro");
    assert.deepEqual(marca(), [{ fecha: D(13), evaluadas: CUBRE, terminadas: [5], optativas: [6, 7] }], "la fecha de lo último, y sin dar por hecho lo que era para profundizar");
    const [, , a] = entrar(tramo());
    assert.deepEqual([a.clasesHechas, a.evaluadas?.clases, a.combinada], [1, CUBRE, undefined]);
    // Es la misma marca que escribe la página con los niveles prendidos.
    poner(juntar(A, B).avance);
    entrar(tramo(PRENDIDO));
    assert.deepEqual(marca(), [{ fecha: D(13), evaluadas: CUBRE, terminadas: [5], optativas: [6, 7] }]);
    // Una vez guardada, no se vuelve a escribir. Y el otro camino no gana nada.
    const antes = [...guardado];
    entrar(tramo());
    assert.deepEqual([...guardado], antes);
    assert.equal(entrar(tramo({ revertidas: undefined }), "b")[0], "en-curso");
  }
});

const TODO = { ...conPruebas(prueba(D(10))), ...conCasos(caso("A", D(11)), caso("A2", D(13))), ...clase(5, D(12)) };
const queda = (x, m = tramo()) => { poner({ ...TODO, ...x }); return entrar(m)[0]; };

test("cada cosa tiene que ser estrictamente de antes del corte, y constar", () => {
  assert.equal(queda({}), "aprobada");
  for (const [que, con] of [["la prueba", (f) => conPruebas(prueba(f))], ["un caso", (f) => conCasos(caso("A", D(11)), caso("A2", f))], ["una clase", (f) => clase(5, f)]]) {
    assert.equal(queda(con(JUSTO_ANTES)), "aprobada", `${que}, un milisegundo antes`);
    assert.equal(queda(con(CORTE)), "en-curso", `${que}, justo en el corte`);
    assert.equal(queda(con("2026-12-20T12:00:00.001Z")), "en-curso", `${que}, un milisegundo después`);
  }
  const sinPaso = { "gufa:base:parte/05": JSON.stringify({ completos: ["leer"], fechas: { leer: D(12) } }) }, unoSinFecha = { "gufa:base:parte/05": JSON.stringify({ completos: PASOS, fechas: { leer: D(12) } }) };
  for (const [que, x] of [
    ["un paso de menos", sinPaso], ["un paso sin fecha", unoSinFecha], ["sin la clase", { "gufa:base:parte/05": "null" }], ["la prueba sin fecha", conPruebas(prueba(""))], ["la prueba reprobada", conPruebas(prueba(D(10), { aprobado: false, puntaje: 1 }))],
    ["sin la prueba", conPruebas()], ["un solo caso", conCasos(caso("A", D(11)))], ["los dos casos el mismo día", conCasos(caso("A", D(11, 10)), caso("A2", D(11, 15)))], ["un caso sin las frases", conCasos(caso("A", D(11)), caso("A2", D(13), { casillas: {} }))],
    ["cubría menos", conPruebas(prueba(D(10), { cubre: [1, 2, 3] }))], ["una versión que no se conoce", conPruebas(prueba(D(10), { version: "9" }))],
  ]) assert.deepEqual([queda(x), marca()], ["en-curso", []], que);
});

test("lo que se hace después del corte no quita lo de antes: ni otro intento, ni un repaso, ni una aprobación posterior", () => {
  assert.equal(queda(conPruebas(prueba(D(10)), prueba(D(22)), prueba(D(23), { aprobado: false, puntaje: 0 }))), "aprobada");
  assert.equal(queda(conCasos(caso("A", D(11)), caso("A2", D(13)), caso("A", D(22), { casillas: {} }), caso("A2", D(23)))), "aprobada");
  // Un dispositivo cumplió la evaluación recién después, y quedó guardado con esa fecha; en el otro estaba lo de antes.
  const tarde = { [`${EV}:aprobada`]: JSON.stringify({ marcas: [{ fecha: D(23), clases: CUBRE }] }) };
  assert.deepEqual([queda(tarde), marca()[0].fecha], ["aprobada", D(13)]);
  // Repasar una clase: de cada paso queda la primera fecha al juntar.
  juntos(tramo(), TODO, clase(5, D(25)), true, "un repaso en el otro dispositivo");
  // Una aprobación guardada de antes vale aunque sus intentos no estén; una sin comprobar, no.
  const sola = (mas) => ({ ...conPruebas(), ...conCasos(), [`${EV}:aprobada`]: JSON.stringify({ marcas: [{ fecha: D(13), clases: CUBRE, ...mas }] }) });
  assert.equal(queda(sola({})), "aprobada");
  for (const mas of [{ fecha: CORTE }, { sinCubre: true }, { clases: [1, 2, 3] }]) assert.deepEqual(queda(sola(mas)), "en-curso", JSON.stringify(mas));
});

test("no se supone nada de lo que no consta, y la fecha es la primera en que se cumplió", () => {
  assert.equal(queda({ "gufa:base:parte/05": JSON.stringify({ completos: ["leer"], fechas: { leer: D(12), hacer: D(12) } }) }), "en-curso", "un paso con fecha que no está completo");
  const con = (m, guardado) => marcasDeReversiones(m, () => ({ completos: PASOS, fechas: { leer: D(12), hacer: D(12) } }), guardado), hecho = { vf: [prueba(D(10))], intentos: [caso("A", D(11)), caso("A2", D(13))], aprobadas: [] };
  assert.deepEqual(con(tramo(), hecho).map((x) => x.fecha), [D(13)]);
  // Una aprobación guardada con una fecha posterior a la que dicen los intentos, y también de antes del corte.
  assert.deepEqual(con(tramo(), { ...hecho, aprobadas: [{ fecha: D(16), clases: CUBRE }] }).map((x) => x.fecha), [D(13)]);
  assert.deepEqual(con(tramo({ revertidas: [{ ...REVERSION, clases: { 5: [] } }] }), hecho), [], "un registro que no dice los pasos");
  // Una aprobación que no dice qué clases eran, o que se lee con lo que cubría una evaluación que decía cubrir más, no dice que haya cumplido esta.
  for (const mas of [{}, { clases: CUBRE, historica: true }]) assert.deepEqual(con(tramo(), { vf: [], intentos: [], aprobadas: [{ fecha: D(13), ...mas }] }), [], JSON.stringify(mas));
  // Una guardada sin lo que preguntó, y con la misma fecha que sale de los intentos: vale la que lo dice.
  const sin3 = { ...hecho, vf: [prueba(D(10), { midio: { ...MIDIO, clases: [1, 2, 4] } })], aprobadas: [{ fecha: D(13), clases: CUBRE }] };
  assert.deepEqual(con(tramo(), sin3).map((x) => x.evaluadas), [[1, 2, 4]]);
  assert.deepEqual(con(tramo({ evaluacion: undefined }), hecho), [], "si hoy no tiene evaluación, lo mira terminado.ts");
  // La evaluación que hay con esa versión cubre menos que la registrada: aprobarla no alcanza.
  const menos = [1, 2], suyo = (x) => ({ ...x, cubre: menos });
  assert.deepEqual(con(tramo({ evaluacion: regla([version("1", menos)]) }), { ...hecho, vf: hecho.vf.map(suyo), intentos: hecho.intentos.map(suyo) }), []);
});

test("no retira ninguna aprobación guardada, aunque no se pueda recuperar", () => {
  const suya = { fecha: D(25), evaluadas: CUBRE, terminadas: [5], optativas: [6, 7] };
  poner({ [claveEsencial("a", "parte")]: JSON.stringify({ marcas: [suya] }), ...conPruebas(prueba(D(24))), ...conCasos(caso("A", D(22)), caso("A2", D(23))) });
  assert.equal(entrar(tramo())[0], "aprobada");
  assert.deepEqual(marca(), [suya]);
  // Si además consta que cumplió antes, toma esa fecha.
  poner({ ...TODO, [claveEsencial("a", "parte")]: JSON.stringify({ marcas: [suya] }) });
  entrar(tramo());
  assert.deepEqual(marca(), [{ ...suya, fecha: D(13) }]);
});

test("las pruebas y los casos sueltos siguen valiendo por lo que midieron: solo falta lo que falta", () => {
  poner(conPruebas(prueba(D(10))));
  assert.deepEqual(entrar(tramo())[2].faltaEvaluacion, ["casos"]);
  poner(conCasos(caso("A", D(11)), caso("A2", D(13))));
  assert.deepEqual(entrar(tramo())[2].faltaEvaluacion, ["verdadero-falso"]);
  // Aprobar la evaluación después del corte aprueba esas clases, y no el tramo.
  poner({ ...conPruebas(prueba(D(22))), ...conCasos(caso("A", D(11)), caso("A2", D(13))), ...clase(5, D(12)) });
  const [estado, , a] = entrar(tramo());
  assert.deepEqual([estado, a.faltaEvaluacion, a.tramo.aprobado], ["en-curso", [], true]);
});

test("si después la evaluación cambió, se mira con la versión que se pedía", () => {
  // La 2 cambia qué casilla hace falta, y la 3 además cubre la 5.
  const dos = version("2", CUBRE, { criterios: [{ logrado: ["c02"], destacado: ["c01"] }] }), tres = { ...dos, version: "3", clases: hasta(5), prueba: { ...dos.prueba, clases: hasta(5) } };
  for (const versiones of [[version("1"), dos], [version("1"), dos, tres]]) {
    const m = tramo({ evaluacion: { ...regla(versiones), criterios: [{ logrado: [1], destacado: [0] }] } });
    assert.deepEqual([queda({}, m), marca().map((x) => x.fecha)], ["aprobada", [D(13)]]);
    assert.equal(queda({ [`${EV}:aprobada`]: JSON.stringify({ marcas: [{ fecha: D(23), clases: CUBRE }] }) }, m), "aprobada", "con una aprobación posterior ya guardada");
    assert.equal(queda(conPruebas(prueba(CORTE)), m), "en-curso");
  }
  // Un registro de una versión que ya no está: solo alcanza una aprobación guardada.
  const otra = tramo({ revertidas: [{ ...REVERSION, evaluacion: { clases: CUBRE, version: "7" } }] });
  poner(conPruebas(prueba(D(10))));
  assert.deepEqual(marcasDeReversiones(otra, () => ({ completos: PASOS, fechas: { leer: D(1), hacer: D(1) } }), { vf: [prueba(D(10))], intentos: [caso("A", D(11)), caso("A2", D(13))], aprobadas: [] }), []);
});

test("se evaluó lo que dice la prueba con la que aprobó, aunque el nivel de una clase haya cambiado antes de apagar", () => {
  const midio = (clases) => ({ ...MIDIO, clases }), rindio = (clases, mas) => conPruebas(prueba(D(10), { midio: midio(clases), ...mas }));
  const con3 = tramo({ revertidas: [{ ...REVERSION, optativas: [3, 6, 7] }] }), sin3 = { fecha: D(13), evaluadas: [1, 2, 4], terminadas: [5], cubria: CUBRE };
  // La 3 era para profundizar al rendir, y esencial al apagar.
  assert.deepEqual([queda(rindio([1, 2, 4])), marca()], ["aprobada", [{ ...sin3, optativas: [6, 7] }]]);
  // Quien ya tenía la marca que escribe la página con los niveles prendidos conserva esa sola.
  poner({ ...TODO, ...rindio([1, 2, 4]) });
  entrar(tramo(PRENDIDO));
  const suya = marca();
  entrar(tramo());
  assert.deepEqual([marca(), suya], [suya, [{ ...sin3, optativas: [6, 7] }]]);
  // Al revés, esencial al rendir y para profundizar al apagar: la preguntó.
  assert.deepEqual([queda({}, con3), marca()], ["aprobada", [{ fecha: D(13), evaluadas: CUBRE, terminadas: [5], optativas: [6, 7] }]]);
  assert.deepEqual([queda(rindio([1, 2, 4]), con3), marca()], ["aprobada", [{ ...sin3, optativas: [3, 6, 7] }]], "ni al rendir ni al apagar");
  // Si la prueba no lo dice, no se da por preguntada la que era para profundizar.
  const sinMarca = { ...conPruebas(prueba(D(10), { marca: false })), ...conCasos(caso("A", D(11), { marca: false }), caso("A2", D(13), { marca: false })) };
  assert.deepEqual([queda(sinMarca, con3), marca()], ["aprobada", [{ ...sin3, optativas: [3, 6, 7] }]]);
});

test("una clase que se sumó después falta", () => {
  assert.equal(queda({}, tramo({ clasesEnPrograma: 8, clases: [...hasta(6), 8].map((n) => ({ id: `parte/${numero(n)}`, numero: n, pasos: 2 })) })), "en-curso", "la 8 no estaba");
});

test("si todo lo que cubre la evaluación era para profundizar, también se recupera", () => {
  // El tramo entero lo era: alcanzaba con la evaluación, y preguntaba por las que cubre.
  poner({ ...TODO, ...clase(5) });
  const entero = tramoRevertido({ clases: hasta(7).map((numero) => ({ numero, nivel: "profundizar", ...(numero < 7 ? { carpeta: `0${numero}` } : {}) })), evaluacion: { verdadero_falso: {}, clases: CUBRE } }, () => PASOS);
  assert.deepEqual(entero, { sinPublicar: [], clases: {}, programa: hasta(7), optativas: [5, 6, 7], evaluacion: { clases: CUBRE } });
  const { sinPublicar: _, ...lo } = entero, m = tramo({ revertidas: [{ armado: CORTE, ...lo }] });
  juntos(m, conPruebas(prueba(D(10))), conCasos(caso("A", D(11)), caso("A2", D(13))), true, "todo el tramo");
  assert.deepEqual(marca(), [{ fecha: D(13), evaluadas: CUBRE, terminadas: [], optativas: [5, 6, 7] }]);
  // Solo lo que cubre: la 5 hacía falta. Con una prueba que no dice qué preguntó, no se dice que se haya evaluado nada.
  const suyas = tramo({ revertidas: [{ ...REVERSION, optativas: [...CUBRE, 6, 7] }] }), sinMarca = { ...conPruebas(prueba(D(10), { marca: false })), ...conCasos(caso("A", D(11), { marca: false }), caso("A2", D(13), { marca: false })) };
  assert.deepEqual([queda(sinMarca, suyas), marca()], ["aprobada", [{ fecha: D(13), evaluadas: [], terminadas: [5], optativas: [...CUBRE, 6, 7], cubria: CUBRE }]]);
  assert.equal(queda(clase(5, CORTE), suyas), "en-curso");
});

test("si la prueba preguntó todas las que eran para profundizar, no hay marca que guardar, y abrir de nuevo no escribe nada", () => {
  const m = tramo({ clasesEnPrograma: 5, clases: hasta(5).map((n) => ({ id: `parte/${numero(n)}`, numero: n, pasos: 2 })), revertidas: [{ ...REVERSION, optativas: [4] }] });
  const guardada = (marca) => {
    poner({ ...conPruebas(prueba(D(10), { marca })), ...conCasos(caso("A", D(11), { marca }), caso("A2", D(13), { marca })), ...clase(5, D(12)) });
    const estado = entrar(m)[0], quedo = JSON.stringify([...guardado]), { setItem } = globalThis.localStorage;
    let escrituras = 0;
    globalThis.localStorage.setItem = (k, v) => { escrituras += k === claveEsencial("a", "parte"); setItem(k, v); };
    assert.deepEqual([entrar(m)[0], escrituras, JSON.stringify([...guardado])], [estado, 0, quedo]);
    return [estado, guardado.has(claveEsencial("a", "parte")), marca && combinadaLocal("a", "parte").every((x) => !x.optativas)];
  };
  assert.deepEqual(guardada(true), ["aprobada", false, true], "consta que la preguntó: queda aprobado por lo que se hizo");
  assert.deepEqual(guardada(false).slice(0, 2), ["aprobada", true], "no consta: la marca dice que esa no se evaluó, y se guarda una vez");
  assert.deepEqual(marca().map((x) => [x.evaluadas, x.optativas, x.cubria]), [[[1, 2, 3], [4], CUBRE]]);
});

test("si la prueba no preguntó otra de las que cubría, la marca lo dice y se guarda, aunque no queden optativas", () => {
  // La 4 era para profundizar y la preguntó; la 2 no la midió. Sin la marca se daría por evaluada.
  const m = tramo({ clasesEnPrograma: 5, revertidas: [{ ...REVERSION, optativas: [4] }] });
  const vf = [prueba(D(10), { midio: { ...MIDIO, clases: [1, 3, 4] } })], leerPaso = () => ({ completos: PASOS, fechas: { leer: D(12), hacer: D(12) } });
  const marcas = marcasDeReversiones(m, leerPaso, { vf, intentos: [caso("A", D(11)), caso("A2", D(13))], aprobadas: [] });
  assert.deepEqual(marcas, [{ fecha: D(13), evaluadas: [1, 3, 4], cubria: CUBRE, terminadas: [5], optativas: [] }]);
  guardarEsenciales("a", "parte", marcas);
  assert.deepEqual(combinadaLocal("a", "parte").map((x) => [x.evaluadas, x.cubria]), [[[1, 3, 4], CUBRE]]);
});

test("lee cada intento con lo que consta de él: a qué versión corresponde y qué cubría", () => {
  const ve = (evaluacion, version, vf, intentos, historico) => {
    const m = tramo({ evaluacion, revertidas: [{ ...REVERSION, clases: {}, evaluacion: { clases: CUBRE, ...(version ? { version } : {}) } }] });
    return marcasDeReversiones(m, () => null, conSusAprobaciones(evaluacion, { vf, intentos, aprobadas: [] }, historico)).map((x) => x.fecha);
  };
  // La casilla que hace falta estaba segunda en la 1 y pasó a ser la primera en la 2.
  const v = (n, ids) => version(n, CUBRE, { ids, criterios: [{ logrado: ["x"], destacado: [] }] }), movida = { ...regla([v("1", ["z", "x"]), v("2", ["x", "z"])]), criterios: [{ logrado: [0], destacado: [] }] };
  const casos = (n, marcada) => [caso("A", D(11), { casillas: { [marcada]: "una frase" } }), caso("A2", D(13), { casillas: { [marcada]: "una frase" } })].map((x) => ({ ...x, id: x.id.replace(/~v1$/, `~v${n}`) }));
  assert.deepEqual([ve(movida, "2", [prueba(D(10))], casos(1, 1)), ve(movida, "2", [prueba(D(10))], casos(1, 0))], [[D(13)], []], "casos de la 1 y registro de la 2");
  assert.deepEqual([ve(movida, "1", [prueba(D(10))], casos(1, 1)), ve(movida, "1", [prueba(D(10))], casos(2, 0)), ve(movida, "1", [prueba(D(10))], casos(2, 1))], [[D(13)], [D(13)], []], "registro de la 1");
  // Un tramo sin versiones: un intento que no dice qué cubría no alcanza.
  const { posiciones: _, ...sinVersiones } = regla(), sinCubre = ({ cubre: _, version: __, ...x }) => x, vf = [prueba(D(10))], dos = [caso("A", D(11)), caso("A2", D(13))];
  assert.deepEqual([ve(sinVersiones, undefined, vf, dos), ve(sinVersiones, undefined, vf.map(sinCubre), dos), ve(sinVersiones, undefined, vf, dos.map(sinCubre))], [[D(13)], [], []]);
  // Salvo que se sepa que esa evaluación decía cubrir todo y cubría estas clases (evaluaciones-historicas.json); si cubría menos, tampoco.
  const todo = (x) => ({ ...sinCubre(x), cubre: "todo" }), historico = (clases) => ({ clases, prueba: { total: 4, criterios: 1, aprueba: 3 } });
  assert.deepEqual([ve(sinVersiones, undefined, vf.map(todo), dos.map(todo), historico(CUBRE)), ve(sinVersiones, undefined, vf.map(todo), dos.map(todo), historico([1, 2]))], [[D(13)], []]);
  assert.deepEqual(conSusAprobaciones(sinVersiones, { vf: vf.map(todo), intentos: [], aprobadas: [] }, historico([1, 2])).vf[0].cubre, [1, 2], "y todo lo guardado se lee así");
});

test("si la evaluación ya no tiene la versión que se pedía, vale solo una aprobación guardada", () => {
  const m = tramo({ revertidas: [{ ...REVERSION, evaluacion: { clases: CUBRE, version: "9" } }] }), leerPaso = () => ({ completos: PASOS, fechas: { leer: D(12), hacer: D(12) } });
  const hecho = { vf: [prueba(D(10))], intentos: [caso("A", D(11)), caso("A2", D(13))], aprobadas: [] }, guardada = marcasConVersiones(m.evaluacion, hecho.vf, hecho.intentos, []);
  assert.deepEqual([marcasDeReversiones(m, leerPaso, hecho), marcasDeReversiones(m, leerPaso, { vf: [], intentos: [], aprobadas: guardada }).map((x) => x.fecha)], [[], [D(13)]]);
});

test("una página que no guarda las aprobaciones recupera lo mismo que Mi avance", () => {
  const leerPaso = () => ({ completos: PASOS, fechas: { leer: D(12), hacer: D(12) } }), hecho = { vf: [prueba(D(10))], intentos: [caso("A", D(11)), caso("A2", D(13))], aprobadas: [] };
  const da = (m, g) => marcasDeReversiones(m, leerPaso, conSusAprobaciones(m.evaluacion, g)).map((x) => [x.fecha, x.evaluadas]);
  // Aprobó con la 1, y antes del corte salió la 2, con un criterio más: ningún intento suyo la cumple.
  const dos = version("2", CUBRE, { prueba: { ...version("1").prueba, criterios: ["vf-a", "vf-b"] } }), m = tramo({ evaluacion: regla([version("1"), dos]), revertidas: [{ ...REVERSION, evaluacion: { clases: CUBRE, version: "2" } }] });
  assert.deepEqual(marcasDeReversiones(m, leerPaso, hecho), [], "solo con los intentos no consta");
  assert.deepEqual(da(m, hecho), [[D(13), CUBRE]]);
  const guardadas = marcasConVersiones(m.evaluacion, hecho.vf, hecho.intentos, []);
  assert.deepEqual(da(m, { ...hecho, aprobadas: guardadas }), [[D(13), CUBRE]], "con la aprobación ya guardada, igual");
  assert.deepEqual(conSusAprobaciones(m.evaluacion, { ...hecho, aprobadas: guardadas }).aprobadas, guardadas, "y no se suma otra");
  assert.deepEqual(da(m, { ...hecho, vf: [prueba(CORTE)] }), [], "en el corte no");
  assert.deepEqual(conSusAprobaciones(undefined, hecho).aprobadas, []);
});

test("sin evaluación: con las esenciales de antes del corte recupera, y no da por hechas las otras", () => {
  const m = (mas = {}) => ({ ...tramo(), evaluacion: undefined, revertidas: undefined, clasesEnPrograma: 3, clases: hasta(3).map((n) => ({ id: `parte/${numero(n)}`, numero: n, pasos: 2 })), terminados: [{ armado: CORTE, clases: conPasos([1, 2]), programa: [1, 2, 3] }], ...mas });
  juntos(m({ terminados: undefined }), clase(1, D(10)), clase(2, D(11)), false, "sin el registro");
  juntos(m(), clase(1, D(10)), clase(2, D(11)), true, "con el registro");
  assert.deepEqual(terminadoQueVale("a", m(), leer), [{ fecha: D(11), clases: [1, 2], programa: [1, 2, 3] }]);
  juntos(m(), clase(1, D(10)), clase(2, JUSTO_ANTES), true, "un milisegundo antes");
  juntos(m(), clase(1, D(10)), clase(2, CORTE), false, "justo en el corte");
  juntos(m(), clase(1, D(10)), clase(2, ""), false, "sin fecha");
  juntos(m(), { ...clase(1, D(10)), ...clase(2, D(11)) }, { ...clase(1, D(25)), ...clase(2, D(25)), ...clase(3, D(25)) }, true, "un repaso después");
});

test("prender y apagar varias veces: vale lo que se pedía en cada una, con su corte", () => {
  // La segunda vez, la 6 pasó a ser esencial.
  const segunda = { armado: D(28), clases: conPasos([5, 6]), optativas: [7], evaluacion: { clases: CUBRE, version: "1" } }, m = tramo({ revertidas: [REVERSION, segunda] });
  assert.deepEqual([queda({}, m), marca().map((x) => x.optativas)], ["aprobada", [[6, 7]]], "cumplió antes de la primera");
  // Cumplió entre las dos: hace falta lo que se pedía antes de la segunda.
  assert.equal(queda(clase(5, D(24)), m), "en-curso", "la 5 después de la primera, y le falta la 6");
  assert.deepEqual([queda({ ...clase(5, D(24)), ...clase(6, D(25)) }, m), marca()], ["aprobada", [{ fecha: D(25), evaluadas: CUBRE, terminadas: [5, 6], optativas: [7] }]]);
  assert.equal(queda({ ...clase(5, D(24)), ...clase(6, D(28)) }, m), "en-curso", "justo en el segundo corte");
  assert.deepEqual([queda(clase(6, D(14)), m), marca().map((x) => x.optativas)], ["aprobada", [[7], [6, 7]]], "cumplió las dos");
  // Prendidos otra vez, lo recuperado sigue y no cambia nada.
  const antes = marca();
  assert.equal(entrar({ ...m, ...PRENDIDO, revertidas: m.revertidas })[0], "aprobada");
  assert.deepEqual(marca(), antes);
});

// --- El registro y la herramienta

const clases = (...niveles) => niveles.map((nivel, i) => ({ numero: i + 1, nivel, carpeta: `${numero(i + 1)}-c` })), E = "esencial", P = "profundizar", pasosDe = () => PASOS;
test("registra solo los tramos en los que apagar hace pedir más", () => {
  const vf = { verdadero_falso: { total: 4 } };
  assert.deepEqual(tramoRevertido({ clases: clases(E, E, P) }, pasosDe), { sinPublicar: [], clases: conPasos([1, 2]), programa: [1, 2, 3], optativas: [3] });
  assert.deepEqual(tramoRevertido({ clases: clases(E, E, P, E), evaluacion: { ...vf, clases: [2, 1], lista_posiciones: { versiones: [{ version: "1" }, { version: "2" }] } } }, pasosDe), { sinPublicar: [], clases: conPasos([4]), programa: [1, 2, 3, 4], optativas: [3], evaluacion: { clases: [1, 2], version: "2" } });
  for (const [que, t] of [["sin clases para profundizar", { clases: clases(E, E) }], ["todas para profundizar", { clases: clases(P, P) }], ["una evaluación de todo el tramo", { clases: clases(E, P), evaluacion: vf }], ["que nombra todas", { clases: clases(E, P), evaluacion: { ...vf, clases: [1, 2] } }]]) assert.equal(tramoRevertido(t, pasosDe), null, que);
  const sin = clases(E, E, P, P);
  delete sin[1].carpeta;
  delete sin[2].carpeta;
  assert.deepEqual([tramoRevertido({ clases: sin }, pasosDe).sinPublicar, tramoRevertido({ clases: sin }, pasosDe).programa], [[2], [1, 3, 4]]);
  assert.deepEqual(tramoRevertido({ clases: sin, evaluacion: { ...vf, clases: [1, 2] } }, pasosDe).sinPublicar, [], "la que cubre la evaluación no hace falta que esté publicada");
});

const sha = (x) => x.repeat(40), config = (niveles) => ({ caminos: [{ repo: "o/a", ...(niveles === undefined ? {} : { niveles }) }] }), TRAMOS = { parte: { clases: conPasos([5]), programa: hasta(7), optativas: [6, 7], evaluacion: { clases: CUBRE, version: "1" } }, suelto: { clases: conPasos([1]), programa: [1, 2], optativas: [2] } };
const sitios = (desde, armado, mas = {}) => ({ antes: { version: { armado: desde, app: sha("a") }, config: config(true) }, publicado: { version: { armado, app: sha("b") }, config: config() }, repo: "o/a", repos: { "o/a": sha("c") }, tramos: TRAMOS, ahora: Date.parse(D(31)), ...mas });

test("la entrada nueva: prendidos antes y apagados después, en orden, y sin repetir", () => {
  const una = conReversion({}, "a", sitios(D(19), CORTE));
  assert.deepEqual(una.a, [{ desde: D(19), armado: CORTE, app: { de: sha("a"), a: sha("b") }, repos: { "o/a": sha("c") }, tramos: TRAMOS, huella: una.a[0].huella }]);
  assert.match(una.a[0].huella, /^[0-9a-f]{16}$/);
  assert.deepEqual(erroresDeReversiones(una, Date.parse(D(31))), []);
  assert.equal(conReversion(una, "a", sitios(D(25), D(28))).a.length, 2);
  for (const [que, x, dice] of [
    ["ya apagados", { antes: { ...sitios(D(19), CORTE).antes, config: config() } }, /no tenía prendidos/], ["todavía prendidos", { publicado: { ...sitios(D(19), CORTE).publicado, config: config(true) } }, /todavía tenía prendidos/],
    ["otro camino", { repo: "o/b" }, /no tiene ese camino/], ["ninguno pide más", { tramos: {} }, /no hace falta/], ["una fecha futura", { ahora: Date.parse(D(1)) }, /futura/],
  ]) assert.throws(() => conReversion({}, "a", sitios(D(19), CORTE, x)), dice, que);
  assert.throws(() => conReversion({}, "a", sitios(CORTE, CORTE)), /no es anterior/);
  assert.throws(() => conReversion(una, "a", sitios(D(19), D(21))), /ya tiene registrado/, "la misma otra vez");
  const sinCommit = sitios(D(19), CORTE);
  delete sinCommit.publicado.version.app;
  assert.throws(() => conReversion({}, "a", sinCommit), /commit de la app/);
});

test("el validador corta con un registro mal escrito", () => {
  const con = (fn) => { const x = structuredClone(conReversion({}, "a", sitios(D(19), CORTE))), e = x.a[0]; fn(e, x); e.huella = huellaDe(e); return erroresDeReversiones(x, Date.parse(D(31))).length; };
  assert.equal(con(() => {}), 0);
  for (const fn of [(e) => (e.armado = e.desde), (e) => (e.armado = "ayer"), (e) => (e.armado = "2027-01-05T00:00:00.000Z"), (e) => (e.app.a = "x"), (e) => (e.app.a = e.app.de), (e) => (e.repos = {}), (e) => (e.tramos = {}), (e) => (e.tramos.parte.clases[5] = []), (e) => (e.tramos.parte.clases[6] = PASOS), (e) => (e.tramos.parte.clases[4] = PASOS),
    (e) => (e.tramos.parte.optativas = []), (e) => (e.tramos.parte.programa = [1, 2]), (e) => (e.tramos.parte.evaluacion.clases = []), (e) => (e.tramos.parte.evaluacion.version = 1), (e) => (e.tramos.suelto.clases = {}), (e, x) => (x["a/b"] = x.a), (e, x) => (x.a = []), (e, x) => x.a.push(e),
    // A cada clase del programa le toca una de las tres: la 5, sin ninguna, se daría por aprobada sin hacerla.
    (e) => (e.tramos.parte.clases = {}), (e) => (e.tramos.parte.evaluacion.clases = [1, 2, 3]), (e) => (e.tramos.parte.optativas = [6]), (e) => (e.tramos.suelto.programa = [1, 2, 3]), (e) => (e.tramos.parte = { ...e.tramos.parte, clases: {}, optativas: hasta(7) })]) assert.equal(con(fn), 1, String(fn));
  assert.deepEqual(erroresDeReversiones(JSON.parse(readFileSync(new URL("../reversiones.json", import.meta.url), "utf8"))), [], "el de la app");
});

test("una entrada que cambió después de escribirse no pasa, aunque esté bien escrita", () => {
  const una = conReversion({}, "a", sitios(D(19), CORTE)), errores = (fn) => { const x = structuredClone(una); fn(x.a[0]); return erroresDeReversiones(x, Date.parse(D(31))); };
  for (const fn of [(e) => (e.armado = D(21)), (e) => (e.desde = D(18)), (e) => (e.app.a = sha("d")), (e) => (e.repos["o/a"] = sha("d")), (e) => (e.tramos.parte.clases[5] = ["leer"]), (e) => (e.tramos.parte.evaluacion.version = "2"), (e) => delete e.tramos.suelto, (e) => delete e.huella, (e) => (e.huella = "0".repeat(16))]) {
    const [error, ...mas] = errores(fn);
    assert.match(error ?? "", /cambió después de escribirse/, String(fn));
    assert.equal(mas.length, 0);
  }
  assert.deepEqual(errores((e) => { const { armado, desde } = e; delete e.armado; delete e.desde; Object.assign(e, { armado, desde }); }), [], "el orden de los campos no cuenta");
});

/** Escribe los dos version.json de una entrada, como los sirvió el sitio. */
function escribirPruebas(carpeta, camino, e, cual = e.armado.slice(0, 10)) {
  const dir = join(carpeta, camino, cual);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "prendido.json"), JSON.stringify({ app: e.app.de, repos: { ...e.repos, "o/otro": sha("e") }, armado: e.desde }));
  writeFileSync(join(dir, "apagado.json"), JSON.stringify({ app: e.app.a, repos: e.repos, armado: e.armado }));
  return dir;
}

test("cada entrada va con sus dos version.json: si se borra una de las dos cosas o no dicen lo mismo, no pasa", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-reversion-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dos = conReversion(conReversion({ $comentario: "x" }, "a", sitios(D(19), CORTE)), "a", sitios(D(25), D(28)));
  assert.deepEqual([erroresDePruebas({ $comentario: "x" }, join(dir, "no-hay")), erroresDePruebas(dos, join(dir, "no-hay")).length], [[], 2]);
  const [una, otra] = dos.a.map((e) => escribirPruebas(dir, "a", e)), errores = (fn = () => {}) => { const x = structuredClone(dos); fn(x); return erroresDePruebas(x, dir); };
  assert.deepEqual(errores(), []);
  for (const [que, fn, cuantos] of [["la primera", (x) => x.a.shift(), 1], ["la última", (x) => x.a.pop(), 1], ["las dos", (x) => delete x.a, 2]]) {
    const e = errores(fn);
    assert.deepEqual([e.length, e.every((x) => /^reversiones\/a\/.*falta su entrada/.test(x))], [cuantos, true], que);
  }
  // Editada y con la huella hecha de nuevo: la fecha y los commits tienen que ser los de los archivos.
  for (const fn of [(e) => (e.desde = D(18)), (e) => (e.app.de = sha("d")), (e) => (e.app.a = sha("d")), (e) => (e.repos["o/a"] = sha("d")), (e) => (e.repos["o/nuevo"] = sha("d"))])
    assert.match(errores((x) => { fn(x.a[0]); x.a[0].huella = huellaDe(x.a[0]); }).join(), /entrada 1: no dice lo mismo que los version\.json de reversiones\/a\/2026-12-20$/, String(fn));
  assert.deepEqual(errores((x) => (x.a[0].armado = D(21))).map((x) => /falta su entrada|faltan sus dos/.test(x)), [true, true]);
  rmSync(join(otra, "apagado.json"));
  assert.deepEqual(errores().map((x) => /van prendido\.json y apagado\.json|faltan sus dos version\.json/.test(x)), [true, true]);
  rmSync(otra, { recursive: true });
  assert.match(errores().join(), /^reversiones\.json: a, entrada 2: faltan sus dos version\.json/);
  assert.ok(una);
});

test("un repo que cambió de nombre es el mismo, esté con cuál esté en la entrada y en los archivos", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-reversion-")), [viejo, nuevo] = ["msenatori/gufa_base", "pathsto/base"];
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [enEntrada, enArchivo] of [[nuevo, viejo], [viejo, nuevo]]) {
    const x = conReversion({}, "a", sitios(D(19), CORTE, { repos: { [enEntrada]: sha("c") } }));
    escribirPruebas(dir, "a", { ...x.a[0], repos: { [enArchivo]: sha("c") } });
    assert.deepEqual(erroresDePruebas(x, dir), [], enArchivo);
    escribirPruebas(dir, "a", { ...x.a[0], repos: { [enArchivo]: sha("d") } });
    assert.equal(erroresDePruebas(x, dir).length, 1, "y con otro commit no coincide");
  }
});

test("con el registro mal escrito dice solo eso, sin mirar los archivos", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-reversion-")), archivo = join(dir, "reversiones.json"), antes = process.env.REVERSIONES;
  t.after(() => { rmSync(dir, { recursive: true, force: true }); if (antes === undefined) delete process.env.REVERSIONES; else process.env.REVERSIONES = antes; });
  process.env.REVERSIONES = archivo;
  for (const x of [{ a: [{}] }, { a: "x" }, (() => { const y = conReversion({}, "a", sitios(D(19), CORTE)); y.a[0].armado = D(21); return y; })()]) {
    writeFileSync(archivo, JSON.stringify(x));
    const { errores, avisos } = revisarReversiones();
    assert.deepEqual([errores.length, avisos], [1, []], errores.join("\n"));
    assert.doesNotMatch(errores[0], /version\.json/);
  }
});

test("compara con lo publicado: una entrada que falta o cambió, aunque se hayan borrado también sus archivos", () => {
  const antes = conReversion({ $comentario: "x" }, "a", sitios(D(19), CORTE)), con = (fn) => { const x = structuredClone(antes); fn(x); return publicadasQueFaltan(antes, x); };
  assert.deepEqual([con(() => {}), con((x) => (x.$comentario = "y")), publicadasQueFaltan({}, antes), publicadasQueFaltan(antes, conReversion(antes, "a", sitios(D(25), D(28))))], [[], [], [], []]);
  for (const fn of [(x) => delete x.a, (x) => { x.a[0].tramos.parte.clases[5] = ["leer"]; x.a[0].huella = huellaDe(x.a[0]); }]) assert.match(con(fn).join(), /a: la entrada del corte 2026-12-20.* ya se publicó, y acá falta o cambió$/);
});

test("avisa si entre los dos sitios hubo otro apagado, o pasó más de una hora", () => {
  const c = (n, prendidos, hora) => ({ fecha: D(n, hora), prendidos });
  assert.deepEqual(avisosDeCiclo([], CORTE), []);
  assert.deepEqual(avisosDeCiclo([c(20, false, 11)], CORTE), [], "una hora justa");
  assert.match(avisosDeCiclo([{ fecha: "2026-12-20T10:59:59.000Z", prendidos: false }], CORTE).join(), /Puede que no haya sido el primero/);
  assert.deepEqual(avisosDeCiclo([c(15, true), c(20, false, 11)], CORTE), [], "otro cambio del archivo, todavía prendidos");
  const [ciclo, ...mas] = avisosDeCiclo([c(12, false), c(14, true), c(20, false, 11)], CORTE);
  assert.match(ciclo, /se apagaron 2 veces/);
  assert.ok(ciclo.includes(D(12)) && ciclo.includes(D(20, 11)) && !mas.length);
  assert.match(avisosDeCiclo([c(12, false), c(20, false, 11)], CORTE).join(), new RegExp(D(12)), "cuenta desde que se apagaron, y no desde el último cambio");
});

test("la herramienta lee lo que se pedía en los commits del sitio de antes, y no toca los clones", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-reversion-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (r, ...a) => execFileSync("git", ["-C", join(dir, r), "-c", "user.name=x", "-c", "user.email=x@example.org", ...a], { encoding: "utf8" }).trim();
  const escribir = (ruta, x) => { mkdirSync(dirname(join(dir, ruta)), { recursive: true }); writeFileSync(join(dir, ruta), JSON.stringify(x)); };
  const commit = (r) => { git(r, "add", "-A"); git(r, "commit", "-qm", "x"); return git(r, "rev-parse", "HEAD"); };
  for (const r of ["app", "a", "base"]) { mkdirSync(join(dir, r)); git(r, "init", "-q"); }
  const linea = (niveles) => ({ caminos: [{ repo: "o/a", dir: "../a", ...(niveles ? { niveles } : {}) }], bases: [{ repo: "o/base", dir: "../base" }] });
  const tramoEn = (ruta, cs, mas = {}) => { escribir(`${ruta}/tramo.json`, { id: ruta.split("/").at(-1), clases: cs, ...mas }); for (const c of cs) escribir(`${ruta}/clases/${c.carpeta}/clase.json`, { pasos: PASOS.map((id) => ({ id })) }); };
  escribir("app/caminos.json", linea(true));
  escribir("a/camino.json", { id: "uno", repo: "o/a", tramos: [{ id: "comun", desde: "o/base", paso: 1, requiere: [] }, { id: "propio", paso: 2, requiere: ["comun"] }, { id: "igual", paso: 2, requiere: [] }, { id: "falta", paso: 2, requiere: [] }] });
  escribir("base/base.json", { id: "b", repo: "o/base" });
  tramoEn("base/tramos/comun", clases(E, P));
  tramoEn("a/tramos/propio", clases(E, E, P), { evaluacion: { verdadero_falso: { total: 4 }, clases: [1], lista_posiciones: { versiones: [{ version: "4" }] } } });
  tramoEn("a/tramos/igual", clases(E, E));
  // Uno que pedía una clase sin publicar: nadie lo pudo aprobar, y no va.
  escribir("a/tramos/falta/tramo.json", { id: "falta", clases: [...clases(E, E, P).slice(1), { numero: 1, nivel: E }] });
  for (const c of clases(E, E, P).slice(1)) escribir(`a/tramos/falta/clases/${c.carpeta}/clase.json`, { pasos: PASOS.map((id) => ({ id })) });
  const repos = { "o/a": commit("a"), "o/base": commit("base") }, app = commit("app");
  // Después cambia el contenido, y se apagan los niveles.
  tramoEn("base/tramos/comun", clases(E, E, P));
  const despues = { "o/a": repos["o/a"], "o/base": commit("base") };
  escribir("app/caminos.json", linea());
  const apagada = commit("app"), antes = join(dir, "antes.json"), publicado = join(dir, "publicado.json"), registro = join(dir, "reversiones.json");
  escribir("antes.json", { app, repos, armado: "2026-12-19T10:00:00.000Z" });
  escribir("publicado.json", { app: apagada, repos: despues, armado: "2026-12-20T10:00:00.000Z" });
  escribir("reversiones.json", {});
  const correr = (...mas) => spawnSync(process.execPath, [new URL("reversion.mjs", import.meta.url).pathname, "--camino", "uno", "--antes", antes, "--publicado", publicado, ...mas], { encoding: "utf8", env: { ...process.env, CAMINOS_JSON: join(dir, "app/caminos.json"), REPO_DE_LA_APP: join(dir, "app"), REVERSIONES: registro } });
  const estados = () => ["app", "a", "base"].map((r) => git(r, "status", "--porcelain") + git(r, "rev-parse", "HEAD")), estaban = estados(), bien = correr();
  assert.equal(bien.status, 0, bien.stderr);
  assert.match(bien.stdout, /solo si --publicado es el version\.json del primer armado/);
  const { uno: [entrada] } = JSON.parse(readFileSync(registro, "utf8"));
  assert.deepEqual(entrada, { desde: "2026-12-19T10:00:00.000Z", armado: "2026-12-20T10:00:00.000Z", app: { de: app, a: apagada }, repos, tramos: {
    comun: { clases: conPasos([1]), programa: [1, 2], optativas: [2] }, propio: { clases: conPasos([2]), programa: [1, 2, 3], optativas: [3], evaluacion: { clases: [1], version: "4" } } }, huella: huellaDe(entrada) });
  assert.deepEqual(bien.stderr.split("\n").filter((x) => x.startsWith("aviso")).map((x) => /falta no va.*\(1\)/.test(x)), [true]);
  // De lo que nombra y ya no está, avisa: el camino, el tramo y la versión.
  const dirs = [join(dir, "a")], dirBases = new Map([["o/base", join(dir, "base")]]), nombres = (fn, todos = true) => { const x = { uno: [structuredClone(entrada)] }; fn(x, x.uno[0].tramos); return avisosDeNombres(x, dirs, dirBases, todos); };
  assert.deepEqual(nombres(() => {}), []);
  // Un tramo retirado, o con otro id: el nuevo no figura, y los demás siguen igual.
  assert.match(nombres((x, t) => (t.otro = t.propio)).join(), /^[^,]*, entrada 1: otro ya no está en el plan del camino\. Si se retiró o cambió de id, no hay que tocar la entrada$/);
  assert.match(nombres((x, t) => (t.propio.evaluacion.version = "9")).join(), /propio: su evaluación ya no tiene la versión 9/);
  assert.match(nombres((x) => (x.dos = x.uno)).join(), /dos: la app ya no tiene ese camino/);
  assert.deepEqual(nombres((x) => (x.dos = x.uno), false), [], "si no están todos, de uno que falta no se dice nada");
  assert.deepEqual(estados(), estaban);
  assert.deepEqual([reversionesDe("uno", "comun", registro), reversionesDe("uno", "igual", registro), reversionesDe("otro", "comun", registro)], [[{ armado: entrada.armado, ...entrada.tramos.comun }], [], []]);
  assert.deepEqual(loRevertido("uno", "comun", registro), { terminados: [{ armado: entrada.armado, clases: conPasos([1]), programa: [1, 2] }], revertidas: [] }, "sin evaluación");
  assert.deepEqual(loRevertido("uno", "propio", registro), { terminados: [], revertidas: [{ armado: entrada.armado, clases: conPasos([2]), optativas: [3], evaluacion: { clases: [1], version: "4" } }] }, "con una de solo algunas");
  assert.deepEqual([correr().status, JSON.parse(readFileSync(registro, "utf8")).uno.length], [1, 1], "no se registra dos veces");
  // --comprobar vuelve a leer de Git, y no escribe nada.
  const escrito = readFileSync(registro, "utf8"), comprobar = (contra = "HEAD", mas = {}) => { const r = spawnSync(process.execPath, [new URL("reversion.mjs", import.meta.url).pathname, "--comprobar", ...(contra ? ["--contra", contra] : [])], { encoding: "utf8", env: { ...process.env, CAMINOS_JSON: join(dir, "app/caminos.json"), REPO_DE_LA_APP: join(dir, "app"), REVERSIONES: registro, ...mas } }); return [r.status, r.stdout + r.stderr]; };
  const editar = (fn) => { const x = JSON.parse(escrito); fn(x.uno[0], x); for (const e of x.uno) e.huella = huellaDe(e); escribir("reversiones.json", x); return comprobar(); };
  assert.match(comprobar()[1], /entrada 1: faltan sus dos version\.json/);
  escribirPruebas(join(dir, "reversiones"), "uno", entrada);
  assert.deepEqual(comprobar(), [0, "1 entrada coincide con sus commits y sus version.json, y no falta ninguna de las publicadas en HEAD.\n"]);
  assert.deepEqual([comprobar(null)[0], /no está origin\/main/.test(comprobar(null)[1])], [1, true], "sin lo publicado no se puede decir que no falte nada");
  // Editada a mano, con la huella hecha de nuevo: el validador no lo ve, y Git sí.
  for (const [fn, cual] of [[(e) => (e.tramos.propio.clases[2] = ["leer"]), "propio"], [(e) => (e.tramos.propio.evaluacion.version = "9"), "propio"], [(e) => delete e.tramos.comun, "comun"], [(e) => (e.tramos.inventado = e.tramos.comun), "inventado"]]) {
    const [codigo, dice] = editar(fn);
    assert.deepEqual([codigo, dice.trim().endsWith(`lo que pedía no es lo que dicen sus commits: ${cual}`)], [1, true], dice);
  }
  // Los commits de la app al revés, y uno que no es del camino que dice.
  const alReves = editar((e) => (e.app = { de: apagada, a: app }))[1];
  assert.ok(alReves.includes(`en ${apagada} los niveles no estaban prendidos`) && alReves.includes(`en ${app} los niveles todavía estaban prendidos`), alReves);
  assert.match(editar((e, x) => (x.dos = [e]))[1], /dos, entrada 1: ninguno de sus commits es de ese camino/);
  escribir("reversiones.json", JSON.parse(escrito));
  // El camino y el tramo se retiran, o cambian de id: la entrada sigue siendo lo que se pedía entonces.
  escribir("a/camino.json", { id: "uno", repo: "o/a", tramos: [{ id: "comun-nuevo", desde: "o/base", paso: 1, requiere: [] }] });
  const plan = commit("a");
  assert.equal(comprobar()[0], 0, "un tramo retirado y otro con el id cambiado");
  escribir("app/caminos.json", { caminos: [], bases: linea().bases });
  const sinCamino = comprobar();
  assert.equal(sinCamino[0], 0, sinCamino[1]);
  escribir("app/caminos.json", linea());
  // Sin el commit de un repo no se da por buena.
  escribir("reversiones.json", (() => { const x = JSON.parse(escrito); x.uno[0].repos["o/base"] = sha("d"); x.uno[0].huella = huellaDe(x.uno[0]); return x; })());
  assert.match(comprobar()[1], /no se pudo comprobar: en .* no está el commit/);
  assert.deepEqual([reversionesDe("uno", "comun-nuevo", registro), reversionesDe("uno", "propio", registro).length], [[], 1], "el id nuevo no la usa, y los demás tramos siguen");
  // Ya publicada, no se puede cambiar ni borrar, tampoco junto con sus archivos. --publicadas lo nota sin los repos de contenido.
  writeFileSync(join(dir, "app/reversiones.json"), escrito);
  escribirPruebas(join(dir, "app/reversiones"), "uno", entrada);
  const publicada = commit("app"), cual = `reversiones/uno/${entrada.armado.slice(0, 10)}`, publicadas = (contra) => { const r = spawnSync(process.execPath, [new URL("reversion.mjs", import.meta.url).pathname, "--publicadas", "--contra", contra], { encoding: "utf8", env: { ...process.env, CAMINOS_JSON: join(dir, "no-hay.json"), REPO_DE_LA_APP: join(dir, "app"), REVERSIONES: registro } }); return [r.status, r.stdout + r.stderr]; };
  writeFileSync(registro, escrito);
  assert.deepEqual(publicadas(publicada), [0, `No falta ni cambió ninguna reversión publicada en ${publicada}.\n`]);
  assert.match(publicadas("no-existe")[1], /^error: .*no está no-existe/);
  // El corte movido en los dos lugares, con la huella hecha de nuevo: el validador no lo ve.
  const movida = structuredClone(entrada);
  movida.armado = "2026-12-20T18:00:00.000Z";
  movida.huella = huellaDe(movida);
  escribir("reversiones.json", { uno: [movida] });
  escribirPruebas(join(dir, "reversiones"), "uno", movida);
  assert.deepEqual([...erroresDeReversiones({ uno: [movida] }, Date.parse(D(31))), ...erroresDePruebas({ uno: [movida] }, join(dir, "reversiones"))], []);
  const [codigo, dice] = publicadas(publicada);
  assert.deepEqual([codigo, /la entrada del corte .* falta o cambió/.test(dice), dice.includes(`${cual}/apagado.json: ya se publicó`), dice.includes("prendido.json")], [1, true, true, false], dice);
  // Solo un archivo, y sin cambiar lo que mira el validador.
  writeFileSync(registro, escrito);
  escribirPruebas(join(dir, "reversiones"), "uno", { ...entrada, repos: { ...entrada.repos, "o/mas": sha("e") } });
  assert.match(publicadas(publicada)[1], /prendido\.json: ya se publicó, y acá falta o cambió/);
  // Una entrada nueva no molesta.
  escribirPruebas(join(dir, "reversiones"), "uno", entrada);
  escribir("reversiones.json", { ...JSON.parse(escrito), dos: [movida] });
  assert.equal(publicadas(publicada)[0], 0);
  escribir("reversiones.json", {});
  rmSync(join(dir, "reversiones"), { recursive: true });
  assert.match(comprobar(publicada)[1], /uno: la entrada del corte .* ya se publicó, y acá falta o cambió/);
  const borrada = publicadas(publicada)[1];
  assert.ok(/uno: la entrada del corte/.test(borrada) && ["prendido", "apagado"].every((x) => borrada.includes(`${cual}/${x}.json: ya se publicó`)), borrada);
  assert.equal(publicadas(apagada)[0], 0);
  assert.equal(comprobar(apagada)[0], 0, "antes de la primera, el registro no existía");
  assert.ok(plan);
  git("a", "reset", "-q", "--hard", repos["o/a"]);
  // Se prenden y se apagan de nuevo, y se saltea el primer ciclo.
  escribir("app/caminos.json", linea(true));
  commit("app");
  escribir("app/caminos.json", linea());
  escribir("publicado.json", { app: commit("app"), repos: despues, armado: "2026-12-22T10:00:00.000Z" });
  escribir("reversiones.json", {});
  const salteado = correr();
  assert.deepEqual([salteado.status, /se apagaron 2 veces/.test(salteado.stderr)], [0, true], salteado.stderr);
  escribir("publicado.json", { app: apagada, repos: despues, armado: "2026-12-20T10:00:00.000Z" });
  // Al revés, o con un commit que no está, no escribe nada.
  escribir("reversiones.json", {});
  escribir("antes.json", { app: apagada, repos, armado: "2026-12-19T10:00:00.000Z" });
  assert.match(correr().stderr, /no tenía prendidos/);
  escribir("antes.json", { app, repos: { ...repos, "o/base": sha("d") }, armado: "2026-12-19T10:00:00.000Z" });
  assert.match(correr().stderr, /no está el commit/);
  assert.equal(readFileSync(registro, "utf8"), "{}");
});

test("el validador de la app corta con un registro mal escrito o sin sus pruebas, y avisa si nombra lo que ya no está", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-reversion-")), archivo = join(dir, "reversiones.json"), tools = dirname(new URL(import.meta.url).pathname);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const valida = (x) => { writeFileSync(archivo, JSON.stringify(x)); const r = spawnSync(process.execPath, [join(tools, "validar.mjs"), join(tools, "ejemplo")], { encoding: "utf8", env: { ...process.env, BASES: join(tools, "ejemplo-base"), CAPSULAS: "", ATAJOS: "", WIKIPEDIA: "no", REVERSIONES: archivo } }); return [r.status, r.stderr]; };
  const de = (tramos) => conReversion({}, "ejemplo", sitios(D(19), CORTE, { tramos })), una = de({ contar: TRAMOS.suelto }), [sinPruebas, dice] = valida(una);
  assert.deepEqual([sinPruebas, /error: .*faltan sus dos version\.json/.test(dice)], [1, true], dice);
  escribirPruebas(join(dir, "reversiones"), "ejemplo", una.ejemplo[0]);
  const bien = valida(una);
  assert.deepEqual([bien[0], /reversiones/.test(bien[1])], [0, false], bien[1]);
  const cambiada = structuredClone(una);
  cambiada.ejemplo[0].armado = D(21);
  for (const [x, codigo, dice] of [[cambiada, 1, /error: .*cambió después de escribirse/], [{}, 1, /error: .*falta su entrada/], [de({ "no-esta": TRAMOS.suelto }), 0, /aviso: .*no-esta ya no está en el plan del camino/]]) {
    const [suyo, texto] = valida(x);
    assert.equal(suyo, codigo, texto);
    assert.match(texto, dice);
  }
});
