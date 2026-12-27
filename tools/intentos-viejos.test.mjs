// Qué cuenta un intento cuando la evaluación cubría otras clases (loQueCuenta en site/src/lib/versiones.ts; docs/evaluacion.md, «Qué
// cuenta si la evaluación cambió»). Un intento vale para lo que cubría; una aprobación guardada se conserva. Los datos son inventados.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conAlcance, faltaParaAprobar, marcasNuevas } from "../site/src/lib/aprobacion.ts";
import { avanceDeCarrera } from "../site/src/lib/avance.ts";
import { juntar, leerArchivo } from "../site/src/lib/llevar.ts";
import { colaDeRepaso, resultadosCasos } from "../site/src/lib/repaso.ts";
import { avisoDePrueba, datosDeHoy, intentosDeHoy, loQueCuenta, marcasConVersiones, posicionesPara, reglaDeVersion } from "../site/src/lib/versiones.ts";

const de = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), DIA = (n) => `2026-12-${String(n).padStart(2, "0")}T15:00:00.000Z`;
const PARES = [{ caso: "A", variante: "A2" }];
/** Una evaluación con un criterio de dos casillas. Sin clases, cubre el tramo entero. */
const cubre = (clases, mas = {}) => ({ verdaderoFalso: true, pares: PARES, criterios: [{ logrado: [0, 1], destacado: [] }], esenciales: [0], ...(clases ? { clases } : {}), ...mas });
/** Una versión con esas clases en la prueba. tramo: las que cubre la evaluación, si no es el tramo entero. */
const version = (numero, medidas, { tramo, ids = ["c01", "c02"], logrado = ids, pares = PARES, total = 20, aprueba = 16, minimo = 2, criterios = ["vf-uno"] } = {}) =>
  ({ version: numero, ids, criterios: [{ logrado, destacado: [] }], esenciales: [1], pares, prueba: { total, aprueba, minimo_por_criterio: minimo, criterios, ...(medidas ? { clases: medidas } : {}) }, ...(tramo ? { clases: tramo } : {}) });
const conVersiones = (versiones, sin_version = versiones[0].version) => ({ ...reglaDeVersion(versiones.at(-1)), posiciones: { sin_version, versiones } });

const prueba = (dia, mas = {}) => ({ fecha: DIA(dia), puntaje: 16, total: 20, aprueba: 16, aprobado: true, ...mas });
const caso = (id, dia, mas = {}, v = "") => ({ id: `${id}-${dia}${v && `~v${v}`}`, caso: id, fecha: DIA(dia), casillas: { 0: "una frase", 1: "otra" }, confianza: [], ...mas });
const casos = (dia, mas, v) => [caso("A", dia, mas, v), caso("A2", dia + 1, mas, v)];
/** Todo lo que pide una evaluación, dicho por cada intento. */
const todo = (dia, clases) => ({ vf: [prueba(dia, { cubre: clases })], intentos: casos(dia, { cubre: clases }) });

/** Lo que hace el sitio al entrar: guarda lo que haya que guardar y dice cómo queda el tramo. Son 15 clases, sin terminar. */
function entrar(regla, { vf = [], intentos = [], marcas = [] }) {
  const nuevas = marcasConVersiones(regla, vf, intentos, marcas), guardadas = nuevas ?? marcas;
  const datos = datosDeHoy(regla, vf, intentos, guardadas, avisoDePrueba(regla, vf, guardadas, intentos));
  const plan = [{ id: "t", titulo: "T", paso: 1, requiere: [], href: "/t/", ambito: "x", clasesEnPrograma: 15, clases: de(1, 15).map((numero) => ({ id: `t/${numero}`, numero, pasos: 1 })), evaluacion: regla }, { id: "sigue", titulo: "S", paso: 2, requiere: ["t"], href: "/s/", ambito: "x", clasesEnPrograma: 1, clases: [{ id: "s/1", numero: 1, pasos: 1 }] }];
  const avance = avanceDeCarrera(plan, () => 0, (_, id) => (id === "t" ? { desafios: [], ...datos } : undefined)), a = avance.get("t");
  return { falta: faltaParaAprobar(regla, datos), marcas: guardadas, estado: a.estado, tramo: a.tramo?.aprobado, sinAlcance: !!a.sinAlcance, habilita: avance.get("sigue").estado === "disponible", aviso: datos.avisoPrueba };
}
const LAS_DOS = ["verdadero-falso", "casos"];

test("ampliar la evaluación: lo rendido antes no aprueba la nueva, y lo guardado queda", () => {
  const antes = todo(1, de(1, 7)), { marcas } = entrar(cubre(de(1, 7)), antes);
  assert.deepEqual(marcas.map((m) => m.clases), [de(1, 7)]);
  for (const [que, ahora] of [["a las clases 1 a 10", de(1, 10)], ["al tramo entero", undefined]])
    for (const suyas of [marcas, []]) {
      const r = entrar(cubre(ahora), { ...antes, marcas: suyas });
      assert.deepEqual([r.falta, r.marcas, r.estado], [LAS_DOS, suyas, "en-curso"], que);
    }
});

test("ampliar y después reducir: vuelve a valer lo que cubría todo lo de hoy", () => {
  const antes = todo(1, de(1, 7)), uno = entrar(cubre(de(1, 7)), antes);
  const dos = entrar(cubre(de(1, 10)), { ...antes, marcas: uno.marcas });
  assert.deepEqual([dos.falta, dos.tramo], [LAS_DOS, false]);
  const tres = entrar(cubre(de(1, 7)), { ...antes, marcas: dos.marcas });
  assert.deepEqual([tres.falta, tres.tramo, tres.marcas], [[], true, uno.marcas]);
  // Lo que cubría más sirve para menos, también si nunca había entrado.
  assert.deepEqual(entrar(cubre(de(1, 7)), todo(1, de(1, 10))).falta, []);
});

test("cambiar unas clases por otras, con la misma cantidad: se comparan las clases, no cuántas son", () => {
  const antes = todo(1, de(1, 7)), { marcas } = entrar(cubre(de(1, 7)), antes);
  assert.deepEqual(entrar(cubre(de(2, 8)), { ...antes, marcas }).falta, LAS_DOS);
  const r = conVersiones([version("1", de(1, 7), { tramo: de(1, 7) }), version("2", de(2, 8), { tramo: de(2, 8) })]);
  assert.deepEqual(entrar(r, { vf: [prueba(1)], intentos: casos(1) }).falta, LAS_DOS, "también si lo dice solo la versión");
});

test("la evaluación cubría el tramo entero y el plan crece: sigue valiendo, sin decir que se evaluó lo que se sumó", () => {
  const { marcas, estado } = entrar(cubre(), todo(1, "todo"));
  assert.deepEqual([marcas.map((m) => m.clases), estado], [[undefined], "aprobada"]);
  // Con otra versión para la clase que se sumó: el tramo queda aprobado con la anterior, y la prueba vieja no vale por la de hoy.
  const r = conVersiones([version("1", de(1, 14), { criterios: ["vf-uno"] }), version("2", de(1, 15), { total: 24, aprueba: 20, criterios: ["vf-uno", "vf-dos"] })]);
  const suyo = entrar(r, todo(1, "todo"));
  assert.deepEqual([suyo.falta, suyo.estado, suyo.habilita, suyo.aviso], [[], "aprobada", true, { tipo: "anterior", clases: de(1, 14) }]);
});

test("la prueba y los casos de versiones distintas: cada parte cuenta solo para lo que cubría", () => {
  const viejo = todo(1, de(1, 7)), nuevo = todo(5, de(1, 10));
  assert.deepEqual(entrar(cubre(de(1, 10)), { vf: viejo.vf, intentos: nuevo.intentos }).falta, ["verdadero-falso"]);
  assert.deepEqual(entrar(cubre(de(1, 10)), { vf: nuevo.vf, intentos: viejo.intentos }).falta, ["casos"]);
  const r = conVersiones([version("1", de(1, 7), { total: 28, aprueba: 23 }), version("2", de(1, 15), { total: 60, aprueba: 49 })]);
  const mezcla = { vf: [prueba(1, { puntaje: 23, total: 28, aprueba: 23 })], intentos: casos(5, { cubre: "todo" }, "2") };
  const sin = entrar(r, mezcla);
  assert.deepEqual([sin.falta, sin.marcas, sin.estado], [["verdadero-falso"], [], "en-curso"], "sin nada guardado, no se crea un aprobado");
  const con = entrar(r, { ...mezcla, marcas: [{ fecha: DIA(2), sinCubre: true }] });
  assert.deepEqual([con.estado, con.habilita, con.marcas.length], ["aprobada", true, 1], "uno ya guardado se conserva");
});

test("un aprobado guardado se conserva con lo que habilita, y dice si no se sabe qué cubría", () => {
  const sinSaber = [{ fecha: DIA(2), sinCubre: true }];
  for (const clases of [undefined, de(1, 7), de(1, 10)]) {
    const r = entrar(cubre(clases), { marcas: sinSaber });
    assert.deepEqual([r.estado, r.habilita, r.sinAlcance, r.marcas], ["aprobada", true, true, sinSaber], String(clases));
  }
  assert.equal(entrar(cubre(), { marcas: [{ fecha: DIA(2) }] }).sinAlcance, false, "una comprobada no lo dice");
  // Si se sabe qué clases cubría su prueba, eso es lo que se dice.
  const r = conVersiones([version("1", de(1, 7), { total: 28, aprueba: 23 }), version("2", de(1, 15), { total: 60, aprueba: 49 })]);
  const { sinAlcance, aviso } = entrar(r, { marcas: [{ ...sinSaber[0], prueba: { fecha: DIA(1), puntaje: 23, total: 28, aprueba: 23 } }] });
  assert.deepEqual([sinAlcance, aviso], [false, { tipo: "anterior", clases: de(1, 7) }]);
  // La marca de una parte no aprueba otra: ni la de más clases ni con los casos de otra versión.
  assert.deepEqual(entrar(cubre(de(1, 10)), { marcas: [{ fecha: DIA(2), clases: de(1, 7) }], intentos: casos(5, { cubre: de(1, 10) }) }).falta, ["verdadero-falso"]);
});

test("un intento que no dice qué cubría: cuenta si nada muestra que la evaluación cambió", () => {
  const callado = { vf: [prueba(1)], intentos: casos(1) };
  const { falta, marcas, sinAlcance } = entrar(cubre(), callado);
  assert.deepEqual([falta, marcas.map((m) => m.sinCubre), sinAlcance], [[], [true], true], "como siempre, y lo dice");
  assert.deepEqual(entrar(cubre(), { ...callado, marcas: [{ fecha: DIA(1), clases: de(1, 7) }] }).falta, LAS_DOS, "una aprobación de menos clases");
  assert.deepEqual(entrar(cubre(), { vf: [...callado.vf, prueba(1, { cubre: de(1, 7) })], intentos: callado.intentos }).falta, LAS_DOS, "otro intento que cubría menos");
});

test("si no se sabe de qué versión es, tiene que valer con todas las posibles, y la fecha no decide", () => {
  // Las dos primeras tienen la misma prueba y otras clases. Las versiones empezaron a anotarse en la 2.
  const mapa = (ultima) => conVersiones([version("1", de(1, 7)), version("2", de(1, 10)), ...ultima], "2");
  for (const dia of [1, 28]) assert.deepEqual(entrar(mapa([]), { vf: [prueba(dia)], intentos: casos(3, { cubre: "todo" }, "2") }).falta, ["verdadero-falso"], `el ${dia}`);
  assert.deepEqual(entrar(mapa([]), { vf: [prueba(1, { version: "2" })], intentos: casos(3, { cubre: "todo" }, "2") }).falta, [], "si la dice, sí");
  assert.deepEqual(entrar(mapa([version("3", de(1, 7), { total: 12, aprueba: 9 })]), { vf: [prueba(1)], intentos: casos(3) }).falta, [], "las dos cubrían lo de hoy");
  // Lo que dice qué cubría manda sobre no decir la versión: solo pudo ser de la que cubría eso.
  const dichas = conVersiones([version("1", de(1, 7), { tramo: de(1, 7) }), version("2", de(1, 10), { tramo: de(1, 10) })], "1");
  assert.deepEqual([de(1, 10), de(1, 7), de(2, 8)].map((x) => entrar(dichas, todo(3, x)).falta), [[], LAS_DOS, LAS_DOS]);
  assert.deepEqual(entrar(mapa([]), { vf: [prueba(1, { version: "9" })], intentos: casos(3, { cubre: "todo" }, "2") }).falta, ["verdadero-falso"], "una que esta página no conoce");
  assert.deepEqual(entrar(mapa([]), { vf: [prueba(1, { total: 99 })], intentos: casos(3, { cubre: "todo" }, "2") }).falta, ["verdadero-falso"], "no coincide con ninguna");
  assert.deepEqual(entrar(conVersiones([version("1", de(1, 15))]), { vf: [prueba(1, { version: "9" })], intentos: casos(3) }).falta, ["verdadero-falso"], "tampoco si acá la evaluación no cambió nunca");
  // Si el intento dice que cubría menos que su versión, vale lo que dice, y no se le dice que no hace falta hacer la de hoy.
  const menos = conVersiones([version("1", de(1, 10)), version("2", de(1, 7), { tramo: de(1, 7), total: 12, aprueba: 9 })]);
  const raro = entrar(menos, { vf: [prueba(1, { version: "1", cubre: de(1, 5) })], intentos: casos(3) }), bien = entrar(menos, { vf: [prueba(1, { version: "1" })], intentos: casos(3) });
  assert.deepEqual([raro.falta, raro.aviso, bien.falta, bien.aviso], [["verdadero-falso"], undefined, [], { tipo: "mas" }]);
});

test("una casilla que cambió de lugar: el caso sin versión cuenta solo si cumple leído con cualquiera de las posibles", () => {
  // En la 1, las posiciones 0 y 1 son c01 y c02. En la 2, c03 y c01: leído así, le falta c02.
  const uno = version("1", de(1, 15)), dos = version("2", de(1, 15), { ids: ["c03", "c01", "c02"], logrado: ["c01", "c02"] });
  const vf = [prueba(1)];
  assert.deepEqual(entrar(conVersiones([uno, dos], "1"), { vf, intentos: casos(1) }).falta, [], "es de la 1: la 2 ya anotaba la suya");
  for (const versiones of [[uno, dos, { ...uno, version: "3" }], [dos, uno, { ...uno, version: "3" }].map((v, i) => ({ ...v, version: String(i + 1) }))]) assert.deepEqual(entrar(conVersiones(versiones, "2"), { vf, intentos: casos(1) }).falta, ["casos"], "pudo ser de cualquiera de las dos");
  // Con tres casillas solo pudo ser de la 2: en la 1 había dos, y leído con ella no alcanzaría.
  const corta = version("1", de(1, 15), { ids: ["c09", "c01"] }), llenos = casos(1).map((i) => ({ ...i, casillas: { 0: "a", 1: "b", 2: "c" } }));
  assert.deepEqual(entrar(conVersiones([corta, dos], "2"), { vf, intentos: llenos }).falta, []);
});

test("cuatro reglas para la misma prueba: 16 de 20 conserva la prueba, y el tramo se aprueba solo si vale con todas", () => {
  // La primera regla no pedía casos. Las otras cambian el mínimo o no dicen qué clases medían. Quien no dice su versión pudo rendir con cualquiera.
  const criterios = ["vf-1", "vf-2", "vf-3", "vf-4", "vf-5"], v = (n, clases, minimo, mas) => version(n, clases, { criterios, minimo, ...mas });
  const r = conVersiones([v("1", undefined, 1, { pares: [] }), v("2", undefined, 1), v("3", de(1, 15), 1), v("4", de(1, 15), 2)], "4");
  const vacia = { exportado: DIA(17), alumno: { nombre: "x" }, pasos: [], entregas: [] }, S = JSON.stringify, K = "gufa:x:t/evaluacion";
  const deArchivo = JSON.parse(leerArchivo(S({ ...vacia, autoevaluaciones: [{ carrera: "x", clase: "t/evaluacion", pregunta: "verdadero-falso-aprobado", respuesta: S(prueba(15)), correcta: true }] }))[K]).intentos;
  const porLlave = JSON.parse(juntar({ [K]: S({ intentos: [prueba(25, { puntaje: 9, aprobado: false, version: "4" })] }) }, { [K]: S({ intentos: [prueba(15)] }) }).avance[K]).intentos;
  for (const [que, vf] of Object.entries({ "del 15": [prueba(15)], "del 25": [prueba(25)], "sin fecha creíble": [prueba(1, { fecha: "1970-01-01T00:00:00.000Z" })], "del respaldo de la cuenta vieja": deArchivo, "de otro dispositivo": porLlave })) {
    assert.ok(vf.length, que);
    const sin = entrar(r, { vf });
    // Dos de las cuatro no dicen qué clases medían: vale de entero a entero, y se avisa que no quedó registrado con cuál fue.
    assert.deepEqual([sin.falta, sin.marcas, sin.estado, sin.aviso], [["casos"], [], "en-curso", { tipo: "desconocida" }], que);
    const con = entrar(r, { vf, marcas: [{ fecha: DIA(15), sinCubre: true }] });
    assert.deepEqual([con.falta, con.estado, con.habilita], [[], "aprobada", true], `${que}, con el tramo ya aprobado`);
    const si = entrar(r, { vf, intentos: casos(16) });
    assert.deepEqual([si.falta, si.marcas.length, si.estado], [[], 1, "aprobada"], `${que}, y los dos casos: vale con todas`);
  }
  // Si dice que es de la primera, se sabe: esa no pedía casos.
  assert.deepEqual(entrar(r, { vf: [prueba(15, { version: "1" })] }).estado, "aprobada");
  assert.deepEqual(entrar(r, { vf: [prueba(25, { aprobado: false, minimo: 2, criterios: 5 })], intentos: casos(16) }).falta, ["verdadero-falso"], "desaprobada, no cuenta");
});

test("lo que llega tarde cuenta para lo que cubría: no aprueba la nueva ni toca lo guardado", () => {
  const S = JSON.stringify, K = "gufa:x:t/evaluacion", viejo = todo(1, de(1, 7)), nuevo = todo(5, de(1, 10));
  const guardar = ({ vf, intentos, marcas }) => ({ [K]: S({ intentos: vf }), [`${K}:intentos`]: S({ intentos }), ...(marcas ? { [`${K}:aprobada`]: S({ marcas }) } : {}) });
  const leer = (a) => ({ vf: JSON.parse(a[K]).intentos, intentos: JSON.parse(a[`${K}:intentos`]).intentos, marcas: JSON.parse(a[`${K}:aprobada`] ?? '{"marcas":[]}').marcas });
  // Acá rindió solo la prueba nueva; de otro dispositivo llegan los casos viejos.
  const juntos = leer(juntar(guardar({ vf: nuevo.vf, intentos: [] }), guardar(viejo)).avance);
  assert.deepEqual([juntos.vf.length, juntos.intentos.length], [2, 2]);
  const tarde = entrar(cubre(de(1, 10)), juntos);
  assert.deepEqual([tarde.falta, tarde.marcas], [["casos"], []]);
  // Una pestaña vieja guarda su aprobación de las clases 1 a 7: llega y queda, sin aprobar la nueva ni pisar la que ya había.
  const suya = entrar(cubre(de(1, 7)), viejo).marcas, mia = entrar(cubre(de(1, 10)), nuevo).marcas;
  const llega = leer(juntar(guardar({ ...nuevo, marcas: mia }), guardar({ ...viejo, marcas: suya })).avance);
  assert.deepEqual(entrar(cubre(de(1, 10)), llega).falta, []);
  assert.deepEqual(llega.marcas.map((m) => m.clases).sort((a, b) => a.length - b.length), [de(1, 7), de(1, 10)]);
  assert.deepEqual(entrar(cubre(de(1, 10)), { ...viejo, marcas: suya }).falta, LAS_DOS);
});

test("una versión que cubría el tramo entero cuando el plan era más corto no vale para una que cubre algunas clases más", () => {
  // Como la escribe tools/versiones.mjs: nombraba las 7 del plan de ese día, y sus intentos dicen «todo».
  const crudas = [{ ...version("1", de(1, 7), { tramo: de(1, 7) }), entero: true }, version("2", de(1, 10), { tramo: de(1, 10), criterios: ["vf-uno", "vf-dos"], total: 28, aprueba: 24 })];
  const posiciones = posicionesPara({ sin_version: "1", versiones: crudas }, false), r = { ...reglaDeVersion(posiciones.versiones.at(-1)), posiciones };
  assert.deepEqual(posiciones.versiones.map((v) => [v.clases, v.cubria]), [[undefined, de(1, 7)], [de(1, 10), undefined]]);
  const nueva = prueba(9, { total: 28, puntaje: 28, aprueba: 24, cubre: de(1, 10), version: "2" });
  const con = entrar(r, { vf: [nueva], intentos: casos(1, { cubre: "todo" }, "1") });
  assert.deepEqual([con.falta, con.marcas, con.tramo], [["casos"], [], false]);
  // Si no nombra sus clases, son las que medía su prueba.
  const sinNombrar = (medidas) => entrar(conVersiones([version("1", medidas), crudas[1]]), { vf: [nueva], intentos: casos(1, { cubre: "todo" }, "1") }).falta;
  assert.deepEqual([sinNombrar(de(1, 7)), sinNombrar(de(1, 15))], [["casos"], []]);
  // Si la de hoy también cubre el tramo entero, sigue valiendo: el plan creció.
  const entera = posicionesPara({ sin_version: "1", versiones: [crudas[0], { ...version("2", de(1, 7), { tramo: de(1, 10) }), entero: true }] }, false);
  assert.equal(entrar({ ...reglaDeVersion(entera.versiones.at(-1)), posiciones: entera }, { vf: [prueba(1, { cubre: "todo", version: "1" })], intentos: casos(1, { cubre: "todo" }, "1") }).estado, "aprobada");
  // Al revés, achicada: la que cubría esas 7 y más vale para menos.
  const menos = posicionesPara({ sin_version: "1", versiones: [crudas[0], version("2", de(1, 5), { tramo: de(1, 5) })] }, false);
  assert.deepEqual(entrar({ ...reglaDeVersion(menos.versiones.at(-1)), posiciones: menos }, { vf: [prueba(1, { cubre: "todo", version: "1" })], intentos: casos(1, { cubre: "todo" }, "1") }).falta, []);
});

test("si una de las dos versiones no dice qué clases medía su prueba, solo vale de entero a entero, y no se dice que se sumó algo", () => {
  const nuevos = casos(3, {}, "2"), una = [prueba(1, { version: "1" })];
  for (const [que, v1, v2] of [["la vieja no lo dice", undefined, de(1, 15)], ["la de hoy no lo dice", de(1, 7), undefined]]) {
    const entera = entrar(conVersiones([version("1", v1), version("2", v2)]), { vf: una, intentos: nuevos });
    assert.deepEqual([entera.falta, entera.aviso, entera.sinAlcance], [[], undefined, true], `${que}: dice que no se sabe qué cubría`);
  }
  // Con una que cubre algunas clases, no alcanza con que los criterios se llamen igual. Lo que cubría su evaluación sí lo dice.
  const parcial = (tramo) => entrar(conVersiones([version("1", undefined, { tramo }), version("2", de(1, 10), { tramo: de(1, 10) })]), { vf: una, intentos: nuevos }).falta;
  assert.deepEqual([parcial(undefined), parcial(de(1, 7)), parcial(de(1, 10))], [["verdadero-falso"], ["verdadero-falso"], []]);
});

test("de entero a entero, positiva: todas las versiones compatibles eran del tramo entero y los criterios son idénticos: vale, y dice que no se sabe qué cubría", () => {
  // Dos versiones posibles, con el mismo total y el mismo puntaje: ninguna dice qué clases medía, y la de hoy sí.
  const iguales = ["vf-uno", "vf-dos"], hoy = version("3", de(1, 15), { criterios: ["vf-dos", "vf-uno"], minimo: 3 });
  const regla = conVersiones([version("1", undefined, { criterios: iguales }), version("2", undefined, { criterios: iguales, minimo: 1 }), hoy], "2");
  const r = entrar(regla, { vf: [prueba(1)], intentos: casos(3, {}, "3") });
  assert.deepEqual([r.falta, r.aviso, r.sinAlcance], [[], undefined, true]);
  // La aprobación no dice qué clases se evaluaron, tampoco las que se sumaron.
  assert.deepEqual(r.marcas.map((m) => [m.clases, m.sinCubre]), [[undefined, true]]);
  // Los casos se piden igual: sin ellos, o con uno solo, falta esa parte.
  for (const intentos of [[], casos(3, {}, "3").slice(0, 1)]) assert.deepEqual(entrar(regla, { vf: [prueba(1)], intentos }).falta, ["casos"]);
});

test("de entero a entero, negativa: si una versión compatible era parcial, o los criterios no son idénticos, no vale", () => {
  const con = (versiones, sin_version) => { const r = entrar(conVersiones(versiones, sin_version), { vf: [prueba(1)], intentos: casos(3, {}, "3") }); return [r.falta, r.marcas, r.aviso?.tipo]; };
  const no = [["verdadero-falso"], [], "desconocida"], hoy = version("3", de(1, 15)), entera = version("1", undefined);
  assert.deepEqual(con([entera, version("2", undefined), hoy], "2")[0], [], "las dos enteras: vale");
  assert.deepEqual(con([entera, version("2", undefined, { tramo: de(1, 7) }), hoy], "2"), no, "una pudo ser de las clases 1 a 7");
  // También si la parcial nombraba todas las clases de hoy: no se presume que era entera.
  assert.deepEqual(con([entera, version("2", undefined, { tramo: de(1, 15) }), { ...hoy, cubria: de(1, 15) }], "2"), no, "una parcial que nombraba todas");
  // Dice que se sumó algo solo si se sabe. Si no, que no quedó registrado qué clases cubría.
  for (const [que, suyos, deHoy, aviso] of [["la misma cantidad, con otros ids", ["vf-uno", "vf-dos"], ["vf-uno", "vf-tres"], "anterior"], ["la de antes tenía uno más", ["vf-uno", "vf-dos"], ["vf-uno"], "sinRegistro"], ["la de hoy tiene uno más", ["vf-uno"], ["vf-uno", "vf-dos"], "anterior"]])
    assert.deepEqual(con([version("1", undefined, { criterios: suyos }), version("3", de(1, 15), { criterios: deHoy })], "1"), [["verdadero-falso"], [], aviso], que);
  // Tampoco si no lo dice ninguna de las dos: no se sabe qué medía el criterio que se sacó, y no se dice que la de hoy no suma nada.
  const ninguna = (deHoy) => { const r = entrar(conVersiones([version("1", undefined, { criterios: ["vf-uno", "vf-dos"] }), version("3", undefined, { criterios: deHoy })]), { vf: [prueba(1)], intentos: casos(3, {}, "3") }); return [r.falta, r.marcas.length, r.aviso]; };
  assert.deepEqual([ninguna(["vf-uno"]), ninguna(["vf-dos", "vf-uno"])], [[["verdadero-falso"], 0, { tipo: "sinRegistro" }], [[], 1, undefined]]);
});

test("si no se sabe qué clases cubría una evaluación del tramo entero, sus intentos no valen para una que cubre algunas", () => {
  const siete = de(1, 7), clasesDe = (r) => r.marcas.map((m) => m.clases ?? "todo");
  // Con versiones: ni la primera ni su prueba dicen qué clases eran. La prueba de hoy está aprobada, así que faltan solo los casos.
  const r = (primera) => conVersiones([version("1", ...primera), version("2", siete, { tramo: siete })]);
  const deHoy = prueba(5, { cubre: siete, version: "2" });
  for (const [que, mas, v] of [["dicen la versión", {}, "1"], ["dicen el tramo entero", { cubre: "todo" }, "1"], ["dicen el tramo entero y no la versión", { cubre: "todo" }, ""], ["no dicen nada", {}, ""]]) {
    const x = entrar(r([undefined]), { vf: [deHoy], intentos: casos(1, mas, v) });
    assert.deepEqual([x.falta, x.marcas, x.tramo], [["casos"], [], false], que);
  }
  // La prueba, tampoco, aunque los criterios sean idénticos.
  const alReves = entrar(r([undefined]), { vf: [prueba(1, { cubre: "todo", version: "1" })], intentos: casos(5, { cubre: siete }, "2") });
  assert.deepEqual([alReves.falta, alReves.marcas, alReves.tramo], [["verdadero-falso"], [], false]);
  // Si se sabe cuáles eran y estaban todas, sí: por la versión o por lo que medía su prueba.
  assert.deepEqual(entrar(r([de(1, 15)]), { vf: [deHoy], intentos: casos(1, { cubre: "todo" }, "1") }).falta, []);
  // Si faltaba una, no.
  assert.deepEqual(entrar(r([de(2, 15)]), { vf: [deHoy], intentos: casos(1, { cubre: "todo" }, "1") }).falta, ["casos"]);

  // Sin versiones: un intento del tramo entero no dice qué clases eran, y muestra que la evaluación cambió.
  const suyo = todo(1, "todo"), hoy = todo(5, siete);
  assert.deepEqual([entrar(cubre(siete), suyo).falta, entrar(cubre(siete), suyo).marcas], [LAS_DOS, []]);
  assert.deepEqual(entrar(cubre(siete), { vf: hoy.vf, intentos: suyo.intentos }).falta, ["casos"]);
  assert.deepEqual(entrar(cubre(siete), { vf: suyo.vf, intentos: hoy.intentos }).falta, ["verdadero-falso"]);
  assert.deepEqual(entrar(cubre(siete), { vf: suyo.vf, intentos: casos(5) }).falta, LAS_DOS, "los que no dicen nada, tampoco");
  assert.deepEqual(clasesDe(entrar(cubre(siete), { vf: [...suyo.vf, ...hoy.vf], intentos: [...suyo.intentos, ...hoy.intentos] })), [siete], "lo de hoy vale igual");

  // La aprobación del tramo que ya estaba guardada se conserva, con lo que habilita.
  const { marcas } = entrar(cubre(), suyo);
  for (const regla of [cubre(siete), r([undefined])]) {
    const x = entrar(regla, { ...suyo, marcas });
    assert.deepEqual([x.marcas, x.estado, x.habilita], [marcas, "aprobada", true]);
  }
});

test("un intento que no es de ninguna versión conocida no cuenta como si fuera de todas", () => {
  const siete = de(1, 7), si = { vf: [prueba(5, { cubre: siete, version: "1" })], intentos: casos(5, { cubre: siete }, "1") }, viejo = { cubre: "todo" };
  // Dicen el tramo entero y no su versión, y las versiones anotadas cubren algunas clases: son de antes de la primera. Sumar el mapa no los hace valer.
  for (const [que, versiones, sin] of [["una parcial", [version("1", siete, { tramo: siete })]], ["dos parciales", [version("1", siete, { tramo: siete }), version("2", siete, { tramo: siete })], "2"],
    // Tampoco son de la 2: desde la 1, el sitio anota la versión.
    ["una entera en el medio", [version("1", siete, { tramo: siete }), version("2", de(1, 15)), version("3", siete, { tramo: siete })]]]) {
    const r = conVersiones(versiones, sin);
    assert.deepEqual(entrar(r, { vf: [prueba(1, viejo)], intentos: casos(1, viejo) }).marcas, [], que);
    assert.deepEqual(entrar(r, { vf: [prueba(1, viejo)], intentos: si.intentos }).falta, ["verdadero-falso"], que);
    assert.deepEqual(entrar(r, { vf: si.vf, intentos: casos(1, viejo) }).falta, ["casos"], que);
    assert.deepEqual(entrar(r, si).falta, [], que);
  }
  // Una prueba con otro total no es de ninguna: no se sabe qué criterios tenía, tampoco de tramo entero a tramo entero.
  for (const mas of [{}, viejo]) {
    const x = entrar(conVersiones([version("1", de(1, 15))]), { vf: [prueba(1, { total: 12, aprueba: 9, ...mas })], intentos: casos(5, { cubre: "todo" }, "1") });
    assert.deepEqual([x.falta, x.marcas, x.aviso], [["verdadero-falso"], [], { tipo: "desconocida" }]);
  }
});

const DESCONOCIDA = { tipo: "desconocida" };

test("una prueba con otro total no cuenta para la de hoy, y no se pierde: con el tramo aprobado, la de hoy es opcional", () => {
  const r = conVersiones([version("1", de(1, 15), { total: 24, aprueba: 20 })]), vieja = prueba(1, { total: 12, aprueba: 9, puntaje: 12 }), datos = { vf: [vieja], intentos: casos(1) };
  const copia = JSON.stringify(datos), sin = entrar(r, datos);
  // Sin marca: faltan la prueba de hoy y nada más, y el aviso dice que la suya estaba aprobada.
  assert.deepEqual([sin.falta, sin.marcas, sin.estado, sin.habilita, sin.aviso], [["verdadero-falso"], [], "en-curso", false, DESCONOCIDA]);
  // Con marca: sigue aprobado, con lo que habilita, y no le falta nada.
  const marcas = [{ fecha: DIA(2), prueba: { fecha: DIA(1), puntaje: 12, total: 12, aprueba: 9 } }], con = entrar(r, { ...datos, marcas });
  assert.deepEqual([con.falta, con.marcas, con.estado, con.habilita, con.aviso], [[], marcas, "aprobada", true, DESCONOCIDA]);
  assert.equal(JSON.stringify(datos), copia, "los intentos no se tocan");
});

test("el plan creció y un intento decía «tramo entero»: sin mapa no cuenta y se explica; con mapa se sabe qué clases eran", () => {
  const siete = de(1, 7), datos = todo(1, "todo"), marcas = [{ fecha: DIA(2), prueba: { ...datos.vf[0], aprobado: undefined } }];
  const sin = entrar(cubre(siete), datos), con = entrar(cubre(siete), { ...datos, marcas });
  assert.deepEqual([sin.falta, sin.marcas, sin.estado, sin.habilita, sin.aviso], [LAS_DOS, [], "en-curso", false, DESCONOCIDA]);
  assert.deepEqual([con.falta, con.marcas, con.estado, con.habilita, con.aviso], [[], marcas, "aprobada", true, DESCONOCIDA]);
  assert.equal(con.tramo, undefined, "conserva el tramo, y no una aprobación de las clases 1 a 7");
  // El control: la versión 1 nombraba las 7 clases que había.
  const p = posicionesPara({ sin_version: "1", versiones: [{ ...version("1", siete, { tramo: siete }), entero: true }, version("2", siete, { tramo: siete })] }, false), mapa = { ...reglaDeVersion(p.versiones[1]), posiciones: p };
  const bien = entrar(mapa, datos);
  assert.deepEqual([bien.falta, bien.estado, bien.habilita, bien.aviso], [[], "aprobada", true, undefined]);
  assert.deepEqual(entrar(mapa, { vf: datos.vf, intentos: casos(5, { cubre: siete }, "2") }).falta, [], "cada parte cuenta para esas clases");
  // Sin mapa, si dice qué clases cubría, el aviso las nombra.
  assert.deepEqual(entrar(cubre(de(1, 10)), todo(1, siete)).aviso, { tipo: "anterior", clases: siete });
});

test("sin versiones, el aviso no dice qué clases medía una prueba si no está comprobado", () => {
  const siete = de(1, 7), diez = de(1, 10), marca = (mas, suya = {}) => ({ fecha: DIA(2), prueba: { fecha: DIA(1), puntaje: 16, total: 20, aprueba: 16, ...suya }, ...mas });
  // Un tramo que decía cubrir de más, sin comprobar o con otra prueba: no se sabe, y Mi avance lo dice.
  for (const m of [marca({ sinCubre: true }, { criterios: 7 }), marca({}, { total: 28 }), marca({})]) {
    const { aprobadas } = conAlcance({ clases: siete, prueba: { total: 20, criterios: 7, aprueba: 16 } }, { vf: [], intentos: [], aprobadas: [m] });
    const x = entrar(cubre(siete), { marcas: aprobadas });
    assert.deepEqual([x.estado, x.sinAlcance, x.aviso], ["aprobada", true, DESCONOCIDA]);
  }
  // Una aprobación sin comprobar nombra las clases de la regla, no las de la prueba. Con una del tramo entero, sigue la frase de que no se sabe.
  assert.deepEqual(entrar(cubre(diez), { marcas: [marca({ clases: siete, sinCubre: true })] }).aviso, DESCONOCIDA);
  const dos = entrar(cubre(diez), { marcas: [marca({ clases: siete, sinCubre: true }), marca({ sinCubre: true })] });
  assert.deepEqual([dos.estado, dos.sinAlcance, dos.aviso], ["aprobada", true, DESCONOCIDA]);
  // Comprobada, sí. Si la prueba dice más clases que su aprobación, van las de la prueba; y si hay varias, la que más cubría.
  const quince = cubre(de(1, 14)), aviso = (...marcas) => entrar(quince, { marcas }).aviso;
  assert.deepEqual(aviso(marca({ clases: siete })), { tipo: "anterior", clases: siete });
  assert.deepEqual(aviso(marca({ clases: siete }, { cubre: diez })), { tipo: "anterior", clases: diez });
  assert.deepEqual(aviso(marca({ clases: diez }), marca({ clases: siete }, { fecha: DIA(5) })), { tipo: "anterior", clases: diez });
  // «Tramo entero» no dice qué clases eran, aunque la aprobación nombre las que se pedían.
  assert.deepEqual(aviso(marca({ clases: siete }, { cubre: "todo" })), DESCONOCIDA);
  assert.deepEqual(aviso(marca({ clases: siete }, { cubre: ["x"] })), { tipo: "anterior", clases: siete });
  // Solo queda la aprobación, y su prueba medía todo lo de hoy: no hay aviso.
  assert.equal(entrar(cubre(diez), { marcas: [marca({ clases: siete }, { cubre: diez })] }).aviso, undefined);
  // La prueba cuenta para la de hoy: no hay aviso, aunque la aprobación guarde una del tramo entero.
  const cuenta = entrar(cubre(siete), { vf: [prueba(1)], marcas: [marca({}, { cubre: "todo" })] });
  assert.deepEqual([cuenta.falta.includes("verdadero-falso"), cuenta.aviso], [false, undefined]);
  // Los casos también muestran que la evaluación cambió: ahí una prueba que no dice qué cubría no cuenta, y se avisa.
  const conCasos = entrar(cubre(diez), { vf: [prueba(1)], intentos: casos(1, { cubre: siete }) });
  assert.deepEqual([conCasos.falta, conCasos.aviso], [LAS_DOS, DESCONOCIDA]);
});

test("sin marca, conserva el tramo solo quien cumplió entera una versión anterior que se sabe cuál es", () => {
  const siete = de(1, 7), r = conVersiones([version("1", de(1, 15)), version("2", siete, { tramo: siete, total: 12, aprueba: 9 })], "2");
  const dela1 = { vf: [prueba(1, { cubre: "todo", version: "1" })], intentos: casos(1, { cubre: "todo" }, "1") }, bien = entrar(r, dela1);
  assert.deepEqual([bien.estado, bien.habilita, bien.tramo], ["aprobada", true, undefined]);
  // Sin clases conocidas en la 1, la aprobación es del tramo y no de las 7 de hoy.
  const nadie = conVersiones([version("1"), version("2", siete, { tramo: siete, total: 12, aprueba: 9 })], "2");
  assert.deepEqual(entrar(nadie, dela1).marcas.map((m) => m.clases), [undefined]);
  assert.ok(bien.marcas.some((m) => !m.clases));
  // Los casos sin versión pudieron ser de la 2, y una prueba con otro total no es de ninguna: no alcanza.
  for (const [que, datos] of [["los casos pudieron ser de la otra", { ...dela1, intentos: casos(1) }], ["la prueba no es de ninguna", { ...dela1, vf: [prueba(1, { total: 30, aprueba: 20 })] }], ["falta un caso", { ...dela1, intentos: dela1.intentos.slice(0, 1) }]])
    assert.ok(!entrar(r, datos).marcas.some((m) => !m.clases), que);
});

test("los casos: de una parcial al tramo entero no, y de una entera cuentan las clases que decía, no las de su prueba", () => {
  const siete = de(1, 7), r = conVersiones([version("1", siete, { tramo: siete }), version("2", de(1, 15))]);
  assert.deepEqual(entrar(r, { vf: [prueba(5, { cubre: "todo", version: "2" })], intentos: casos(1, {}, "1") }).falta, ["casos"]);
  const p = posicionesPara({ sin_version: "1", versiones: [{ ...version("1", de(1, 3), { tramo: de(1, 15) }), entero: true }, version("2", siete, { tramo: siete })] }, false);
  assert.deepEqual(entrar({ ...reglaDeVersion(p.versiones[1]), posiciones: p }, { vf: [prueba(5, { cubre: siete, version: "2" })], intentos: casos(1, { cubre: "todo" }, "1") }).falta, []);
});

test("si el plan se achica hasta lo que cubría la evaluación, quien la aprobó sigue aprobado, también si después crece", () => {
  const antes = todo(1, de(1, 14)), { marcas } = entrar(cubre(de(1, 14)), antes), corto = cubre(undefined, { todas: de(1, 14) });
  for (const datos of [{ ...antes, marcas }, { ...antes, marcas: [] }, { marcas }]) {
    const uno = entrar(corto, datos);
    assert.deepEqual([uno.falta, uno.estado], [[], "aprobada"]);
    assert.ok(uno.marcas.some((m) => !m.clases && !m.sinCubre), "queda guardado que aprobó el tramo entero de ese día");
    assert.deepEqual(entrar(corto, { ...datos, marcas: uno.marcas }).marcas, uno.marcas, "una sola vez");
    assert.equal(entrar(cubre(undefined, { todas: de(1, 15) }), { ...datos, marcas: uno.marcas }).estado, "aprobada");
  }
  // Lo mismo si la que cubría el tramo entero fue una versión de antes: quien no había entrado también lo tiene aprobado.
  const posiciones = posicionesPara({ sin_version: "1", versiones: [version("1", de(1, 14), { tramo: de(1, 14) }), { ...version("2", de(1, 14), { tramo: de(1, 14) }), entero: true }, version("3", de(1, 15), { tramo: de(1, 15), criterios: ["vf-uno", "vf-dos"] })] }, false);
  assert.ok(marcasConVersiones({ ...reglaDeVersion(posiciones.versiones[2]), posiciones }, [prueba(1, { cubre: de(1, 14), version: "1" })], casos(1, { cubre: de(1, 14) }, "1"), []).some((m) => !m.clases && !m.sinCubre));
  // Las mismas clases, no la misma cantidad.
  assert.deepEqual(entrar(cubre(undefined, { todas: de(2, 15) }), { ...antes, marcas }).falta, LAS_DOS);
});

test("el plan crece y la evaluación sigue igual: aprobar esas clases no aprueba el tramo entero, tampoco la segunda vez que entra", () => {
  const crudas = [{ ...version("1", de(1, 7), { tramo: de(1, 7) }), entero: true }, version("2", de(1, 7), { tramo: de(1, 7) })];
  const posiciones = posicionesPara({ sin_version: "1", versiones: crudas }, false), r = { ...reglaDeVersion(posiciones.versiones[1]), posiciones };
  const nuevos = { vf: [prueba(1, { cubre: de(1, 7), version: "2" })], intentos: casos(1, { cubre: de(1, 7) }, "2") };
  let marcas = [];
  for (const vez of [1, 2, 3]) {
    const x = entrar(r, { ...nuevos, marcas });
    assert.deepEqual([x.marcas.map((m) => m.clases), x.tramo, x.estado, x.habilita], [[de(1, 7)], true, "en-curso", false], `entrada ${vez}`);
    marcas = x.marcas;
  }
  // La que ya venía guardada de otro navegador, tampoco.
  assert.equal(entrar(r, { marcas }).marcas.length, 1);
  // Quien la aprobó cuando el tramo tenía esas 7 clases sí tiene aprobado el tramo.
  // Da igual si lo de entonces llega antes o después que lo de hoy.
  const suyo = { vf: [prueba(1, { cubre: "todo", version: "1" })], intentos: casos(1, { cubre: "todo" }, "1") }, tarde = { vf: [prueba(5, { cubre: de(1, 7), version: "2" })], intentos: casos(5, { cubre: de(1, 7) }, "2") };
  const todos = { vf: [...suyo.vf, ...tarde.vf], intentos: [...suyo.intentos, ...tarde.intentos] };
  for (const guardadas of [[], entrar(r, tarde).marcas, entrar(r, suyo).marcas]) assert.equal(entrar(r, { ...todos, marcas: guardadas }).estado, "aprobada");
  assert.equal(entrar(r, suyo).estado, "aprobada");
});

test("el plan se achica y entra por primera vez con lo de antes: guarda todo de una vez", () => {
  const crudas = [version("1", de(1, 7), { tramo: de(1, 7) }), { ...version("2", de(1, 7), { tramo: de(1, 7), criterios: ["vf-uno", "vf-dos"] }), entero: true }];
  const posiciones = posicionesPara({ sin_version: "1", versiones: crudas }, false), r = { ...reglaDeVersion(posiciones.versiones[1]), clases: undefined, todas: de(1, 7), posiciones };
  const datos = { vf: [prueba(1, { cubre: de(1, 7), version: "1" })], intentos: casos(1, { cubre: de(1, 7) }, "1") }, uno = entrar(r, datos);
  assert.ok(uno.marcas.some((x) => !x.clases && !x.sinCubre));
  assert.deepEqual(entrar(r, { ...datos, marcas: uno.marcas }).marcas, uno.marcas);
});

test("el plan se achica y vuelve a crecer: una aprobación que no sabe qué cubría también se conserva, con su aviso", () => {
  const marcas = [{ fecha: DIA(1), clases: de(1, 14), sinCubre: true }], corto = entrar(cubre(undefined, { todas: de(1, 14) }), { marcas });
  assert.deepEqual([corto.estado, corto.marcas.filter((m) => !m.clases).map((m) => m.sinCubre)], ["aprobada", [true]]);
  assert.deepEqual(entrar(cubre(undefined, { todas: de(1, 14) }), { marcas: corto.marcas }).marcas, corto.marcas, "una sola vez");
  const crecido = entrar(cubre(undefined, { todas: de(1, 15) }), { marcas: corto.marcas });
  assert.deepEqual([crecido.estado, crecido.sinAlcance], ["aprobada", true]);
  // Lo comprobado va primero: si llega, se guarda también, y el aviso se va.
  const corta = cubre(undefined, { todas: de(1, 14) }), enteras = (x) => x.filter((y) => !y.clases).map((y) => !!y.sinCubre);
  const llega = entrar(corta, { marcas: [...corto.marcas, { fecha: DIA(5), clases: de(1, 14) }] });
  assert.deepEqual([enteras(llega.marcas).sort(), llega.sinAlcance], [[false, true], false]);
  assert.deepEqual(enteras(entrar(corta, { ...todo(3, de(1, 14)), marcas }).marcas), [false], "con intentos que lo dicen, no se copia la que no sabe");
  assert.equal(marcasNuevas(corta, [], [], marcas, [], false, true), null, "si solo van las comprobadas, tampoco");
});

test("si no se sabe qué mide la prueba de hoy, a una de antes no se le agrega que cubría lo de hoy", () => {
  const r = { ...conVersiones([version("1", de(1, 15)), version("2", undefined)]), todas: de(1, 15) };
  const { vf, intentos } = loQueCuenta(r, [prueba(1, { version: "1" })], casos(1, {}, "1"), []);
  assert.deepEqual([vf.map((i) => i.cubre), intentos.map((i) => i.cubre)], [[undefined], ["todo", "todo"]]);
});

test("si la versión de un intento dice qué cubría, la aprobación queda comprobada, y su prueba se guarda como estaba", () => {
  const una = (medidas) => ({ ...conVersiones([version("1", medidas)]), todas: de(1, 15) }), datos = { vf: [prueba(1)], intentos: casos(1) };
  const sabe = entrar(una(de(1, 15)), datos);
  assert.deepEqual([sabe.estado, sabe.sinAlcance, sabe.marcas.map((m) => [m.sinCubre, m.prueba.cubre])], ["aprobada", false, [[undefined, undefined]]]);
  assert.deepEqual(entrar(una(de(1, 15)), { vf: [prueba(1, { cubre: "todo" })], intentos: casos(1) }).marcas[0].prueba.cubre, "todo");
  for (const medidas of [undefined, de(1, 7)]) assert.deepEqual(entrar(una(medidas), datos).marcas.map((m) => m.sinCubre), [true], "si no lo dice, o medía menos, no");
});

test("un caso que no dice su versión puede ser solo de las que tenían ese caso", () => {
  const r = conVersiones([version("1", de(1, 7), { tramo: de(1, 7), pares: [{ caso: "B", variante: "B2" }] }), version("2", de(1, 10), { tramo: de(1, 10) })], "2"), vf = [prueba(1, { version: "2" })];
  assert.deepEqual(entrar(r, { vf, intentos: casos(1) }).falta, []);
  assert.deepEqual(entrar(conVersiones([version("1", de(1, 7), { tramo: de(1, 7) }), version("2", de(1, 10), { tramo: de(1, 10) })], "2"), { vf, intentos: casos(1) }).falta, ["casos"]);
});

test("Mi avance dice que no se sabe qué cubría la evaluación, en una aprobación corregida y en una combinada", () => {
  const plan = (evaluacion) => [{ id: "t", titulo: "T", paso: 1, requiere: [], href: "/t/", ambito: "x", clasesEnPrograma: 15, clases: de(1, 15).map((numero) => ({ id: `t/${numero}`, numero, pasos: 1 })), evaluacion }];
  const ver = (aprobadas, combinadas = []) => { const a = avanceDeCarrera(plan(cubre(de(1, 10))), () => 0, () => ({ verdaderoFalso: false, intentos: [], desafios: [], aprobadas }), false, () => [], () => combinadas).get("t"); return [a.estado, !!a.sinAlcance]; };
  assert.deepEqual(ver([{ fecha: DIA(1), clases: [], historica: true }]), ["aprobada", true]);
  assert.deepEqual(ver([{ fecha: DIA(1), clases: de(1, 7), historica: true }]), ["aprobada", false]);
  const combinada = { fecha: DIA(1), evaluadas: de(1, 7), terminadas: de(8, 15) };
  assert.deepEqual([ver([], [{ ...combinada, sinCubre: true }]), ver([], [combinada])], [["aprobada", true], ["aprobada", false]]);
});

test("lo que quedó flojo antes de ampliar la evaluación se sigue repasando", () => {
  const flojo = [caso("A", 1, { cubre: de(1, 7), casillas: { 0: "una frase" } })], r = cubre(de(1, 10));
  assert.deepEqual(datosDeHoy(r, [], flojo, [], undefined).intentos, [], "no cuenta para aprobar");
  assert.equal(colaDeRepaso(resultadosCasos(r, intentosDeHoy(r, flojo))).length, 1, "y Mi avance arma el repaso con todos");
});
