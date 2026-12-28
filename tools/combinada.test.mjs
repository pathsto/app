// El aprobado combinado: aprobar una evaluación que cubre una parte y terminar las demás clases (site/src/lib/combinada.ts,
// docs/evaluacion.md). Se conserva al ampliar la evaluación, y no aprueba la ampliada.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claveCombinada, claveEsencial, combinadaLocal, combinadaQueVale, enSuspenso, guardarCombinada, juntarCombinada, leerCombinada, textoCombinada, tramoAprobado } from "../site/src/lib/combinada.ts";
import { avanceDeCarrera } from "../site/src/lib/avance.ts";
import { esDelAvance, juntar } from "../site/src/lib/llevar.ts";
import { crearTraductor } from "../site/src/lib/traductor.ts";
import { programaDe, programasHistoricos } from "./programa-historico.mjs";

const guardado = new Map();
beforeEach(() => {
  guardado.clear();
  globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => void guardado.set(k, v) };
});
afterEach(() => { delete globalThis.localStorage; });

const DIA = (n) => `2026-12-${String(n).padStart(2, "0")}T12:00:00.000Z`;
const hasta = (n, desde = 1) => Array.from({ length: n - desde + 1 }, (_, i) => desde + i);
const CAMBIO = DIA(20), PASOS = ["leer", "hacer"], id = (n) => `sa/${String(n).padStart(2, "0")}`;
const regla = (clases) => ({ verdaderoFalso: true, pares: [], criterios: [], esenciales: [], ...(clases ? { clases } : {}) });
/** Un tramo de 15 clases, con la evaluación para esas. mas: otras cosas del plan. */
const tramo = (clases, mas = {}) => ({ id: "sa", titulo: "SA", paso: 1, requiere: [], href: "/", ambito: "c", clasesEnPrograma: 15, clases: hasta(15).map((n) => ({ id: id(n), numero: n, pasos: 2 })), evaluacion: regla(clases), ...mas });
const HISTORIA = { anteriores: [{ hasta: CAMBIO, evaluadas: hasta(7), clases: Object.fromEntries(hasta(15, 8).map((n) => [n, PASOS])) }] };
const clase = (fecha, pasos = PASOS) => ({ completos: pasos, fechas: fecha ? Object.fromEntries(pasos.map((p) => [p, fecha])) : {} });
/** Un navegador: las clases hechas (número → lo guardado) y lo de la evaluación. */
const quien = (hechas, aprobadas = [{ fecha: DIA(5), clases: hasta(7) }]) => ({ hechas, datos: { verdaderoFalso: false, intentos: [], desafios: [], aprobadas } });
const con = (ns, fecha) => Object.fromEntries(ns.map((n) => [n, clase(fecha)]));
const leer = (q) => (_, c) => q.hechas[Number(c.split("/")[1])] ?? null;
const entrar = (q, m, camino = "a") => guardarCombinada(camino, m, leer(q), q.datos);
/** Cómo queda el tramo y el que lo pide. */
const ver = (q, m, camino = "a") => {
  const otro = { id: "otro", titulo: "Otro", paso: 2, requiere: ["sa"], href: "/", ambito: "c", clasesEnPrograma: 1, clases: [{ id: "otro/01", numero: 1, pasos: 1 }] };
  const a = avanceDeCarrera([m, otro], (_, c) => (c.startsWith("sa/") ? (leer(q)(_, c)?.completos.length ?? 0) : 0), (_, x) => (x === "sa" ? q.datos : undefined), false, undefined, (x) => combinadaLocal(camino, x));
  return { ...a.get("sa"), habilita: a.get("otro").estado === "disponible" };
};
const textos = (i) => crearTraductor(i, JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")));
const HASTA_7 = hasta(7), RESTO = hasta(15, 8), COMPLETO = () => quien(con(RESTO, DIA(9)));

test("al cumplir la regla completa queda guardado, con la fecha de lo último", () => {
  entrar(quien(con(hasta(14, 8), DIA(9))), tramo(HASTA_7));
  entrar(quien(con(RESTO, DIA(9)), []), tramo(HASTA_7));
  assert.equal(guardado.size, 0, "le falta una clase, o la evaluación");
  entrar(COMPLETO(), tramo(HASTA_7));
  const marca = { fecha: DIA(9), evaluadas: HASTA_7, terminadas: RESTO };
  assert.deepEqual(combinadaLocal("a", "sa"), [marca]);
  entrar(quien(con(RESTO, DIA(11))), tramo(HASTA_7));
  assert.deepEqual(combinadaLocal("a", "sa"), [marca], "una guardada no se toca");
  assert.deepEqual([ver(COMPLETO(), tramo(HASTA_7)).estado, ver(COMPLETO(), tramo(HASTA_7)).combinada], ["aprobada", undefined], "con lo de hoy alcanza");
});

test("las de profundizar no se piden ni se nombran, y una sin publicar lo frena", () => {
  const niveles = { profundizar: [3, 15], conNiveles: true };
  entrar(quien(con(hasta(14, 8), DIA(9))), tramo(HASTA_7, niveles));
  // La 3 está dentro de lo que cubre la evaluación, pero con los niveles prendidos no se preguntó por ella.
  const SIN_LA_3 = HASTA_7.filter((n) => n !== 3), marca = { fecha: DIA(9), evaluadas: SIN_LA_3, terminadas: hasta(14, 8), optativas: [3, 15], cubria: HASTA_7 };
  assert.deepEqual(combinadaLocal("a", "sa"), [marca]);
  assert.ok(!guardado.has(claveCombinada("a", "sa")), "en la otra clave una pestaña vieja le sacaría lo que no conoce");
  const q = quien(con(hasta(14, 8), DIA(9)));
  assert.deepEqual([ver(q, tramo(HASTA_7, niveles)).estado, combinadaQueVale(tramo(HASTA_7, niveles), [marca])], ["aprobada", undefined], "con lo de hoy alcanza");
  assert.deepEqual([ver(q, tramo(HASTA_7)).estado, ver(q, tramo(HASTA_7)).evaluadas?.clases], ["aprobada", SIN_LA_3], "al apagar");
  // Se amplía la evaluación, con los niveles prendidos y sin ellos: la conserva, y no dice que se evaluó la 3. Una de después, no.
  for (const mas of [niveles, {}]) {
    const m = tramo(hasta(10), { ...mas, ...HISTORIA }), a = ver(q, m);
    assert.deepEqual([a.estado, a.combinada?.evaluadas, a.combinada?.terminadas], ["aprobada", SIN_LA_3, hasta(14, 8)]);
    assert.equal(combinadaQueVale(m, [{ ...marca, fecha: DIA(21) }]), undefined);
  }
  // Sin la marca se recupera igual, si la prueba dice que no preguntó por la 3.
  guardado.clear();
  const midio = { niveles: true, clases: SIN_LA_3, criterios: { "vf-a": 1 } }, sinMarca = quien(con(RESTO, DIA(9)), [{ fecha: DIA(5), clases: HASTA_7, prueba: { fecha: DIA(5), midio } }]);
  entrar(sinMarca, tramo(hasta(10), { ...niveles, ...HISTORIA }));
  assert.deepEqual(combinadaLocal("a", "sa").map((x) => [x.evaluadas, x.optativas, x.cubria]), [[SIN_LA_3, [3], HASTA_7]]);
  assert.equal(ver(sinMarca, tramo(hasta(10), { ...niveles, ...HISTORIA })).estado, "aprobada");
  guardado.clear();
  const sinLa15 = tramo(HASTA_7);
  sinLa15.clases.pop();
  entrar(COMPLETO(), sinLa15);
  // Si las sin publicar son de las que cubre la evaluación, no frenan.
  entrar(COMPLETO(), { ...tramo(hasta(15)), clases: tramo().clases });
  assert.equal(guardado.size, 0);
  const sinLa7 = tramo(HASTA_7);
  sinLa7.clases.splice(6, 1);
  entrar(COMPLETO(), sinLa7);
  assert.equal(combinadaLocal("a", "sa").length, 1);
});

for (const [dice, nuevas, ahora] of [["de 7 a 10", hasta(10), hasta(10)], ["de 7 a 15", hasta(15), hasta(15)], ["al tramo entero, sin clases", undefined, hasta(15)]]) {
  test(`la evaluación se amplía ${dice}: conserva el tramo y lo que habilita, y no aprueba la nueva`, () => {
    const q = COMPLETO(), despues = tramo(nuevas);
    assert.deepEqual([ver(q, despues).estado, ver(q, despues).habilita], ["en-curso", false], "sin la marca ni la historia, no");
    entrar(q, tramo(HASTA_7));
    for (const m of [despues, { ...despues, ...HISTORIA }]) {
      const a = ver(q, m);
      assert.deepEqual([a.estado, a.habilita, a.combinada, a.evaluadas], ["aprobada", true, { evaluadas: HASTA_7, terminadas: RESTO, ahora, fecha: DIA(9) }, { clases: HASTA_7, corregida: false }]);
      assert.deepEqual([a.tramo, a.clasesHechas], [undefined, 8], "no da por hecha ninguna clase de más");
      entrar(q, m);
      assert.equal(combinadaLocal("a", "sa").length, 1, "no guarda otra");
    }
    assert.equal(q.datos.aprobadas.length, 1, "la evaluación nueva sigue sin aprobar");
    assert.equal(ver(q, despues, "b").estado, "en-curso", "el otro camino no la gana");
    // Al aprobar la nueva, se muestra esa.
    const nueva = quien(q.hechas, [...q.datos.aprobadas, { fecha: DIA(25), ...(nuevas ? { clases: nuevas } : {}) }]);
    assert.deepEqual([ver(nueva, despues).estado, ver(nueva, despues).combinada], ["aprobada", undefined]);
  });
}

test("una primera visita tardía: se recupera solo si todo es de antes del cambio", () => {
  const m = { ...tramo(hasta(15)), ...HISTORIA }, queda = (q) => { guardado.clear(); entrar(q, m); return [combinadaLocal("a", "sa"), ver(q, m).estado]; };
  assert.deepEqual(queda(COMPLETO()), [[{ fecha: DIA(9), evaluadas: HASTA_7, terminadas: RESTO }], "aprobada"]);
  const no = {
    "faltaba una clase": quien(con(hasta(14, 8), DIA(9))),
    "terminó una después": quien({ ...con(RESTO, DIA(9)), 15: clase(DIA(21)) }),
    "justo en el momento del cambio": quien({ ...con(RESTO, DIA(9)), 15: clase(CAMBIO) }),
    "un paso sin fecha": quien({ ...con(RESTO, DIA(9)), 15: { completos: PASOS, fechas: { leer: DIA(9) } } }),
    "le faltaba un paso": quien({ ...con(RESTO, DIA(9)), 15: clase(DIA(9), ["leer"]) }),
    "un paso que no era de esos": quien({ ...con(RESTO, DIA(9)), 15: clase(DIA(9), ["leer", "otro"]) }),
    "aprobó la evaluación después": quien(con(RESTO, DIA(9)), [{ fecha: DIA(21), clases: HASTA_7 }]),
    "no la aprobó": quien(con(RESTO, DIA(9)), []),
    "no se sabe qué cubría la que aprobó": quien(con(RESTO, DIA(9)), [{ fecha: DIA(5), clases: HASTA_7, sinCubre: true }]),
    "aprobó una de menos clases": quien(con(RESTO, DIA(9)), [{ fecha: DIA(5), clases: hasta(6) }]),
  };
  for (const [dice, q] of Object.entries(no)) assert.deepEqual(queda(q), [[], "en-curso"], dice);
});

test("una pestaña vieja que termina después del cambio no aprueba", () => {
  const vieja = quien({ ...con(RESTO, DIA(9)), 15: clase(DIA(21)) });
  entrar(vieja, tramo(HASTA_7));
  assert.equal(combinadaLocal("a", "sa")[0].fecha, DIA(21), "la guarda, porque no sabe del cambio");
  assert.equal(ver(vieja, { ...tramo(hasta(15)), ...HISTORIA }).estado, "en-curso");
  // La que vale es la de quien ya había cumplido, aunque llegue después de otro dispositivo.
  guardado.set(claveCombinada("a", "sa"), JSON.stringify({ marcas: juntarCombinada(combinadaLocal("a", "sa"), [{ fecha: DIA(9), evaluadas: HASTA_7, terminadas: RESTO }]) }));
  assert.equal(ver(vieja, { ...tramo(hasta(15)), ...HISTORIA }).estado, "aprobada");
});

test("dos ampliaciones: de 7 a 10 y de 10 a 15", () => {
  const dos = { anteriores: [...HISTORIA.anteriores, { hasta: DIA(24), evaluadas: hasta(10), clases: Object.fromEntries(hasta(15, 11).map((n) => [n, PASOS])) }] };
  const q = quien(con(RESTO, DIA(9)), [{ fecha: DIA(5), clases: HASTA_7 }, { fecha: DIA(22), clases: hasta(10) }]);
  entrar(q, { ...tramo(hasta(15)), ...dos });
  assert.deepEqual(combinadaLocal("a", "sa").map((m) => [m.fecha, m.evaluadas.length, m.terminadas.length]), [[DIA(22), 10, 5], [DIA(9), 7, 8]]);
  assert.deepEqual(ver(q, { ...tramo(hasta(15)), ...dos }).combinada, { evaluadas: hasta(10), terminadas: hasta(15, 11), ahora: hasta(15), fecha: DIA(22) }, "dice la que más cubría");
});

test("viaja con la llave: dos dispositivos que se juntan después del cambio", () => {
  const clave = claveCombinada("a", "sa"), marca = (dia, terminadas = RESTO) => ({ fecha: DIA(dia), evaluadas: HASTA_7, terminadas });
  assert.ok(esDelAvance(clave));
  const j = (a, b) => JSON.parse(juntar({ [clave]: JSON.stringify({ marcas: a }) }, { [clave]: JSON.stringify({ marcas: b }) }).avance[clave]).marcas;
  assert.deepEqual(j([marca(21)], [marca(9)]), [marca(9)]);
  assert.deepEqual(j([marca(9)], [marca(9, [8])]), j([marca(9, [8])], [marca(9)]));
  // En uno aprobó la evaluación y en el otro terminó las clases: ninguno de los dos podía saberlo.
  const m = { ...tramo(hasta(15)), ...HISTORIA }, uno = quien({}), otro = quien(con(RESTO, DIA(9)), []);
  for (const q of [uno, otro]) entrar(q, m);
  assert.equal(guardado.size, 0);
  const juntos = quien(otro.hechas, uno.datos.aprobadas);
  entrar(juntos, m);
  assert.equal(ver(juntos, m).estado, "aprobada");
});

test("lo mal formado no aprueba nada", () => {
  const bien = { fecha: DIA(9), evaluadas: [1], terminadas: [2] };
  assert.deepEqual(leerCombinada({ marcas: [bien, { ...bien, evaluadas: [] }, { ...bien, terminadas: undefined }, { ...bien, terminadas: ["2"] }, { ...bien, fecha: "x" }, null, 5] }), [bien]);
  for (const x of [null, 5, "x", {}, { marcas: 1 }]) assert.deepEqual(leerCombinada(x), []);
});

test("el texto dice las clases, seguidas o no, en los dos idiomas", () => {
  const t = textos;
  const dice = (i, terminadas, ahora) => textoCombinada(t(i), { evaluadas: HASTA_7, terminadas, ahora });
  assert.equal(dice("es", RESTO, hasta(15)), "Terminaste las clases 8 a 15, que esa evaluación no incluía. Después se amplió y ahora cubre las clases 1 a 15: hacer la nueva es opcional para vos, y si no la aprobás no perdés lo que ya tenés.");
  assert.equal(dice("en", RESTO, hasta(15)), "You finished classes 8 to 15, which that assessment did not include. It was expanded later and now covers classes 1 to 15: taking the new one is optional for you, and if you don’t pass it, you keep what you already have.");
  assert.match(dice("es", [8], hasta(8)), /^Terminaste la clase 8, que esa evaluación no incluía\. Después se amplió y ahora cubre las clases 1 a 8:/);
  assert.match(dice("en", [8], hasta(8)), /^You finished class 8, which that assessment did not include\./);
  assert.match(dice("es", [8, 9, 10, 13], [1, 2, 9]), /^Terminaste las clases 8 a 10 y 13, .* cubre las clases 1, 2 y 9:/);
  assert.equal(dice("es", [8], HASTA_7), "Terminaste la clase 8, que esa evaluación no incluía.", "si no se amplió, no lo dice");
  assert.match(dice("en", [8, 9, 12, 13, 14], hasta(10)), /^You finished classes 8, 9,? and 12 to 14, /);
});

test("el registro de lo que se pedía sale del contenido de antes", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-programa-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const armar = (evaluacion, clases) => {
    writeFileSync(join(dir, "tramo.json"), JSON.stringify({ evaluacion: { ...evaluacion, lista_posiciones: { sin_version: "1", versiones: ["1", "2"].map((version) => ({ version, ...(evaluacion.clases ? { clases: evaluacion.clases } : {}) })) } }, clases: clases.map((c) => ({ carpeta: `0${c.numero}-x`, ...c })) }));
    for (const { numero } of clases) { mkdirSync(join(dir, "clases", `0${numero}-x`), { recursive: true }); writeFileSync(join(dir, "clases", `0${numero}-x`, "clase.json"), JSON.stringify({ pasos: PASOS.map((p) => ({ id: p })) })); }
  };
  armar({ clases: [2, 1] }, [{ numero: 1 }, { numero: 2 }, { numero: 3 }, { numero: 4, nivel: "profundizar" }]);
  assert.deepEqual(programaDe(dir, CAMBIO, false, "c"), { de: "2", a: "3", ambito: "c", hasta: CAMBIO, evaluadas: [1, 2], clases: { 3: PASOS, 4: PASOS } });
  assert.deepEqual(programaDe(dir, CAMBIO, true).clases, { 3: PASOS }, "con los niveles prendidos, sin las de profundizar");
  assert.throws(() => programaDe(dir, "2026-12-20"), /fecha con hora/);
  armar({ clases: [1] }, [{ numero: 1 }, { numero: 2, nivel: "profundizar" }]);
  assert.deepEqual(programaDe(dir, CAMBIO, true).clases, {}, "con la evaluación alcanzaba");
  armar({ clases: [1] }, [{ numero: 1 }, { numero: 2, carpeta: undefined }]);
  assert.deepEqual(programaDe(dir, CAMBIO).clases, { 2: [] }, "una sin publicar va vacía: con eso no se recupera ninguna marca");
  // Alguien que las tiene todas de antes del cambio, y un tramo que ya se amplió.
  const q = quien({ 2: clase(DIA(4)) }, [{ fecha: DIA(3), clases: [1] }]), registro = programaDe(dir, CAMBIO);
  for (const [clases, n] of [[{ 2: PASOS }, 1], [registro.clases, 0]]) {
    guardado.clear();
    entrar(q, tramo([1, 2], { anteriores: [{ ...registro, clases }] }));
    assert.equal(combinadaLocal("a", "sa").length, n);
  }
  armar({}, [{ numero: 1 }]);
  assert.throws(() => programaDe(dir, CAMBIO), /no cubría solo algunas/);
  assert.equal(programasHistoricos("ciberseguridad", "toString"), undefined);
  const archivo = join(dir, "h.json");
  writeFileSync(archivo, JSON.stringify({ "a/sa": HISTORIA.anteriores }));
  assert.deepEqual(programasHistoricos("a", "sa", archivo), HISTORIA.anteriores);
});

// --- Mientras no se sabe cuándo salió publicada la ampliación (fecha provisoria).
const SEGURA = DIA(18), conFecha = (mas) => ({ anteriores: [{ ...HISTORIA.anteriores[0], ...mas }] });
const PROVISORIA = conFecha({ hasta: SEGURA, provisoria: true }), EFECTIVA = conFecha({ hasta: CAMBIO });
/** Entra a la página y dice cómo queda: lo guardado, el estado y si está en suspenso. */
const pasaPor = (q, m, camino = "a") => { entrar(q, m, camino); return [combinadaLocal(camino, "sa").map((x) => x.fecha), ver(q, m, camino).estado, enSuspenso(m, combinadaLocal(camino, "sa"), leer(q), q.datos)]; };
/** Terminó la última clase ese día. */
const terminaEl = (dia) => quien({ ...con(RESTO, DIA(9)), 15: clase(dia) });

test("los cuatro momentos: antes de ampliar, en suspenso, con la fecha efectiva y con sincronización tardía", () => {
  const vieja = tramo(HASTA_7), nueva = tramo(hasta(15));
  for (const [dice, dia, seguro, vale] of [["cumplió antes de la provisoria", DIA(9), true, true], ["entre la provisoria y el cambio", DIA(19), false, true], ["después del cambio, en una pestaña vieja", DIA(21), false, false]]) {
    for (const marca of [true, false]) {
      guardado.clear();
      const q = terminaEl(dia), que = `${dice}, ${marca ? "con" : "sin"} la marca`;
      // 1. Antes: la provisoria no cambia el programa vigente.
      if (marca) assert.deepEqual(pasaPor(q, { ...vieja, ...PROVISORIA }), [[dia], "aprobada", false], que);
      const evidencia = JSON.stringify(q);
      // 2. Ampliada, sin saber cuándo: queda en suspenso solo lo incierto.
      assert.deepEqual(pasaPor(q, { ...nueva, ...PROVISORIA }), [marca || seguro ? [dia] : [], seguro ? "aprobada" : "en-curso", !seguro], que);
      // 3. Con la efectiva desaparece, para un lado o para el otro.
      assert.deepEqual(pasaPor(q, { ...nueva, ...EFECTIVA }), [marca || vale ? [dia] : [], vale ? "aprobada" : "en-curso", false], que);
      assert.equal(JSON.stringify(q), evidencia, "no se toca lo hecho");
      // 4. Entra por primera vez recién ahora, desde otro dispositivo.
      guardado.clear();
      assert.deepEqual(pasaPor(q, { ...nueva, ...EFECTIVA }), [vale ? [dia] : [], vale ? "aprobada" : "en-curso", false], que);
    }
  }
});

test("los bordes: justo en la fecha provisoria queda en suspenso, y justo en la efectiva es de después", () => {
  const nueva = tramo(hasta(15)), un = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString();
  const queda = (dia, m) => { guardado.clear(); return pasaPor(terminaEl(dia), { ...nueva, ...m }).slice(1); };
  assert.deepEqual([queda(un(SEGURA, -1), PROVISORIA), queda(SEGURA, PROVISORIA)], [["aprobada", false], ["en-curso", true]]);
  assert.deepEqual([queda(un(CAMBIO, -1), EFECTIVA), queda(CAMBIO, EFECTIVA)], [["aprobada", false], ["en-curso", false]]);
});

test("en suspenso está solo quien cumplió todo lo que se pedía, y no tiene el tramo aprobado de otra forma", () => {
  const m = { ...tramo(hasta(15)), ...PROVISORIA }, esta = (q) => { guardado.clear(); return pasaPor(q, m)[2]; };
  const hechas = { ...con(RESTO, DIA(9)), 15: clase(DIA(19)) };
  assert.equal(esta(quien(hechas)), true);
  assert.equal(esta(quien(con(RESTO, DIA(9)), [{ fecha: DIA(19), clases: HASTA_7 }])), true, "lo último fue la evaluación");
  const no = {
    "faltaba una clase": quien(con(hasta(14, 8), DIA(19))),
    "faltaba un paso": quien({ ...hechas, 14: clase(DIA(19), ["leer"]) }),
    "un paso sin fecha, que después no se podría confirmar": quien({ ...hechas, 14: { completos: PASOS, fechas: { leer: DIA(19) } } }),
    "no aprobó la evaluación": quien(hechas, []),
    "no se sabe qué cubría": quien(hechas, [{ fecha: DIA(5), clases: HASTA_7, sinCubre: true }]),
    "ya aprobó la de hoy": quien(hechas, [{ fecha: DIA(5), clases: HASTA_7 }, { fecha: DIA(21), clases: hasta(15) }]),
  };
  for (const [dice, q] of Object.entries(no)) assert.equal(esta(q), false, dice);
  // Todavía sin ampliar, o si la de hoy no cubre más que la que aprobó, no hay nada incierto.
  for (const clases of [HASTA_7, hasta(5)]) assert.equal(enSuspenso({ ...tramo(clases), ...PROVISORIA }, [], leer(quien(hechas)), quien(hechas).datos), false);
  // También la marca de quien ya no tiene lo demás, o de quien no se sabe qué clases evaluó. Volver a la evaluación de antes no deja nada incierto.
  const sola = [{ fecha: DIA(19), evaluadas: HASTA_7, terminadas: RESTO, sinCubre: true }], nadie = quien({}, []);
  assert.deepEqual([hasta(15), HASTA_7].map((clases) => enSuspenso({ ...tramo(clases), ...PROVISORIA }, sola, leer(nadie), nadie.datos)), [true, false]);
  // Una marca de antes vale, aunque haya otra de después.
  guardado.set(claveCombinada("a", "sa"), JSON.stringify({ marcas: [{ fecha: DIA(9), evaluadas: HASTA_7, terminadas: RESTO }, { fecha: DIA(19), evaluadas: HASTA_7, terminadas: RESTO, sinCubre: true }] }));
  assert.equal(ver(quien(hechas), m).estado, "aprobada");
});

test("en suspenso: dos caminos, dos dispositivos, un respaldo importado y volver atrás", () => {
  const nueva = tramo(hasta(15)), q = terminaEl(DIA(19));
  // Cada camino tiene su fecha: en uno ya se sabe y en el otro no.
  assert.deepEqual([pasaPor(q, { ...nueva, ...EFECTIVA }, "a").slice(1), pasaPor(q, { ...nueva, ...PROVISORIA }, "b").slice(1)], [["aprobada", false], ["en-curso", true]]);
  // Al juntar dos dispositivos, o importar un respaldo, la marca más vieja resuelve lo incierto sin esperar la fecha.
  const clave = claveCombinada("b", "sa"), marca = (dia) => JSON.stringify({ marcas: [{ fecha: dia, evaluadas: HASTA_7, terminadas: RESTO }] });
  for (const [aca, viene] of [[DIA(19), DIA(9)], [DIA(9), DIA(19)]]) {
    guardado.set(clave, juntar({ [clave]: marca(aca) }, { [clave]: marca(viene) }).avance[clave]);
    assert.deepEqual(pasaPor(q, { ...nueva, ...PROVISORIA }, "b"), [[DIA(9)], "aprobada", false]);
  }
  // En uno aprobó y en el otro terminó, los dos en el intervalo: recién juntos queda en suspenso.
  guardado.clear();
  const uno = quien({}, [{ fecha: DIA(19), clases: HASTA_7 }]), otro = quien(con(RESTO, DIA(19)), []), m = { ...nueva, ...PROVISORIA };
  assert.deepEqual([pasaPor(uno, m)[2], pasaPor(otro, m)[2], pasaPor(quien(otro.hechas, uno.datos.aprobadas), m)[2]], [false, false, true]);
  // Si se vuelve a la evaluación de antes, vale lo que hizo y no queda nada en suspenso, con cualquiera de las dos fechas.
  for (const fecha of [PROVISORIA, EFECTIVA]) { guardado.clear(); assert.deepEqual(pasaPor(terminaEl(DIA(21)), { ...tramo(HASTA_7), ...fecha }).slice(1), ["aprobada", false]); }
});

// Un tramo al que además se le sumó la clase 16.
const con16 = (clases, mas = {}) => ({ ...tramo(clases, mas), clasesEnPrograma: 16, clases: hasta(16).map((n) => ({ id: id(n), numero: n, pasos: 2 })) });

test("si faltaba una clase que se había sumado antes de ampliar, la marca de antes no vale", () => {
  const q = COMPLETO(), pedia = (ns) => ({ anteriores: [{ hasta: CAMBIO, evaluadas: HASTA_7, clases: Object.fromEntries(ns.map((n) => [n, PASOS])) }] });
  entrar(q, tramo(HASTA_7));
  assert.equal(ver(q, con16(HASTA_7)).estado, "en-curso", "la evaluación es la misma y falta la 16");
  for (const ahora of [hasta(10), hasta(16)]) {
    assert.equal(ver(q, con16(ahora, pedia(hasta(16, 8)))).estado, "en-curso", "al ampliar no la recupera");
    assert.equal(ver(q, con16(ahora, pedia(RESTO))).estado, "aprobada", "la 16 llegó junto con el cambio");
  }
  assert.equal(ver(q, tramo(hasta(10), pedia(hasta(14, 8)))).estado, "aprobada", "terminó una más de las que se pedían");
});

test("aprobar la evaluación nueva no saca el tramo que se conservaba", () => {
  const q = COMPLETO();
  entrar(q, tramo(HASTA_7));
  const nueva = quien(q.hechas, [...q.datos.aprobadas, { fecha: DIA(25), clases: hasta(10) }]), a = ver(nueva, con16(hasta(10), HISTORIA));
  assert.deepEqual([a.estado, a.habilita, a.evaluadas, a.combinada], ["aprobada", true, { clases: hasta(10), corregida: false }, undefined]);
  // Sin la marca, le falta la 16.
  guardado.clear();
  assert.equal(ver(nueva, con16(hasta(10))).estado, "en-curso");
});

test("si con otro dispositivo se ve que cumplió antes, la marca toma esa fecha", () => {
  const marcaCon = (dia) => entrar(quien(con(RESTO, DIA(9)), [{ fecha: DIA(dia), clases: HASTA_7 }]), tramo(HASTA_7)), m = { ...tramo(hasta(15)), ...HISTORIA };
  marcaCon(21);
  assert.equal(combinadaLocal("a", "sa")[0].fecha, DIA(21));
  assert.equal(ver(COMPLETO(), m).estado, "en-curso");
  entrar(COMPLETO(), m);
  assert.deepEqual(combinadaLocal("a", "sa").map((x) => x.fecha), [DIA(9)]);
  assert.equal(ver(COMPLETO(), m).estado, "aprobada");
  marcaCon(21);
  assert.equal(combinadaLocal("a", "sa")[0].fecha, DIA(9), "una más nueva no la cambia");
});

test("si afuera quedaban solo clases para profundizar, alcanzaba con la evaluación", () => {
  const niveles = { profundizar: RESTO, conNiveles: true }, q = quien({}), anteriores = [{ hasta: CAMBIO, evaluadas: HASTA_7, clases: {} }];
  assert.equal(ver(q, tramo(HASTA_7, niveles)).estado, "aprobada");
  entrar(q, tramo(HASTA_7, niveles));
  assert.deepEqual(combinadaLocal("a", "sa"), [{ fecha: DIA(5), evaluadas: HASTA_7, terminadas: [] }, { fecha: DIA(5), evaluadas: HASTA_7, terminadas: [], optativas: RESTO }]);
  assert.equal(ver(q, tramo(hasta(10), { ...niveles, anteriores })).estado, "aprobada");
  guardado.clear();
  entrar(q, tramo(hasta(10), { ...niveles, anteriores }));
  assert.equal(ver(q, tramo(hasta(10), { ...niveles, anteriores })).estado, "aprobada", "y se recupera");
  const t = textos("es");
  assert.match(textoCombinada(t, { evaluadas: HASTA_7, terminadas: [], ahora: hasta(10) }), /^Después se amplió y ahora cubre las clases 1 a 10:/);
});

test("si no está comprobado qué se evaluó, conserva el tramo y no lo dice", () => {
  const dias = (dia) => ({ fecha: DIA(dia), casillas: {}, confianza: [] });
  for (const aprobadas of [[{ fecha: DIA(5), clases: HASTA_7, sinCubre: true }], [{ fecha: DIA(5), clases: hasta(5) }]]) {
    guardado.clear();
    const q = quien(con(RESTO, DIA(9)), aprobadas);
    Object.assign(q.datos, { verdaderoFalso: true, verdaderoFalsoFecha: DIA(4), intentos: [dias(4)] });
    entrar(q, tramo(HASTA_7));
    assert.deepEqual(combinadaLocal("a", "sa"), [{ fecha: DIA(9), evaluadas: HASTA_7, terminadas: RESTO, sinCubre: true }]);
    q.datos.verdaderoFalso = false;
    const a = ver(q, tramo(hasta(10)));
    assert.deepEqual([a.estado, a.evaluadas, a.aprobadaAntes], ["aprobada", { clases: [], corregida: false }, DIA(9)]);
  }
});

test("con la aprobación del tramo entero no se guarda que se evaluaron las clases de hoy", () => {
  const q = quien(con(RESTO, DIA(9)), [{ fecha: DIA(5) }]);
  entrar(q, tramo(HASTA_7));
  assert.deepEqual([combinadaLocal("a", "sa"), ver(q, tramo(HASTA_7)).estado], [[], "aprobada"]);
});

test("si la regla de hoy se cumple con intentos que cubrían menos, dice solo lo que se evaluó", () => {
  // Fuera de las evaluaciones históricas, esos intentos cuentan para la ampliada: el tramo queda aprobado sin comprobar las clases nuevas.
  const q = COMPLETO();
  entrar(q, tramo(HASTA_7));
  for (const [ahora, m] of [[hasta(10), con16(hasta(10), HISTORIA)], [hasta(10), tramo(hasta(10), HISTORIA)], [hasta(15), tramo(hasta(15), HISTORIA)]]) {
    const dudosa = quien(q.hechas, [...q.datos.aprobadas, { fecha: DIA(5), clases: ahora, sinCubre: true }]), a = ver(dudosa, m);
    assert.deepEqual([a.estado, a.evaluadas, a.combinada?.ahora, a.aprobadaAntes], ["aprobada", { clases: HASTA_7, corregida: false }, ahora, undefined]);
    Object.assign(dudosa.datos, { aprobadas: q.datos.aprobadas, verdaderoFalso: true, verdaderoFalsoFecha: DIA(4) });
    assert.deepEqual(ver(dudosa, m).evaluadas, { clases: HASTA_7, corregida: false }, "sin la marca de la evaluación");
  }
});

test("de dos marcas del mismo tramo, se muestra la que dice qué se evaluó", () => {
  const una = { fecha: DIA(9), evaluadas: HASTA_7, terminadas: RESTO };
  for (const marcas of [[{ ...una, fecha: DIA(8), sinCubre: true }, una], [una, { ...una, fecha: DIA(8), sinCubre: true }]]) {
    guardado.set(claveCombinada("a", "sa"), JSON.stringify({ marcas }));
    assert.deepEqual(ver(COMPLETO(), tramo(hasta(10))).evaluadas.clases, HASTA_7);
  }
});

test("la fecha es la del último paso; si falta alguna, la de hoy", () => {
  const q = COMPLETO();
  q.hechas[12] = { completos: PASOS, fechas: { leer: DIA(8), hacer: DIA(12) } };
  entrar(q, tramo(HASTA_7));
  assert.equal(combinadaLocal("a", "sa")[0].fecha, DIA(12));
  guardado.clear();
  const antes = Date.now();
  entrar(quien({ ...con(RESTO, DIA(9)), 12: clase() }), tramo(HASTA_7));
  assert.ok(Date.parse(combinadaLocal("a", "sa")[0].fecha) >= antes);
});

test("cuándo no se usa: justo en el cambio, con otra aprobación que ya conserva, o con una histórica", () => {
  const m = { ...tramo(hasta(10)), ...HISTORIA }, poner = (fecha) => guardado.set(claveCombinada("a", "sa"), JSON.stringify({ marcas: [{ fecha, evaluadas: HASTA_7, terminadas: RESTO }] }));
  poner(CAMBIO);
  assert.equal(ver(COMPLETO(), m).estado, "en-curso");
  poner(DIA(9));
  const historica = quien(con(RESTO, DIA(9)), [{ fecha: DIA(5), clases: HASTA_7, historica: true }]), a = ver(historica, m);
  assert.deepEqual([a.estado, a.combinada, a.evaluadas.corregida], ["aprobada", undefined, true]);
  assert.equal(ver(quien({}, [{ fecha: DIA(5) }]), m).combinada, undefined, "aprobó el tramo entero");
  guardado.clear();
  entrar(historica, tramo(HASTA_7));
  entrar(historica, m);
  assert.equal(guardado.size, 0, "la histórica no guarda otra ni sirve para recuperar");
  // Una clase que no tenía pasos no se puede comprobar.
  entrar(COMPLETO(), { ...tramo(hasta(15)), anteriores: [{ ...HISTORIA.anteriores[0], clases: { ...HISTORIA.anteriores[0].clases, 15: [] } }] });
  assert.equal(guardado.size, 0);
  // Lo que cubre hoy, sin clases, es el tramo entero con las de profundizar.
  poner(DIA(9));
  const sin15 = tramo(undefined, { profundizar: [15], conNiveles: true });
  sin15.clases = sin15.clases.filter((c) => c.numero !== 15);
  assert.deepEqual(ver(COMPLETO(), sin15).combinada.ahora, hasta(15));
});

test("el tramo está aprobado en Evaluarte si y solo si lo está en Mi avance, también si lo terminó antes de que tuviera evaluación", () => {
  const DE_10 = [{ fecha: DIA(5), clases: hasta(10) }], terminado = { fecha: DIA(1), clases: RESTO, programa: hasta(15) };
  const casos = [
    // Lo terminó cuando no tenía evaluación; después cumplió la evaluación y le quedan clases que se sumaron.
    ["terminado, con la evaluación cumplida y clases que le quedan", quien(con(hasta(10), DIA(9)), DE_10), hasta(8, 2), [terminado], true],
    ["terminado, y le falta la evaluación", quien(con(hasta(10), DIA(9)), []), hasta(8, 2), [terminado], true],
    ["con la evaluación cumplida y clases que le quedan", quien(con(hasta(10), DIA(9)), DE_10), hasta(8, 2), [], false],
    ["con todo cumplido", quien(con(hasta(15), DIA(9)), DE_10), hasta(8, 2), [], true],
    ["sin la evaluación", quien(con(hasta(15), DIA(9)), []), hasta(8, 2), [], false],
    ["evaluación del tramo entero", quien({}, [{ fecha: DIA(5) }]), undefined, [], true],
    ["evaluación del tramo entero, sin cumplir", quien({}, []), undefined, [], false],
    ["aprobó el tramo entero, y la evaluación de hoy cubre algunas clases y le quedan otras", quien({}, [{ fecha: DIA(5) }]), hasta(10), [], true],
    ["una aprobación histórica", quien({}, [{ fecha: DIA(5), clases: HASTA_7, historica: true }]), hasta(15), [], true],
  ];
  for (const [nombre, q, cubre, marcas, espera] of casos) {
    const m = tramo(cubre), a = avanceDeCarrera([m], (_, c) => leer(q)(_, c)?.completos.length ?? 0, () => q.datos, false, () => marcas, () => []);
    assert.equal(a.get("sa").estado === "aprobada", espera, `Mi avance: ${nombre}`);
    assert.equal(tramoAprobado(m.evaluacion, m, leer(q), q.datos, marcas.length > 0), espera, `Evaluarte: ${nombre}`);
  }
});

// Los niveles se prenden y después se apagan: lo que era para profundizar vuelve a pedirse.
const CON_NIVELES = { profundizar: hasta(15, 9), conNiveles: true };

test("al apagar los niveles se conserva el aprobado, en ese camino, sin decir que se evaluó ni terminó lo que era para profundizar", () => {
  const q = quien(con([8], DIA(9)));
  assert.equal(ver(q, tramo(HASTA_7)).estado, "en-curso", "sin niveles pide las 15");
  entrar(q, tramo(HASTA_7, CON_NIVELES));
  assert.deepEqual(JSON.parse(guardado.get(claveEsencial("a", "sa"))).marcas, [{ fecha: DIA(9), evaluadas: HASTA_7, terminadas: [8], optativas: hasta(15, 9) }]);
  const a = ver(q, tramo(HASTA_7));
  assert.deepEqual([a.estado, a.habilita, a.evaluadas?.clases, a.combinada], ["aprobada", true, HASTA_7, undefined]);
  assert.equal(ver(q, tramo(HASTA_7), "b").estado, "en-curso", "el otro camino no gana nada");
  const antes = new Map(guardado);
  entrar(q, tramo(HASTA_7));
  assert.deepEqual(guardado, antes, "apagado no se guarda nada más");
  assert.equal(ver(q, tramo(HASTA_7, CON_NIVELES)).estado, "aprobada", "prendidos otra vez, como estaba");
  // En uno que es todo para profundizar tampoco vale mientras los niveles siguen prendidos: no hay nada que conservar.
  const todo = tramo(HASTA_7, { profundizar: hasta(15), conNiveles: true });
  assert.equal(combinadaQueVale(todo, [{ fecha: DIA(9), evaluadas: HASTA_7, terminadas: [], optativas: RESTO }]), undefined);
  // Si una de las que eran para profundizar pasa a ser esencial, también se conserva.
  assert.equal(ver(q, tramo(HASTA_7, { ...CON_NIVELES, profundizar: hasta(15, 10) })).estado, "aprobada");
});

test("la marca de lo que era para profundizar no vale por otra cosa", () => {
  entrar(quien(con([8], DIA(9)), []), tramo(HASTA_7, CON_NIVELES));
  entrar(quien({}), tramo(HASTA_7, CON_NIVELES));
  assert.equal(guardado.size, 0, "sin la evaluación o sin la 8 no hay marca");
  entrar(COMPLETO(), tramo(HASTA_7));
  assert.ok(guardado.has(claveCombinada("a", "sa")) && !guardado.has(claveEsencial("a", "sa")), "apagados nunca se escribe");
  guardado.clear();
  // Se suma una clase esencial que antes no existía: esa no era para profundizar, y falta hacerla.
  const de = (clases, mas) => ({ ...tramo(HASTA_7, mas), clasesEnPrograma: clases.length, clases: clases.map((n) => ({ id: id(n), numero: n, pasos: 2 })) });
  const q = quien(con([8], DIA(9)));
  entrar(q, de(hasta(12), { profundizar: hasta(12, 9), conNiveles: true }));
  assert.equal(ver(q, de(hasta(13), { profundizar: hasta(12, 9), conNiveles: true })).estado, "en-curso");
  // En la clave de siempre, un campo que no corresponde no hace valer nada de más; en la nueva, una sin ese campo no cuenta.
  guardado.clear();
  guardado.set(claveEsencial("a", "sa"), JSON.stringify({ marcas: [{ fecha: DIA(9), evaluadas: HASTA_7, terminadas: [8] }, { fecha: DIA(9), evaluadas: HASTA_7, terminadas: [8], optativas: ["9"] }] }));
  assert.deepEqual(combinadaLocal("a", "sa"), []);
});

test("al apagar los niveles se conserva también si las de profundizar no están publicadas, y una que se sumó falta", () => {
  // Como los siete tramos de hoy: la evaluación cubre lo publicado, y lo demás del programa es para profundizar y no está escrito.
  const de = (publicadas, programa, mas) => ({ ...tramo(HASTA_7, mas), clasesEnPrograma: programa, clases: publicadas.map((n) => ({ id: id(n), numero: n, pasos: 2 })) });
  const niveles = { profundizar: hasta(13, 8), conNiveles: true }, q = quien({});
  assert.equal(ver(q, de(HASTA_7, 13)).estado, "en-curso", "sin la marca");
  entrar(q, de(HASTA_7, 13, niveles));
  const a = ver(q, de(HASTA_7, 13));
  assert.deepEqual([a.estado, a.habilita, a.evaluadas?.clases, a.combinada], ["aprobada", true, HASTA_7, undefined]);
  assert.equal(ver(q, de(hasta(9), 13)).estado, "aprobada", "se publicó alguna de esas");
  assert.equal(ver(q, de(hasta(13), 13)).estado, "aprobada", "o todas");
  // Se suma una clase, publicada o no.
  assert.equal(ver(q, de(HASTA_7, 14)).estado, "en-curso");
  assert.equal(ver(q, de([...HASTA_7, 14], 14)).estado, "en-curso");
  // Una de más que es para profundizar no se pide, y una que cubre la evaluación nueva es opcional.
  assert.equal(ver(q, de(hasta(8), 14, { profundizar: hasta(14, 9), conNiveles: true })).estado, "aprobada");
  assert.equal(ver(q, { ...de([...HASTA_7, 14], 14), evaluacion: regla([...HASTA_7, 14]) }).estado, "aprobada");
});

test("si además se amplió la evaluación, se conserva y se dice qué cubre la de hoy", () => {
  const q = quien(con([8], DIA(9)));
  entrar(q, tramo(HASTA_7, CON_NIVELES));
  const a = ver(q, tramo(hasta(10), HISTORIA));
  assert.deepEqual([a.estado, a.habilita, a.combinada?.evaluadas, a.combinada?.terminadas, a.combinada?.ahora], ["aprobada", true, HASTA_7, [8], hasta(10)]);
});

test("si se amplió la evaluación, la marca de lo que era para profundizar vale solo si es de antes, con los niveles prendidos o apagados", () => {
  // La evaluación pasa a cubrir la 8, la 9 y la 10, y la 9 y la 10 dejan de ser para profundizar.
  const q = quien(con([8], DIA(9))), anteriores = [{ hasta: CAMBIO, evaluadas: HASTA_7, clases: { 8: PASOS } }], prendidos = { profundizar: hasta(15, 11), conNiveles: true };
  const con8 = (fecha) => { guardado.clear(); entrar(quien(con([8], fecha), [{ fecha, clases: HASTA_7 }]), tramo(HASTA_7, CON_NIVELES)); };
  for (const mas of [prendidos, {}]) {
    const m = tramo(hasta(10), { ...mas, anteriores }), provisoria = tramo(hasta(10), { ...mas, anteriores: [{ ...anteriores[0], provisoria: true }] });
    for (const [fecha, estado] of [[DIA(19), "aprobada"], [CAMBIO, "en-curso"], [DIA(21), "en-curso"]]) {
      con8(fecha);
      const suyas = combinadaLocal("a", "sa");
      assert.ok(suyas.some((x) => x.optativas));
      assert.equal(ver(q, m).estado, estado, `${fecha}: ${mas.conNiveles ? "prendidos" : "apagados"}`);
      assert.equal(enSuspenso(provisoria, suyas, leer(q), { ...q.datos, aprobadas: [] }), estado !== "aprobada", `${fecha}: con la fecha provisoria queda en suspenso`);
    }
  }
});

test("lo que decide si vale la marca de lo que era para profundizar", () => {
  const marca = { fecha: DIA(9), evaluadas: HASTA_7, terminadas: [8], optativas: hasta(12, 9) }, vale = (m) => !!combinadaQueVale(m, [marca]);
  const de = (publicadas, programa, cubre = HASTA_7, mas = {}) => ({ ...tramo(cubre, mas), clasesEnPrograma: programa, clases: publicadas.map((n) => ({ id: id(n), numero: n, pasos: 2 })) });
  assert.ok(vale(de(hasta(12), 12)));
  // Una clase que no estaba, en lugar de otra: el programa tiene las mismas, y esa falta igual.
  assert.ok(!vale(de([...hasta(11), 13], 12)), "la 13 es nueva, aunque sean doce");
  // Si es para profundizar, no se pide.
  assert.ok(vale(de([...hasta(12), 13], 13, HASTA_7, { profundizar: [13], conNiveles: true })));
  // Si la cubre la evaluación de hoy, tampoco falta: es la que se conserva como opcional.
  assert.ok(vale(de([...hasta(12), 13], 13, [...HASTA_7, 13])));
  // Dos marcas con distintas clases para profundizar son dos.
  const otra = { ...marca, fecha: DIA(10), optativas: hasta(15, 9) };
  for (const xs of [[marca, otra], [otra, marca]]) assert.deepEqual(juntarCombinada(xs).map((x) => x.optativas).sort((a, b) => a.length - b.length), [marca.optativas, otra.optativas]);
  assert.equal(juntarCombinada([marca, { ...marca, cubria: hasta(9) }]).length, 2, "ni la que cubría otras");
});

/** Una aprobación cuya prueba dice qué clases preguntó, con los niveles prendidos o apagados. */
const conPrueba = (clases, niveles = true, cubria = HASTA_7) => [{ fecha: DIA(5), clases: cubria, prueba: { fecha: DIA(5), midio: { niveles, ...(clases ? { clases } : {}), criterios: { a: 1 } } } }];

test("si todo el tramo es para profundizar, su evaluación pregunta por todo: la marca lo dice y se conserva al apagar", () => {
  // La evaluación cubre lo publicado, y lo demás no está escrito.
  const de = (publicadas, cubre, mas) => ({ ...tramo(cubre, mas), clasesEnPrograma: 13, clases: publicadas.map((n) => ({ id: id(n), numero: n, pasos: 2 })) });
  const niveles = { profundizar: hasta(13), conNiveles: true };
  for (const aprobadas of [undefined, conPrueba(HASTA_7)]) {
    guardado.clear();
    const q = quien({}, aprobadas), ampliada = de(hasta(10), hasta(10), niveles);
    entrar(q, de(HASTA_7, HASTA_7, niveles));
    assert.deepEqual(combinadaLocal("a", "sa").map((x) => [x.evaluadas, x.optativas, x.cubria]), [[HASTA_7, undefined, undefined], [HASTA_7, hasta(13, 8), undefined]]);
    assert.deepEqual([ver(q, de(HASTA_7, HASTA_7)).estado, ver(q, de(HASTA_7, HASTA_7)).evaluadas?.clases], ["aprobada", HASTA_7], "al apagar");
    for (const m of [ampliada, { ...ampliada, anteriores: [{ hasta: CAMBIO, evaluadas: HASTA_7, clases: {} }] }]) assert.deepEqual([ver(q, m).estado, ver(q, m).combinada?.evaluadas], ["aprobada", HASTA_7], "al ampliar");
  }
});

test("si solo lo que cubre la evaluación es para profundizar, el tramo se conserva al apagar, sin decir que se evaluó algo", () => {
  const q = quien(con(RESTO, DIA(9))), m = tramo(HASTA_7, { profundizar: HASTA_7, conNiveles: true });
  entrar(q, m);
  const marca = { fecha: DIA(9), evaluadas: [], terminadas: RESTO, optativas: HASTA_7, cubria: HASTA_7 };
  assert.deepEqual(combinadaLocal("a", "sa"), [marca]);
  // Con la 15 sin hacer, así el tramo se conserva solo por la marca.
  const falta = quien(con(hasta(14, 8), DIA(9))), a = ver(falta, tramo(HASTA_7)), b = ver(falta, tramo(hasta(10), HISTORIA));
  assert.deepEqual([a.estado, a.habilita, a.evaluadas, a.aprobadaAntes], ["aprobada", true, undefined, undefined]);
  assert.deepEqual([b.estado, b.combinada.evaluadas, b.combinada.terminadas], ["aprobada", [], RESTO]);
  // Qué cubría quedó registrado: se dice, y no que no se sabe. Con sinCubre sí que no se sabe.
  assert.deepEqual([b.combinada.cubria, b.sinAlcance], [HASTA_7, undefined]);
  assert.equal(textoCombinada(textos("es"), b.combinada), "La evaluación que hiciste era sobre las clases 1 a 7. Esas clases eran para profundizar, así que no cuentan como evaluadas. Terminaste las clases 8 a 15, que esa evaluación no incluía. Después se amplió y ahora cubre las clases 1 a 10: hacer la nueva es opcional para vos, y si no la aprobás no perdés lo que ya tenés.");
  assert.match(textoCombinada(textos("en"), b.combinada), /^The assessment you took was about classes 1 to 7\. Those classes were for going deeper, so they don't count as assessed\. You finished classes 8 to 15,/);
  assert.match(textoCombinada(textos("es"), { ...b.combinada, cubria: [3] }), /^La evaluación que hiciste era sobre la clase 3\. Esa clase era para profundizar, así que no cuenta como evaluada\. /);
  assert.match(textoCombinada(textos("en"), { ...b.combinada, cubria: [3] }), /^The assessment you took was about class 3\. That class was for going deeper, so it doesn't count as assessed\. /);
  guardado.set(claveEsencial("a", "sa"), JSON.stringify({ marcas: [{ ...marca, sinCubre: true }] }));
  const c = ver(falta, tramo(hasta(10)));
  assert.deepEqual([c.estado, c.combinada.cubria, c.sinAlcance], ["aprobada", undefined, true]);
  // Sin decir qué cubría, una marca vacía no se lee. Lo que cubría se guarda solo si se evaluó menos.
  const { cubria: _c, ...sinCubria } = marca, { optativas: _o, ...sinOptativas } = marca;
  assert.deepEqual(leerCombinada({ marcas: [marca, sinCubria, sinOptativas, { ...sinOptativas, evaluadas: HASTA_7 }, { ...sinOptativas, evaluadas: [9] }] }), [marca, sinOptativas, { fecha: DIA(9), evaluadas: HASTA_7, terminadas: RESTO }, { fecha: DIA(9), evaluadas: [9], terminadas: RESTO }]);
});

test("si hoy se pide todo, aprobar con una prueba que no preguntó por una clase no conserva el tramo cuando se suma un paso", () => {
  // Quien aprobó con cualquier otra prueba tampoco lo conserva. Está terminado todo, y después la 9 gana un paso.
  const SIN_LA_3 = HASTA_7.filter((n) => n !== 3), masPasos = (cubre, mas) => { const m = tramo(cubre, mas); m.clases[8].pasos = 3; return m; };
  const profundas = { profundizar: [15], conNiveles: true };
  for (const [aprobadas, evaluadas] of [[undefined, HASTA_7], [conPrueba(HASTA_7, false), HASTA_7], [conPrueba(HASTA_7), HASTA_7], [conPrueba(SIN_LA_3), SIN_LA_3]]) for (const mas of [{}, profundas]) {
    guardado.clear();
    const q = quien(con(RESTO, DIA(9)), aprobadas);
    entrar(q, tramo(HASTA_7, mas));
    assert.equal(ver(q, tramo(HASTA_7, mas)).estado, "aprobada");
    assert.equal(ver(q, masPasos(HASTA_7, mas)).estado, "en-curso", "el paso nuevo falta, como siempre");
    // Al ampliar la evaluación sí lo conserva, y nombra solo lo que se evaluó.
    for (const m of [tramo(hasta(10), mas), masPasos(hasta(10), mas)]) assert.deepEqual([ver(q, m).estado, ver(q, m).combinada.evaluadas, ver(q, m).combinada.cubria], ["aprobada", evaluadas, undefined]);
  }
  // Con los niveles prendidos la 3 no se pedía: al apagarlos se conserva, con el paso nuevo o sin él.
  guardado.clear();
  const q = quien(con(RESTO, DIA(9)), conPrueba(SIN_LA_3));
  entrar(q, tramo(HASTA_7, { profundizar: [3], conNiveles: true }));
  assert.equal(ver(q, masPasos(HASTA_7)).estado, "aprobada");
  // Una clase que se evaluó en parte ya estaba en el programa: que no se haya preguntado no la hace nueva.
  guardado.set(claveEsencial("a", "sa"), JSON.stringify({ marcas: [{ fecha: DIA(9), evaluadas: SIN_LA_3, terminadas: hasta(14, 8), optativas: [15], cubria: HASTA_7 }] }));
  assert.equal(ver(quien(con(hasta(14, 8), DIA(9)), []), tramo(hasta(2))).estado, "aprobada");
});

test("qué se evaluó lo dice la prueba que aprobó, aunque el nivel de la clase haya cambiado después", () => {
  const SIN_LA_3 = HASTA_7.filter((n) => n !== 3), dicho = () => combinadaLocal("a", "sa").map((x) => [x.evaluadas, x.optativas, x.cubria]);
  const niveles = (...ns) => ({ profundizar: ns, conNiveles: true }), q = quien(con(RESTO, DIA(9)), conPrueba(SIN_LA_3)), despues = (mas = {}) => tramo(hasta(10), { ...mas, ...HISTORIA });
  // No se preguntó por la 3, y hoy los niveles están apagados o la 3 es esencial. Con la marca de entonces o sin ella.
  for (const mas of [{}, niveles(15)]) for (const antes of [true, false]) {
    guardado.clear();
    if (antes) entrar(q, tramo(HASTA_7, niveles(3)));
    entrar(q, despues(mas));
    assert.deepEqual(dicho(), antes ? [[SIN_LA_3, [3], HASTA_7], [SIN_LA_3, undefined, HASTA_7]] : [[SIN_LA_3, undefined, HASTA_7]]);
    assert.deepEqual([ver(q, despues(mas)).estado, ver(q, despues(mas)).combinada.evaluadas], ["aprobada", SIN_LA_3]);
    // Sin ampliar, también se guarda así, aunque ya no haya ninguna para profundizar.
    guardado.clear();
    entrar(q, tramo(HASTA_7, mas));
    assert.deepEqual(dicho(), [[SIN_LA_3, mas.profundizar, HASTA_7]]);
  }
  // Fue sin niveles: preguntó por todas, aunque hoy la 3 sea para profundizar y ninguna pregunta diga que es de la 3.
  for (const clases of [HASTA_7, SIN_LA_3]) for (const m of [tramo(HASTA_7, niveles(3)), despues(niveles(3))]) {
    guardado.clear();
    entrar(quien(con(RESTO, DIA(9)), conPrueba(clases, false)), m);
    assert.deepEqual(dicho(), [[HASTA_7, undefined, undefined]]);
  }
  // Fue con niveles y no dice de qué clases: no se da por evaluada la que hoy es para profundizar.
  guardado.clear();
  entrar(quien(con(RESTO, DIA(9)), conPrueba(undefined)), despues(niveles(3)));
  assert.deepEqual(dicho(), [[SIN_LA_3, [3], HASTA_7]]);
  // Uno que no dice nada es de antes de los niveles.
  guardado.clear();
  entrar(COMPLETO(), despues(niveles(3)));
  assert.deepEqual(dicho(), [[HASTA_7, undefined, undefined]]);
});

test("la marca de una evaluación que se amplió y volvió a cubrir lo mismo vale al apagar, también si es de después", () => {
  const marca = { fecha: DIA(21), evaluadas: HASTA_7, terminadas: [8], optativas: hasta(15, 9) };
  assert.ok(combinadaQueVale(tramo(HASTA_7, HISTORIA), [marca]), "hoy no cubre más");
  assert.equal(combinadaQueVale(tramo(hasta(10), HISTORIA), [marca]), undefined);
});

test("la marca de los niveles alcanza sola si la evaluación se amplía, y con la otra dice lo mismo", () => {
  const sola = { fecha: DIA(9), evaluadas: HASTA_7, terminadas: [8], optativas: hasta(15, 9) }, { optativas: _, ...otra } = sola, m = tramo(hasta(10), CON_NIVELES);
  const dice = { evaluadas: HASTA_7, terminadas: [8], ahora: hasta(10), fecha: DIA(9) };
  for (const marcas of [[sola], [otra], [otra, sola]]) assert.deepEqual(combinadaQueVale(m, marcas), dice);
});

test("lo que se dice que se evaluó sale de la marca solo si la evaluación es la de hoy", () => {
  const SIN_LA_3 = HASTA_7.filter((n) => n !== 3), marca = { fecha: DIA(9), evaluadas: SIN_LA_3, terminadas: RESTO, optativas: [3], cubria: HASTA_7 };
  assert.equal(combinadaQueVale(tramo(HASTA_7), [marca]).deHoy, true);
  assert.equal(combinadaQueVale(tramo(hasta(10)), [marca]).deHoy, undefined, "se amplió");
  // Aprobó la ampliada, y después se sumó una clase: el tramo lo conserva la marca, y lo evaluado es lo de hoy.
  guardado.set(claveEsencial("a", "sa"), JSON.stringify({ marcas: [marca] }));
  const q = quien({}, [{ fecha: DIA(25), clases: hasta(10) }]), a = ver(q, tramo(hasta(10)));
  assert.deepEqual([a.estado, a.evaluadas.clases], ["aprobada", hasta(10)]);
});

test("la marca de lo que era para profundizar viaja, y una pestaña vieja no la borra", () => {
  const q = quien(con([8], DIA(9)));
  entrar(q, tramo(HASTA_7, CON_NIVELES));
  const k = claveEsencial("a", "sa"), suyo = Object.fromEntries(guardado), tarde = { [k]: JSON.stringify({ marcas: [{ ...JSON.parse(suyo[k]).marcas[0], fecha: DIA(12) }] }) };
  assert.ok(esDelAvance(k));
  for (const [l, r] of [[suyo, {}], [{}, suyo], [suyo, tarde], [tarde, suyo]]) assert.equal(juntar(l, r).avance[k], suyo[k], "queda la más vieja");
  const { [k]: _, ...sinElla } = suyo;
  assert.equal(juntar(sinElla, suyo).avance[k], suyo[k], "a quien no la tiene le llega");
});
