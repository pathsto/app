// El aprobado combinado: aprobar una evaluación que cubre una parte y terminar las demás clases (site/src/lib/combinada.ts,
// docs/evaluacion.md). Se conserva al ampliar la evaluación, y no aprueba la ampliada.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claveCombinada, combinadaLocal, guardarCombinada, juntarCombinada, leerCombinada, textoCombinada } from "../site/src/lib/combinada.ts";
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
  assert.deepEqual(combinadaLocal("a", "sa").map((m) => m.terminadas), [hasta(14, 8)]);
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
      assert.deepEqual([a.estado, a.habilita, a.combinada, a.evaluadas], ["aprobada", true, { evaluadas: HASTA_7, terminadas: RESTO, ahora }, { clases: HASTA_7, corregida: false }]);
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
  assert.deepEqual(ver(q, { ...tramo(hasta(15)), ...dos }).combinada, { evaluadas: hasta(10), terminadas: hasta(15, 11), ahora: hasta(15) }, "dice la que más cubría");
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
  assert.deepEqual(leerCombinada({ marcas: [bien, { ...bien, evaluadas: [] }, { ...bien, terminadas: undefined }, { ...bien, fecha: "x" }, null, 5] }), [bien]);
  for (const x of [null, 5, "x", {}, { marcas: 1 }]) assert.deepEqual(leerCombinada(x), []);
});

test("el texto dice las clases, seguidas o no, en los dos idiomas", () => {
  const t = (i) => crearTraductor(i, JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")));
  const dice = (i, terminadas, ahora) => textoCombinada(t(i), { evaluadas: HASTA_7, terminadas, ahora });
  assert.equal(dice("es", RESTO, hasta(15)), "Terminaste las clases 8 a 15, que esa evaluación no incluía. Después se amplió y ahora cubre las clases 1 a 15: hacer la nueva es opcional para vos, y si no la aprobás no perdés lo que ya tenés.");
  assert.equal(dice("en", RESTO, hasta(15)), "You finished classes 8 to 15, which that assessment did not include. It was expanded later and now covers classes 1 to 15: taking the new one is optional for you, and if you don’t pass it, you keep what you already have.");
  assert.match(dice("es", [8], hasta(8)), /^Terminaste la clase 8, que esa evaluación no incluía\. Después se amplió y ahora cubre las clases 1 a 8:/);
  assert.match(dice("en", [8], hasta(8)), /^You finished class 8, which that assessment did not include\./);
  assert.match(dice("es", [8, 9, 10, 13], [1, 2, 5]), /^Terminaste las clases 8 a 10 y 13, .* cubre las clases 1, 2 y 5:/);
  assert.match(dice("en", [8, 9, 12, 13, 14], hasta(10)), /^You finished classes 8, 9,? and 12 to 14, /);
});

test("el registro de lo que se pedía sale del contenido de antes", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "gufa-programa-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const armar = (evaluacion, clases) => {
    writeFileSync(join(dir, "tramo.json"), JSON.stringify({ evaluacion, clases: clases.map((c) => ({ carpeta: `0${c.numero}-x`, ...c })) }));
    for (const { numero } of clases) { mkdirSync(join(dir, "clases", `0${numero}-x`), { recursive: true }); writeFileSync(join(dir, "clases", `0${numero}-x`, "clase.json"), JSON.stringify({ pasos: PASOS.map((p) => ({ id: p })) })); }
  };
  armar({ clases: [2, 1] }, [{ numero: 1 }, { numero: 2 }, { numero: 3 }, { numero: 4, nivel: "profundizar" }]);
  assert.deepEqual(programaDe(dir, CAMBIO), { hasta: CAMBIO, evaluadas: [1, 2], clases: { 3: PASOS, 4: PASOS } });
  assert.deepEqual(programaDe(dir, CAMBIO, true).clases, { 3: PASOS }, "con los niveles prendidos, sin las de profundizar");
  assert.throws(() => programaDe(dir, "2026-12-20"), /fecha con hora/);
  armar({ clases: [1] }, [{ numero: 1 }, { numero: 2, carpeta: undefined }]);
  assert.throws(() => programaDe(dir, CAMBIO), /sin publicar \(2\)/);
  armar({}, [{ numero: 1 }]);
  assert.throws(() => programaDe(dir, CAMBIO), /no cubría solo algunas/);
  assert.equal(programasHistoricos("ciberseguridad", "toString"), undefined);
  const archivo = join(dir, "h.json");
  writeFileSync(archivo, JSON.stringify({ "a/sa": HISTORIA.anteriores }));
  assert.deepEqual(programasHistoricos("a", "sa", archivo), HISTORIA.anteriores);
});
