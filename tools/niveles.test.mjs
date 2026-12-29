// El nivel de una clase (docs/formato.md): una que se ve siempre no puede requerir una de profundizar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { huellaJson, aplicar, extraer, revisar } from "./idiomas.mjs";
import { caminoConOptativos } from "./fixtures/optativos.mjs";
import { erroresDeConNiveles, erroresDeNivel, erroresDeParrafos, EXAMEN_CON_NIVELES, planSegun, requisitosSegun, salenDelEsquema, tramoSegun, vuelta } from "./niveles.mjs";
import { carreras, nivelesPrendidos } from "./carrera.mjs";
import { conNiveles } from "./fixtures/con-niveles.mjs";
import { validarContenido } from "./validar.mjs";
import { generarIndice } from "./indice.mjs";
import { horasSinProfundizar } from "../site/src/lib/niveles.ts";

const tools = import.meta.dirname;
const TRAMO = "tramos/contar/tramo.json";
const CLASE1 = "tramos/contar/clases/01-contar-renglones/clase.json";
const CLASE3 = "tramos/contar/clases/03-figuras-y-formulas/clase.json";
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

/** Copias del camino y de la base de ejemplo, con estos niveles por número de clase de «contar» y estos requisitos. */
function validar(t, { niveles = {}, requiere = {}, enBase = {}, plan: enPlan, planBase, prendidos = false }) {
  const tmp = mkdtempSync(join(tmpdir(), "niveles-"));
  t.after(() => rmSync(tmp, { recursive: true }));
  const [camino, base] = ["ejemplo", "ejemplo-base"].map((x) => { cpSync(join(tools, x), join(tmp, x), { recursive: true }); return join(tmp, x); });
  const editar = (ruta, fn) => { const x = leer(ruta); fn(x); writeFileSync(ruta, JSON.stringify(x)); };
  editar(join(camino, TRAMO), (m) => { for (const c of m.clases) if (niveles[c.numero]) c.nivel = niveles[c.numero]; });
  for (const [ruta, r] of Object.entries(requiere)) editar(join(camino, ruta), (c) => { c.requiere = r; });
  if (enBase.nivel) editar(join(base, "materias/leer/materia.json"), (m) => { m.clases[0].nivel = enBase.nivel; });
  if (enBase.tramo) editar(join(base, "materias/leer/materia.json"), enBase.tramo);
  if ("requiere" in enBase) editar(join(base, "materias/leer/clases/01-leer-un-aviso/clase.json"), (c) => { c.requiere = enBase.requiere; });
  if (enPlan) editar(join(camino, "camino.json"), enPlan);
  if (planBase) editar(join(base, "base.json"), planBase);
  const plan = leer(join(base, "base.json"));
  const bases = [{ dir: base, repo: plan.repo, base: { ...plan, materias: plan.tramos ?? plan.materias } }];
  return { ...validarContenido(camino, undefined, bases, true, { niveles: prendidos }), camino, bases, deBase: () => validarContenido(base, undefined, bases) };
}
const deNivel = ({ errores }) => errores.filter((e) => /profundizar/.test(e));

test("sin niveles, todo sigue como antes; esencial y profundizar valen, y otro valor no", (t) => {
  assert.deepEqual(validar(t, {}).errores, []);
  assert.deepEqual(validar(t, { niveles: { 1: "esencial", 3: "profundizar" } }).errores, []);
  assert.match(validar(t, { niveles: { 1: "avanzada" } }).errores.join("\n"), /tramo\.json\/clases\/0\/nivel: el nivel de una clase tiene que ser "esencial" o "profundizar", y es "avanzada"/);
});

test("rechaza una clase visible que requiere una de profundizar, y dice cuáles", (t) => {
  for (const [nivel, dice] of [["esencial", /contar\/03 es esencial y requiere contar\/01, que es para profundizar/], [undefined, /contar\/03 no tiene nivel, así que se ve siempre, y requiere contar\/01, que es para profundizar/]]) {
    const errores = deNivel(validar(t, { niveles: { 1: "profundizar", 3: nivel }, requiere: { [CLASE3]: ["contar/01"] } }));
    assert.equal(errores.length, 1, errores.join("\n"));
    assert.match(errores[0], dice);
  }
  // Una planificada también tiene nivel.
  assert.equal(deNivel(validar(t, { niveles: { 2: "profundizar" }, requiere: { [CLASE3]: ["contar/02"] } })).length, 1);
});

test("una de profundizar puede requerir cualquiera", (t) => {
  assert.deepEqual(validar(t, { niveles: { 1: "profundizar", 3: "profundizar" }, requiere: { [CLASE3]: ["contar/01"] } }).errores, []);
  assert.deepEqual(validar(t, { niveles: { 1: "esencial", 3: "profundizar" }, requiere: { [CLASE3]: ["contar/01"] } }).errores, []);
});

test("con los niveles prendidos, sigue la cadena por un tramo común de la base; apagados, no la mira", (t) => {
  // Directo a una clase de la base.
  assert.match(deNivel(validar(t, { prendidos: true, requiere: { [CLASE1]: ["leer/01"] }, enBase: { nivel: "profundizar" } })).join("\n"), /contar\/01 .*requiere leer\/01, que es para profundizar/);
  assert.deepEqual(validar(t, { requiere: { [CLASE1]: ["leer/01"] }, enBase: { nivel: "profundizar" } }).errores, []);
  // La de la base, visible, está en el medio: el camino dice los dos errores, porque la base sola no conoce contar/03.
  const r = validar(t, { prendidos: true, niveles: { 3: "profundizar" }, requiere: { [CLASE1]: ["leer/01"] }, enBase: { requiere: ["contar/03"] } });
  const errores = deNivel(r);
  assert.equal(errores.length, 2, errores.join("\n"));
  assert.match(errores.join("\n"), /contar\/01 .*a través de otras \(contar\/01 → leer\/01 → contar\/03\).*cambiá el nivel de contar\/03 o sacá uno de los requisitos/);
  assert.match(errores.join("\n"), /materia\.json: leer\/01 .*requiere contar\/03, que es para profundizar/);
  assert.deepEqual(deNivel(r.deBase()), []);
});

test("un error que queda dentro de la base lo dice la base, una sola vez", (t) => {
  const r = validar(t, { enBase: { requiere: ["leer/02"], tramo: (m) => m.clases.push({ numero: 2, titulo: "Otra", nivel: "profundizar" }) } });
  assert.match(deNivel(r.deBase()).join("\n"), /leer\/01 .*requiere leer\/02, que es para profundizar/);
  assert.deepEqual(deNivel(r), []);
  // Y no tapa otro que sale de la base, en cualquier orden.
  for (const requiere of [["leer/02", "contar/03"], ["contar/03", "leer/02"]]) {
    const errores = deNivel(validar(t, { prendidos: true, niveles: { 3: "profundizar" }, enBase: { requiere, tramo: (m) => m.clases.push({ numero: 2, titulo: "Otra", nivel: "profundizar" }) } }));
    assert.equal(errores.length, 1, errores.join("\n"));
    assert.match(errores[0], /leer\/01 .*requiere contar\/03, que es para profundizar/);
  }
});

test("un JSON de la base con otra forma no hace caer la validación del camino", (t) => {
  for (const requiere of [5, true, { a: 1 }, "contar/03", null]) assert.deepEqual(deNivel(validar(t, { prendidos: true, requiere: { [CLASE1]: ["leer/01"] }, enBase: { requiere } })), []);
  for (const clases of [5, [null, 5, "x"]]) assert.deepEqual(deNivel(validar(t, { prendidos: true, enBase: { tramo: (m) => { m.clases = clases; } } })), []);
});

test("la cadena puede ser larga, tener ciclos y nombrar clases que no están", () => {
  const clases = (xs) => new Map(Object.entries(xs).map(([id, [nivel, ...requiere]]) => [id, { nivel, requiere, ruta: "tramo.json" }]));
  const errores = erroresDeNivel(clases({ "a/01": [undefined, "a/02"], "a/02": ["esencial", "a/03", "a/01"], "a/03": [undefined, "a/04", "x/99"], "a/04": ["profundizar", "a/05"], "a/05": ["esencial"] }));
  assert.equal(errores.length, 3);
  assert.match(errores[0], /a\/01 → a\/02 → a\/03 → a\/04/);
  assert.match(errores[2], /a\/03 .* y requiere a\/04, que/);
  assert.deepEqual(erroresDeNivel(clases({ "a/01": [undefined, "a/02"], "a/02": [undefined, "a/01", "x/99"] })), []);
  // Un ciclo que no pasa por la primera.
  assert.deepEqual(erroresDeNivel(clases({ "a/01": [undefined, "a/02"], "a/02": [undefined, "a/03"], "a/03": [undefined, "a/02"] })), []);
});

test("el nivel no se traduce: no cambia la huella, no sale en la plantilla y en la traducción se ignora con un aviso", () => {
  const original = leer(join(tools, "ejemplo", TRAMO));
  const conNivel = { ...original, clases: original.clases.map((c) => ({ ...c, nivel: "profundizar" })) };
  assert.equal(huellaJson("materia", conNivel), huellaJson("materia", original));
  assert.doesNotMatch(JSON.stringify(extraer("materia", conNivel)), /nivel|profundizar/);
  const traduccion = { clases: { 1: { titulo: "Counting lines", nivel: "esencial" } } };
  const { errores, avisos } = revisar("materia", conNivel, traduccion);
  assert.deepEqual(errores, []);
  assert.match(avisos.join("\n"), /clases\.1\.nivel no es un texto que se traduzca, y se ignora/);
  assert.deepEqual(aplicar("materia", conNivel, traduccion).clases.map((c) => c.nivel), ["profundizar", "profundizar", "profundizar"]);
});

test("las horas del tramo sin las de profundizar: resta lo que llevan, y de una sin escribir, su parte", () => {
  assert.equal(horasSinProfundizar(10, [{ minutos: 60 }, { minutos: 120, nivel: "profundizar" }]), 8);
  assert.equal(horasSinProfundizar(10, [{}, { nivel: "profundizar" }]), 5);
  assert.equal(horasSinProfundizar(2, [{ minutos: 5 }, { minutos: 300, nivel: "profundizar" }]), 1, "nunca menos de una");
  assert.equal(horasSinProfundizar(undefined, [{ minutos: 60 }]), undefined);
  assert.equal(horasSinProfundizar(10, [{ minutos: 60, nivel: "profundizar" }]), undefined, "sin clases a la vista no hay tiempo");
});

test("el índice lleva el nivel si la clase lo dice", (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "niveles-"));
  t.after(() => rmSync(tmp, { recursive: true }));
  cpSync(join(tools, "ejemplo"), tmp, { recursive: true });
  const m = leer(join(tmp, TRAMO));
  m.clases[2].nivel = "profundizar";
  writeFileSync(join(tmp, TRAMO), JSON.stringify(m));
  assert.deepEqual(generarIndice(tmp).materias.find((x) => x.id === "contar").clases.map((c) => c.nivel), [undefined, undefined, "profundizar"]);
  assert.deepEqual(validarContenido(tmp, undefined, []).errores.filter((e) => !/base-ficticia/.test(e)), []);
});

// --- El interruptor de cada camino (docs/formato.md)

test("el interruptor: apagado si falta, solo acepta true o false, y no se prende mientras EXAMEN_CON_NIVELES esté en false", () => {
  assert.equal(EXAMEN_CON_NIVELES, false);
  assert.equal(nivelesPrendidos({ repo: "a/b" }, true), false);
  assert.equal(nivelesPrendidos({ repo: "a/b", niveles: false }, true), false);
  assert.equal(nivelesPrendidos({ repo: "a/b", niveles: true }, true), true);
  for (const niveles of ["true", 1, null, "no", {}]) assert.throws(() => nivelesPrendidos({ repo: "a/b", niveles }, true), /"niveles" de a\/b tiene que ser true o false/);
  assert.throws(() => nivelesPrendidos({ repo: "a/b", niveles: true }), /a\/b prende los niveles, y los niveles todavía no se pueden prender \(EXAMEN_CON_NIVELES/);
});

test("ningún camino de caminos.json tiene los niveles prendidos, y prender uno corta el armado", (t) => {
  assert.deepEqual(carreras({}).filter((c) => c.niveles), []);
  const dir = mkdtempSync(join(tmpdir(), "interruptor-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const CAMINOS_JSON = join(dir, "caminos.json");
  const con = (niveles) => writeFileSync(CAMINOS_JSON, JSON.stringify({ caminos: [{ repo: "ejemplo/uno", dir: join(tools, "ejemplo"), niveles }], bases: [] }));
  con(true);
  assert.throws(() => carreras({ CAMINOS_JSON }), /todavía no se pueden prender/);
  // Tampoco si el camino se lee de una carpeta suelta.
  assert.throws(() => carreras({ CAMINOS_JSON, CAMINOS: "tools/ejemplo" }), /todavía no se pueden prender/);
  con(false);
  assert.equal(carreras({ CAMINOS_JSON })[0].niveles, undefined);
  // La vía de las pruebas no sirve con la lista de caminos.json, que es la del despliegue.
  assert.throws(() => carreras({ CAMINOS_JSON, NIVELES_DE_PRUEBA: join(tools, "ejemplo") }), /es solo para probar carpetas sueltas/);
  assert.deepEqual(carreras({ CAMINOS: "tools/ejemplo,tools/otro", NIVELES_DE_PRUEBA: "tools/ejemplo" }).map((c) => c.niveles), [true, undefined]);
  assert.throws(() => carreras({ CAMINOS: "tools/ejemplo", NIVELES_DE_PRUEBA: "tools/ejemplos" }), /no está entre los caminos elegidos/);
});

test("según los niveles: apagados no queda nada de ellos; prendidos, los previos alternativos reemplazan enteros a los de siempre", () => {
  const plan = { materias: [{ id: "a", requiere: ["x"], requiere_con_niveles: [] }, { id: "b", requiere: ["a"] }] };
  assert.deepEqual(planSegun(plan, false), { materias: [{ id: "a", requiere: ["x"] }, { id: "b", requiere: ["a"] }] });
  assert.deepEqual(planSegun(plan, true), { materias: [{ id: "a", requiere: [] }, { id: "b", requiere: ["a"] }] });
  assert.deepEqual(requisitosSegun({ id: "a/01", requiere_con_niveles: ["b/01"] }, true), { id: "a/01", requiere: ["b/01"] });
  // Lo que ningún otro exige: apagados, el campo no llega a ningún lado.
  const opta = { materias: [{ id: "a", requiere: [], con_niveles: "optativo" }] };
  assert.deepEqual([planSegun(opta, false), planSegun(opta, true)], [{ materias: [{ id: "a", requiere: [] }] }, opta]);
  const tramo = { id: "a", niveles: "marcados", clases: [{ numero: 1, nivel: "esencial" }, { numero: 2, nivel: "profundizar" }] };
  assert.deepEqual(tramoSegun(tramo, false), { id: "a", clases: [{ numero: 1 }, { numero: 2 }] });
  assert.deepEqual(tramoSegun(tramo, true), { id: "a", clases: tramo.clases });
  assert.equal(tramo.niveles, "marcados", "no toca lo que recibe");
  // Un tramo común, leído para dos caminos: el párrafo está solo en el que tiene los niveles prendidos.
  const comun = { ...tramo, objetivo: "O", objetivo_con_niveles: "Con las clases esenciales: O." };
  assert.equal(tramoSegun(comun, true).objetivo_con_niveles, comun.objetivo_con_niveles);
  assert.deepEqual(tramoSegun(comun, false), { ...tramoSegun(tramo, false), objetivo: "O" });
});

test("objetivo_con_niveles: está en el tramo y en su traducción, o en ninguno, también apagado y en la base", (t) => {
  const TEXTO = "Con las clases esenciales: contar.";
  const RUTA = "tramos/contar/tramo", poner = (ruta, x) => { const m = leer(ruta); if (x === undefined) delete m.objetivo_con_niveles; else m.objetivo_con_niveles = x; writeFileSync(ruta, JSON.stringify(m)); };
  for (const prendidos of [false, true]) {
    const con = (es, en, borrar) => {
      const r = validar(t, {});
      poner(join(r.camino, `${RUTA}.json`), es);
      poner(join(r.camino, `${RUTA}.en.json`), en);
      if (borrar) rmSync(join(r.camino, `${RUTA}.en.json`));
      return validarContenido(r.camino, undefined, r.bases, true, { niveles: prendidos }).errores.filter((e) => !/le falta decir/.test(e));
    };
    assert.deepEqual(con(TEXTO, "With the essential classes: count."), []);
    assert.deepEqual(con(), []);
    for (const en of [undefined, "", " ", 5]) assert.match(con(TEXTO, en).join("\n"), /tramo\.en\.json: le falta "objetivo_con_niveles", que está en .*tramo\.json$/m);
    assert.match(con(undefined, "Count.").join("\n"), /tramo\.json: le falta "objetivo_con_niveles", que está en .*tramo\.en\.json$/m);
    assert.match(con(TEXTO, undefined, true).join("\n"), /tramo\.en\.json: no existe, y tiene que traducir "objetivo_con_niveles", que está en .*tramo\.json$/m);
    for (const es of ["", "  ", 5]) assert.match(con(es, "Count.").join("\n"), /tramo\.json\/objetivo_con_niveles: must/);
  }
  assert.match(validar(t, { enBase: { tramo: (m) => { m.objetivo_con_niveles = TEXTO; } } }).deBase().errores.join("\n"), /materia\.en\.json: no existe, y tiene que traducir "objetivo_con_niveles"/);
  assert.deepEqual(erroresDeParrafos({ objetivo: "x", objetivo_con_niveles: TEXTO }, "t.json", []), [], "con un solo idioma, no hay qué comparar");
});

test("la declaración de cada tramo: lo que dice se revisa siempre, y que falte solo corta un camino prendido", (t) => {
  const TODAS = { 1: "esencial", 2: "esencial", 3: "profundizar" };
  const con = (declara, niveles, prendidos, enBase = { tramo: (m) => { m.niveles = "sin-cambios"; } }) => {
    const r = validar(t, { niveles, prendidos, enBase, requiere: {} });
    const ruta = join(r.camino, TRAMO), m = leer(ruta);
    if (declara) writeFileSync(ruta, JSON.stringify({ ...m, niveles: declara }));
    const otro = join(r.camino, "tramos/medir/tramo.json");
    writeFileSync(otro, JSON.stringify({ ...leer(otro), niveles: "sin-cambios" }));
    return validarContenido(r.camino, undefined, r.bases, true, { niveles: prendidos }).errores;
  };
  for (const si of [false, true]) {
    assert.deepEqual(con("marcados", TODAS, si), []);
    assert.deepEqual(con("sin-cambios", {}, si), []);
    assert.match(con("marcados", { 1: "esencial" }, si).join(), /dice "niveles": "marcados" y a las clases 2, 3 le falta su nivel/);
    assert.match(con("sin-cambios", { 2: "esencial" }, si).join(), /dice "niveles": "sin-cambios" y tiene nivel en la clase 2/);
    assert.match(con("todo", {}, si).join(), /\/niveles: tiene que ser "marcados" o "sin-cambios", y es "todo"/);
  }
  assert.deepEqual(con(null, TODAS, false), []);
  assert.match(con(null, TODAS, true).join(), /a contar le falta decir "niveles"/);
  // Uno de la base también, y lo dice el camino que lo usa.
  assert.deepEqual(con("marcados", TODAS, false, {}), []);
  const errores = con("marcados", TODAS, true, {});
  assert.equal(errores.length, 1, errores.join("\n"));
  assert.match(errores[0], /leer\/materia\.json: a leer le falta decir "niveles"/);
});

test("los previos alternativos: existen y no hacen ciclos, siempre; coinciden con los de la base, con los niveles prendidos", (t) => {
  const deTramo = (id, xs) => (p) => { p.tramos.find((m) => m.id === id).requiere_con_niveles = xs; };
  const errores = (x) => validar(t, x).errores.filter((e) => /niveles prendidos/.test(e) && !/le falta decir/.test(e));
  const plan = leer(join(tools, "ejemplo/camino.json")).tramos, comun = plan.find((m) => m.desde).id, propio = plan.find((m) => !m.desde && m.id === "contar").id;
  for (const prendidos of [false, true]) {
    assert.match(errores({ prendidos, plan: deTramo(propio, ["nada"]) }).join(), /contar requiere nada con los niveles prendidos \(requiere_con_niveles\), y nada no está en el camino/);
    assert.match(errores({ prendidos, plan: (p) => { deTramo(propio, [comun])(p); deTramo(comun, [propio])(p); } }).join(), /ciclo de correlativas con los niveles prendidos/);
    assert.match(errores({ prendidos, planBase: (p) => { p.tramos ??= p.materias; } }).join(), /^$/);
  }
  // La base pide un tramo solo con los niveles prendidos: el camino también lo tiene que pedir.
  const planBase = (p) => { (p.tramos ?? p.materias).find((m) => m.id === comun).requiere_con_niveles = [propio]; };
  const sinPedir = (p) => { const m = p.tramos.find((x) => x.id === comun); m.requiere = []; p.tramos.find((x) => x.id === propio).requiere = []; };
  assert.deepEqual(errores({ plan: sinPedir, planBase }), []);
  assert.match(errores({ prendidos: true, plan: sinPedir, planBase }).join(), /con los niveles prendidos, leer requiere contar en .*en el camino también tiene que pedirlo/);
  assert.deepEqual(errores({ prendidos: true, plan: (p) => { sinPedir(p); deTramo(comun, [propio])(p); }, planBase }), []);
  assert.deepEqual(vuelta(new Map([["a", ["b"]], ["b", ["c", "b"]], ["c", ["a"]]]), "a"), ["a", "b", "c", "a"]);
  assert.equal(vuelta(new Map([["a", ["b"]], ["b", ["b"]]]), "a"), null);
});

test("los previos alternativos de una clase: la reemplazan para la regla de esencial y profundizar, y tienen que existir", (t) => {
  const con = (extra, x = {}) => {
    const r = validar(t, x), ruta = join(r.camino, CLASE3);
    writeFileSync(ruta, JSON.stringify({ ...leer(ruta), ...extra }));
    return validarContenido(r.camino, undefined, r.bases, true, { niveles: x.prendidos }).errores.filter((e) => !/le falta decir/.test(e));
  };
  const niveles = { 1: "profundizar", 2: "esencial", 3: "esencial" };
  assert.equal(con({ requiere: ["contar/01"] }, { niveles }).length, 1);
  assert.deepEqual(con({ requiere: ["contar/01"], requiere_con_niveles: ["contar/02"] }, { niveles }), []);
  assert.match(con({ requiere: [], requiere_con_niveles: ["contar/01"] }, { niveles }).join(), /contar\/03 es esencial y requiere contar\/01/);
  assert.match(con({ requiere_con_niveles: ["contar/09"] }).join(), /contar\/03 requiere contar\/09 con los niveles prendidos .*esa clase no existe/);
  assert.match(con({ requiere_con_niveles: ["contar/03"] }).join(), /ciclo de clases con los niveles prendidos .*contar\/03 → contar\/03/);
  // Una de la base se busca solo con los niveles prendidos. Una para profundizar puede pedir una de un tramo que el suyo no pide.
  assert.deepEqual(con({ requiere_con_niveles: ["leer/09"] }), []);
  assert.match(con({ requiere_con_niveles: ["leer/09"] }, { prendidos: true }).join(), /requiere leer\/09/);
  assert.deepEqual(con({ requiere_con_niveles: ["leer/01"] }, { prendidos: true, niveles: { 3: "profundizar" } }), []);
});

test("el nivel de una pregunta se acepta en la prueba, con un valor de los dos", (t) => {
  const { bases, deBase } = validar(t, {});
  const ruta = join(bases[0].dir, "materias/leer/evaluacion/verdadero-falso.json"), banco = leer(ruta);
  const con = (nivel) => { writeFileSync(ruta, JSON.stringify({ ...banco, preguntas: banco.preguntas.map((p) => ({ ...p, nivel })) })); return deBase().errores; };
  assert.deepEqual(con("profundizar"), []);
  assert.notDeepEqual(con("otro"), []);
});

// --- La prueba de un tramo con los niveles prendidos (docs/formato.md)

const BANCO = "materias/leer/evaluacion/verdadero-falso.json";
/** El camino de ejemplo con los niveles declarados, y el banco de la prueba de «leer» cambiado por fn. */
const conPrueba = (t, prendidos, fn, tramo = () => {}) => {
  const tmp = mkdtempSync(join(tmpdir(), "prueba-"));
  t.after(() => rmSync(tmp, { recursive: true }));
  for (const x of ["ejemplo", "ejemplo-base"]) cpSync(join(tools, x), join(tmp, x), { recursive: true });
  const cambiar = (ruta, f) => { const x = leer(join(tmp, ruta)); f(x); writeFileSync(join(tmp, ruta), JSON.stringify(x)); };
  for (const id of ["contar", "medir"]) cambiar(`ejemplo/tramos/${id}/tramo.json`, (m) => { m.niveles = "sin-cambios"; });
  cambiar("ejemplo-base/materias/leer/materia.json", (m) => { m.niveles = "sin-cambios"; tramo(m); });
  cambiar(`ejemplo-base/${BANCO}`, (b) => { for (const q of b.preguntas) fn(q); });
  const plan = leer(join(tmp, "ejemplo-base/base.json")), base = join(tmp, "ejemplo-base");
  const bases = [{ dir: base, repo: plan.repo, base: { ...plan, materias: plan.tramos ?? plan.materias } }];
  const camino = validarContenido(join(tmp, "ejemplo"), undefined, bases, true, { niveles: prendidos }), deBase = validarContenido(base, undefined, bases);
  return { errores: [...camino.errores, ...deBase.errores], avisos: [...camino.avisos, ...deBase.avisos].filter((a) => /armar la prueba/.test(a)) };
};

test("«clase» en las preguntas es optativa con los niveles apagados: el contenido de hoy vale, sin avisos nuevos", (t) => {
  assert.deepEqual(conPrueba(t, false, (q) => { delete q.clase; }), { errores: [], avisos: [] });
  assert.deepEqual(conPrueba(t, false, () => {}), { errores: [], avisos: [] });
  // Si algunas ya la dicen, avisa las que faltan y no corta.
  const { errores, avisos } = conPrueba(t, false, (q) => { if (q.id === "vf-dice-01") delete q.clase; });
  assert.deepEqual(errores, []);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /falta "clase", el número de la clase que pregunta, en vf-dice-01/);
  // Y si está, tiene que ser un número de clase.
  for (const clase of ["1", 0, 1.5, null]) assert.ok(conPrueba(t, false, (q) => { q.clase = clase; }).errores.length, JSON.stringify(clase));
});

test("prendidos, la prueba que no se puede armar corta, también la de un tramo común, y dice por qué", (t) => {
  assert.deepEqual(conPrueba(t, true, () => {}).errores, []);
  const { errores } = conPrueba(t, true, (q) => { delete q.clase; });
  assert.ok(errores.length >= 2);
  for (const e of errores) assert.match(e, /leer\/evaluacion\/verdadero-falso\.json: con los niveles prendidos no se puede armar la prueba: en el criterio vf-(dice|ver) falta "clase"/);
  assert.match(conPrueba(t, true, (q) => { if (q.id !== "vf-ver-01") return; q.nivel = "profundizar"; }, (m) => { m.evaluacion.verdadero_falso.por_criterio = 3; }).errores.join("\n"), /el criterio vf-ver tiene 2 pregunta\(s\) esencial\(es\), y cada intento sortea 3/);
});

test("prendidos, la prueba de un tramo propio del camino que no se puede armar también corta", (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "propio-"));
  t.after(() => rmSync(tmp, { recursive: true }));
  const { niveles } = conNiveles(tmp), ruta = join(niveles, "tramos/sin-nivel/evaluacion/verdadero-falso.json"), banco = leer(ruta);
  const errores = () => validarContenido(niveles, undefined, [], true, { niveles: true }).errores.filter((e) => /armar la prueba/.test(e));
  assert.deepEqual(errores(), []);
  for (const q of banco.preguntas) delete q.clase;
  writeFileSync(ruta, JSON.stringify(banco));
  assert.equal(errores().length, 2);
  for (const e of errores()) assert.match(e, /sin-nivel\/evaluacion\/verdadero-falso\.json: con los niveles prendidos no se puede armar la prueba: en el criterio vf-(dice|ver) falta "clase"/);
});

test("prendidos, un banco mal formado de un tramo común da el mismo error que al validar su base, y no corta el validador", (t) => {
  const dos = (prendidos, fn, tramo) => conPrueba(t, prendidos, fn, tramo).errores.map((e) => e.replace(/^.*?ejemplo-base/, "ejemplo-base"));
  const una = (cambio) => (q) => { if (q.id === "vf-ver-01") cambio(q); };
  for (const cambio of [(q) => { delete q.id; }, (q) => { delete q.opciones; }, (q) => { q.id = 7; }, (q) => { q.opciones.pop(); }]) {
    const deBase = dos(false, una(cambio));
    assert.ok(deBase.length);
    // Una vez la dice el camino y otra, la base.
    assert.deepEqual(dos(true, una(cambio)), [...deBase, ...deBase]);
  }
  // Y una evaluación mal declarada, tampoco lo corta.
  assert.ok(dos(true, () => {}, (m) => { m.evaluacion.verdadero_falso.criterios = {}; }).some((e) => /verdadero_falso\/criterios/.test(e)));
});

test("los niveles no sacan un tramo entero de lo que pide el camino", (t) => {
  const plan = (requiere_con_niveles) => [{ id: "a", requiere: [] }, { id: "b", requiere: ["a"], ...(requiere_con_niveles ? { requiere_con_niveles } : {}) }];
  const clases = (nivel) => new Map([["a/01", { nivel }], ["a/02", { nivel: "profundizar" }], ["b/01", { nivel: "profundizar" }]]);
  assert.deepEqual(salenDelEsquema(plan(), clases("esencial")), []);
  assert.deepEqual(salenDelEsquema(plan(), clases(undefined)), []);
  assert.deepEqual(salenDelEsquema(plan([]), clases("esencial")), [{ id: "a", motivo: "nadie-lo-pide" }]);
  assert.deepEqual(salenDelEsquema(plan(), clases("profundizar")), [{ id: "a", motivo: "todo-profundizar" }], "b no lo pide nadie hoy, así que no sale");
  // En el validador: contar pide a leer, que queda todo para profundizar.
  const { errores } = validar(t, { prendidos: true, enBase: { nivel: "profundizar" } });
  assert.match(errores.join("\n"), /con los niveles prendidos leer deja de ser parte del camino: todas sus clases son para profundizar, y no frenaría a los tramos que lo piden/);
});

test("con_niveles: lo dice el tramo que con los niveles deja de pedirse, con su valor, y solo ese", (t) => {
  const E = "esencial", P = "profundizar";
  // a lo pide b; con los niveles, lo que diga nuevos. c no lo pide nadie, nunca.
  const dice = (niveles, con_niveles, nuevos, quien = "a") => erroresDeConNiveles([{ id: "a", requiere: [] }, { id: "b", requiere: ["a"], ...(nuevos ? { requiere_con_niveles: nuevos } : {}) }, { id: "c", requiere: ["b"] }].map((m) => (m.id === quien && con_niveles ? { ...m, con_niveles } : m)), new Map([...niveles.map((nivel, i) => [`a/0${i + 1}`, { nivel }]), ["b/01", { nivel: E }], ["c/01", { nivel: P }]])).join("\n");
  const R = "recomendado", O = "optativo";
  for (const [niveles, valor, nuevos] of [[[E, P], undefined, undefined], [[E, P], R, []], [[undefined], R, []], [[P, P], O, []], [[P, P], O, undefined]]) assert.equal(dice(niveles, valor, nuevos), "", JSON.stringify([niveles, valor, nuevos]));
  assert.match(dice([E, P], undefined, []), /^con los niveles prendidos a deja de ser parte del camino: .*no lo pide ninguno\. Si es a propósito, ponele "con_niveles": "recomendado"$/);
  assert.match(dice([P, P], undefined, []), /no lo pide ninguno\. .*"con_niveles": "optativo"$/);
  assert.match(dice([P, P]), /^con los niveles prendidos a deja de ser parte del camino: todas sus clases son para profundizar.*"con_niveles": "optativo"$/);
  assert.match(dice([E, P], O, []), /^a dice "con_niveles": "optativo", y no todas sus clases son para profundizar: va "recomendado"$/);
  assert.match(dice([E, P], O), /no todas sus clases son para profundizar: sacalo$/);
  assert.match(dice([P, P], R, []), /^a dice "con_niveles": "recomendado", y todas sus clases son para profundizar: va "optativo"$/);
  assert.match(dice([E, P], R), /^a dice "con_niveles": "recomendado", y con los niveles prendidos lo pide otro tramo/);
  for (const valor of [R, O]) assert.match(dice([E], valor, undefined, "c"), /^c dice "con_niveles": .* ningún tramo lo pide tampoco con los niveles apagados: sacalo$/);
  // Lo pide uno que tampoco se exige: sigue siendo un pedido.
  assert.match(erroresDeConNiveles([{ id: "a", requiere: [], con_niveles: R }, { id: "o", requiere: ["a"], con_niveles: O }, { id: "z", requiere: ["o"] }], new Map([["a/01", { nivel: E }], ["o/01", { nivel: P }], ["z/01", { nivel: E }]])).join(), /^a dice .*lo pide otro tramo/);
});

test("un tramo que solo piden otros que nadie exige tampoco se exige, y el final sigue pidiendo todo lo que se exige", () => {
  const E = "esencial", P = "profundizar", R = "recomendado", O = "optativo", nivel = { logica: E, economia: P, medio: E, otra: E, fin: E };
  // Hoy: economia pide a logica, medio pide a economia, y fin, a todos. Con los niveles, a economia no la pide ninguno.
  const plan = (cambios = {}) => [{ id: "logica", requiere: [], con_niveles: R }, { id: "economia", requiere: ["logica"], requiere_con_niveles: [], con_niveles: O }, { id: "medio", requiere: ["economia"], requiere_con_niveles: [] }, { id: "otra", requiere: ["medio"] }, { id: "fin", requiere: ["logica", "economia", "medio", "otra"], requiere_con_niveles: ["medio", "otra"] }].map((m) => ({ ...m, ...cambios[m.id] }));
  const errores = (cambios) => erroresDeConNiveles(JSON.parse(JSON.stringify(plan(cambios))), new Map(Object.entries(nivel).map(([id, n]) => [`${id}/01`, { nivel: n }])));
  assert.deepEqual(errores(), []);
  // Economía sigue pidiendo a Lógica, y a ella no la exige nadie: con la marca no se ofrece sacarla, y sin la marca es un error igual.
  const pide = { economia: { requiere_con_niveles: undefined } }, sin = { ...pide, logica: { con_niveles: undefined } };
  assert.deepEqual(errores(pide), ['logica dice "con_niveles": "recomendado", y todavía lo pide economia, que no se exige: sacalo de sus previos (requiere_con_niveles)']);
  assert.deepEqual(errores(sin), ['con los niveles prendidos logica deja de ser parte del camino: lo pide solo economia, que tampoco se exige. Si es a propósito, ponele "con_niveles": "recomendado" y sacalo de los previos (requiere_con_niveles) de economia']);
  // Con más de uno en el medio, y sin declarar ninguno, se dicen todos de una vez.
  assert.deepEqual(errores({ ...sin, economia: { requiere_con_niveles: undefined, con_niveles: undefined } }).map((e) => /prendidos (\w+) deja/.exec(e)?.[1]), ["logica", "economia"]);
  // Uno optativo puede quedar entre los previos de otro optativo.
  assert.match(errores({ fin: { requiere_con_niveles: ["otra"] }, otra: { requiere_con_niveles: [] }, medio: { requiere_con_niveles: undefined, con_niveles: R }, economia: { con_niveles: undefined } }).find((e) => /prendidos economia/.test(e)), /lo pide solo medio, que tampoco se exige\. Si es a propósito, ponele "con_niveles": "optativo"$/);
  // Si un tramo que se exige pide a Economía, lo que ella pide se exige.
  const porMedio = { ...pide, medio: { requiere_con_niveles: undefined } };
  assert.match(errores(porMedio).join(), /^logica dice .*lo pide otro tramo: sacalo, o/);
  assert.deepEqual(errores({ ...porMedio, logica: { con_niveles: undefined }, fin: { requiere_con_niveles: ["logica", "medio", "otra"] } }), []);
  // El final los sigue nombrando a todos: uno que se exige por medio de otro no alcanza, porque el mapa dejaría de mostrarlo como el final.
  assert.deepEqual(errores({ fin: { requiere_con_niveles: ["otra"] } }), ["fin pide hoy todos los demás tramos y, con los niveles prendidos, no pide medio, que se exige: sumalo a su requiere_con_niveles"]);
  assert.match(errores({ ...porMedio, logica: { con_niveles: undefined }, fin: { requiere_con_niveles: ["otra"] } }).join(), /no pide logica, medio, que se exigen: sumalos a su/);
});

test("con_niveles en el validador: sin declararlo corta, declarado vale, apagado no se mira, y en la base no va", (t) => {
  const con = (valor) => (p) => { const m = p.tramos.find((x) => x.id === "leer"); if (valor) m.con_niveles = valor; };
  const suyos = (x) => validar(t, x).errores.filter((e) => /con_niveles|deja de ser parte/.test(e));
  const enBase = { nivel: "profundizar" };
  assert.equal(suyos({ prendidos: true, enBase }).length, 1);
  assert.deepEqual(suyos({ prendidos: true, enBase, plan: con("optativo") }), []);
  assert.match(suyos({ prendidos: true, enBase, plan: con("recomendado") }).join(), /camino\.json: leer dice "con_niveles": "recomendado".*va "optativo"/);
  for (const valor of ["optativo", "recomendado"]) assert.deepEqual(suyos({ enBase, plan: con(valor) }), [], "apagado, no se mira");
  for (const prendidos of [false, true]) assert.match(validar(t, { prendidos, enBase, plan: con("otra") }).errores.join("\n"), /con_niveles: tiene que ser "optativo" o "recomendado", y es "otra"/);
  assert.match(validar(t, { planBase: (p) => { (p.tramos ?? p.materias)[0].con_niveles = "optativo"; } }).deBase().errores.join("\n"), /base\.json\/materias\/0: must NOT have additional properties/);
});

test("el camino ficticio con un tramo optativo y uno recomendado vale prendido solo si los declara", (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "opciones-"));
  t.after(() => rmSync(tmp, { recursive: true }));
  const errores = (declara, niveles) => validarContenido(caminoConOptativos(join(tmp, `${declara}`), declara), undefined, [], true, { niveles }).errores;
  assert.deepEqual([errores(true, true), errores(true, false), errores(false, false)], [[], [], []]);
  assert.deepEqual(errores(false, true).map((e) => /: con los niveles prendidos (\w+) deja de ser parte .*"con_niveles": "(\w+)"$/.exec(e)?.slice(1)), [["sugerido", "recomendado"], ["aparte", "optativo"], ["suelto", "optativo"], ["libre", "optativo"]]);
});
