// Una clase terminada sigue terminada aunque se le sumen pasos (site/src/lib/clase-terminada.ts, clases-ampliadas.json; docs/formato.md, «Sumar
// pasos a una clase publicada»). Los datos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { avisoDeClase, conLoSuyo, conPlanVigente, fechaAlCompletar, juntarClaseTerminada, leerClaseTerminada, marcaAlCompletar, nuevosSinHacer, pisoSinRegistrar, planDe, sumadosAlEmpezada, terminoAntes, versionesTerminadas } from "../site/src/lib/clase-terminada.ts";
import { marcasRecuperadas } from "../site/src/lib/combinada.ts";
import { marcasDeReversiones } from "../site/src/lib/reversiones.ts";
import { recuperarTerminado } from "../site/src/lib/terminado.ts";
import { esDelAvance, juntar } from "../site/src/lib/llevar.ts";
import { crearTraductor } from "../site/src/lib/traductor.ts";

const CORTE = "2027-01-10T12:00:00.000Z", OTRO = "2027-02-10T12:00:00.000Z", ms = Date.parse;
const en = (corte, d) => new Date(ms(corte) + d).toISOString(), ANTES = en(CORTE, -86_400_000), DESPUES = en(CORTE, 86_400_000);
const VIEJOS = ["previa", "lectura", "chequeo", "entrega"], NUEVOS = ["lectura-2", "chequeo-2"], TODOS = ["previa", "lectura", "lectura-2", "chequeo-2", "chequeo", "entrega"];
const uno = { armado: CORTE, pasos: VIEJOS, nuevos: NUEVOS }, CAMBIOS = [uno];
const DOS = [uno, { armado: OTRO, pasos: [...VIEJOS, ...NUEVOS], nuevos: ["extra"] }];
/** Lo guardado: paso → fecha, o null si no la tiene. */
const hecho = (fechas) => ({ completos: Object.keys(fechas), fechas: Object.fromEntries(Object.entries(fechas).filter(([, f]) => f)) });
const con = (ids, fecha) => Object.fromEntries(ids.map((x) => [x, fecha]));
const conserva = (e, marcas = [], cambios = CAMBIOS) => terminoAntes(cambios, e, marcas);

/**
 * Una pestaña de la clase, como la maneja clase.ts: lo guardado y las marcas son del navegador; lo que se completó en la página, de la pestaña.
 * recargar vacía lo último. cambios: los registrados que trae la página; piso: el de una con pasos
 * sin registrar.
 * publicado: lo que pide el sitio en ese momento, o null si no contesta.
 */
function pestaña(nav, pasos, version = "1.0.0", cambios = [], piso = undefined) {
  let aca = new Set();
  return {
    completar(paso, fecha, publicado = null) {
      const antes = [...nav.e.completos];
      if (antes.includes(paso)) return this;
      nav.e.completos.push(paso); nav.e.fechas[paso] ??= fechaAlCompletar(cambios, new Date(fecha), piso); aca.add(paso);
      const m = marcaAlCompletar(pasos, version, paso, antes, aca, fecha);
      if (m) nav.marcas = juntarClaseTerminada(nav.marcas, [m]);
      if (m) nav.marcas = conPlanVigente(nav.marcas, m, publicado && { "base/t/10": planDe(publicado) }, "base/t/10") ?? nav.marcas;
      return this;
    },
    recargar() { aca = new Set(); return this; },
  };
}
const navegador = (fechas = {}) => ({ e: hecho(fechas), marcas: [] });
/** Lo que hace «Llevar mi avance» entre dos navegadores, en los dos órdenes: el resultado es el mismo. */
function sincronizar(a, b) {
  const k = "gufa:base:t/10", va = (n) => ({ [k]: JSON.stringify({ ...n.e, entregas: {}, autoev: {} }), ...(n.marcas.length ? { [`${k}/terminada`]: JSON.stringify({ marcas: n.marcas }) } : {}) });
  const lee = (x) => { const { completos, fechas } = JSON.parse(x[k]); return { e: { completos, fechas }, marcas: leerClaseTerminada(JSON.parse(x[`${k}/terminada`] ?? "null")) }; };
  const [x, y] = [juntar(va(a), va(b)), juntar(va(b), va(a))].map((r) => lee(r.avance));
  assert.deepEqual([[...x.e.completos].sort(), x.e.fechas, x.marcas], [[...y.e.completos].sort(), y.e.fechas, y.marcas], "da lo mismo quién sube primero");
  for (const n of [a, b]) Object.assign(n, structuredClone(x));
}

test("sin marca, cada paso tiene que ser de antes del corte: en el mismo instante ya no", () => {
  assert.ok(conserva(hecho(con(VIEJOS, ANTES))));
  assert.ok(conserva(hecho({ ...con(VIEJOS, ANTES), entrega: en(CORTE, -1) })), "un milisegundo antes");
  assert.ok(!conserva(hecho({ ...con(VIEJOS, ANTES), entrega: CORTE })), "en el instante del corte");
  assert.ok(!conserva(hecho({ ...con(VIEJOS, ANTES), entrega: DESPUES })));
  assert.ok(!conserva(hecho({ ...con(VIEJOS, ANTES), entrega: null })), "sin fecha no se sabe");
  assert.ok(!conserva(hecho({ ...con(VIEJOS, ANTES), entrega: "cualquiera" })));
  assert.ok(!conserva(hecho(con(VIEJOS.slice(1), ANTES))), "le falta uno");
  assert.ok(!conserva(hecho({ ...con(VIEJOS.slice(1), ANTES), viejo: ANTES })), "la cantidad no alcanza: son esos ids");
  assert.deepEqual([conserva(null), conserva(hecho({})), conserva(hecho(con(VIEJOS, ANTES)), [], [])], [false, false, false]);
  // Un paso nuevo hecho antes de que existiera: ese reloj no prueba nada.
  assert.ok(!conserva(hecho({ ...con(VIEJOS, ANTES), "lectura-2": ANTES })));
  assert.ok(conserva(hecho({ ...con(VIEJOS, ANTES), "lectura-2": DESPUES })));
});

test("terminarla en una pestaña que todavía pedía lo de antes vale, también después del corte", () => {
  for (const [cuando, primeros] of [["todo después", DESPUES], ["empezada antes", ANTES]]) {
    const nav = navegador(), vieja = pestaña(nav, VIEJOS);
    for (const p of VIEJOS.slice(0, 3)) vieja.completar(p, primeros);
    assert.equal(nav.marcas.length, 0, "todavía le falta uno");
    vieja.completar("entrega", DESPUES);
    assert.deepEqual(nav.marcas, [{ fecha: DESPUES, version: "1.0.0", plan: planDe(VIEJOS), aca: [...VIEJOS].sort() }]);
    assert.ok(conserva(nav.e, nav.marcas), cuando);
    assert.deepEqual(nuevosSinHacer(CAMBIOS, nav.e), NUEVOS, "los nuevos no se dan por hechos");
  }
  // Empezó antes, recargó y terminó después: lo de antes consta por su fecha.
  const nav = navegador(con(VIEJOS.slice(0, 3), ANTES));
  pestaña(nav, VIEJOS).completar("entrega", DESPUES);
  assert.deepEqual([nav.marcas[0].aca, conserva(nav.e, nav.marcas)], [["entrega"], true]);
});

test("solo cuenta lo que se completó en esa página: ni lo que llegó de otra, ni recargar después, ni repasar", () => {
  // La pestaña vieja recibe por sincronización el último paso, hecho después en otro lado: no completó nada ahí, y no hay marca.
  const vieja = navegador(con(VIEJOS.slice(0, 3), ANTES)), nueva = navegador({ entrega: DESPUES }), p = pestaña(vieja, VIEJOS);
  sincronizar(vieja, nueva);
  p.completar("entrega", DESPUES);
  assert.deepEqual([vieja.marcas, conserva(vieja.e, vieja.marcas)], [[], false]);
  // Completa el último ahí, y otro se hizo después en la página nueva: ese no consta.
  const v2 = navegador(con(["previa", "lectura"], ANTES)), n2 = navegador({ chequeo: DESPUES }), q = pestaña(v2, VIEJOS);
  sincronizar(v2, n2);
  q.completar("entrega", DESPUES);
  assert.deepEqual([v2.marcas.map((m) => m.aca), conserva(v2.e, v2.marcas)], [[["entrega"]], false]);
  // Entre dos pestañas viejas, después del corte: ninguna hizo todo, y juntas tampoco alcanza.
  const a = navegador(), b = navegador(), pa = pestaña(a, VIEJOS), pb = pestaña(b, VIEJOS);
  pa.completar("previa", DESPUES).completar("lectura", DESPUES);
  pb.completar("chequeo", DESPUES);
  sincronizar(a, b);
  pa.completar("entrega", DESPUES);
  pb.completar("entrega", en(DESPUES, 5));
  sincronizar(a, b);
  assert.deepEqual([a.marcas.length, conserva(a.e, a.marcas)], [2, false], "quedan las dos marcas, sin mezclar lo que hizo cada una");
  // Los mismos pasos en una sola pestaña sí; pero si se recargó después de sincronizar, ya no consta que los hizo ahí.
  for (const recarga of [false, true]) {
    const nav = navegador(), pe = pestaña(nav, VIEJOS);
    pe.completar("previa", DESPUES).completar("lectura", DESPUES).completar("chequeo", DESPUES);
    sincronizar(nav, navegador());
    if (recarga) pe.recargar();
    pe.completar("entrega", DESPUES);
    assert.equal(conserva(nav.e, nav.marcas), !recarga);
  }
  // Repasar una terminada no suma marca, tampoco si alguien rehace cada paso.
  const nav = navegador(con(VIEJOS, DESPUES)), r = pestaña(nav, VIEJOS);
  for (const x of VIEJOS) r.completar(x, en(DESPUES, 1000));
  assert.deepEqual(nav.marcas, []);
});

test("entre dos dispositivos, todo de antes del corte vale aunque se junte después; un paso de después, no", () => {
  for (const [fecha, vale] of [[ANTES, true], [CORTE, false], [DESPUES, false]]) {
    const a = navegador(con(VIEJOS.slice(0, 2), ANTES)), b = navegador(con(VIEJOS.slice(2), fecha));
    sincronizar(a, b);
    assert.equal(conserva(a.e, a.marcas), vale, fecha);
  }
  // El repaso no cambia la fecha: queda la más vieja.
  const a = navegador(con(VIEJOS, ANTES)), b = navegador(con(VIEJOS, DESPUES));
  sincronizar(a, b);
  assert.ok(conserva(b.e, b.marcas));
});

test("con el reloj atrasado, hacer un paso nuevo no le saca la clase a quien la conserva, ni se la da a quien no la terminó", () => {
  const nueva = (nav, cambios = CAMBIOS) => pestaña(nav, TODOS, "1.1.0", cambios);
  // La conserva, y su dispositivo sigue diciendo que es antes del corte.
  const nav = navegador(con(VIEJOS, ANTES)), p = nueva(nav);
  for (const x of NUEVOS) {
    p.completar(x, en(ANTES, 1000));
    assert.ok(conserva(nav.e, nav.marcas), `hizo ${x}`);
  }
  assert.deepEqual(NUEVOS.map((x) => nav.e.fechas[x]), [CORTE, CORTE], "la página es posterior al corte: el paso no puede ser de antes");
  // El atrasado es otro dispositivo, que había recibido una parte: al juntarse, tampoco.
  const bien = navegador(con(VIEJOS, ANTES)), atrasado = navegador(con(VIEJOS.slice(0, 2), ANTES));
  nueva(atrasado).completar("lectura-2", en(ANTES, 1000));
  sincronizar(bien, atrasado);
  assert.ok(conserva(bien.e, bien.marcas) && conserva(atrasado.e, atrasado.marcas), "se juntan");
  // Plan mixto: hizo en la página nueva, con el reloj atrasado, un paso de los de antes que le faltaba.
  const mixto = navegador(con(VIEJOS.slice(0, 3), ANTES));
  nueva(mixto).completar("entrega", en(ANTES, 1000));
  assert.ok(!conserva(mixto.e, mixto.marcas), "no la había terminado");
  // Con el reloj bien, la fecha es la del reloj. Con dos cambios en la página, el piso es el último. Sin cambios, no se toca.
  assert.deepEqual([[CAMBIOS, DESPUES], [DOS, DESPUES], [[], ANTES]].map(([c, f]) => fechaAlCompletar(c, new Date(f))), [DESPUES, OTRO, ANTES]);
});

test("terminarla mientras el sitio todavía publica ese plan vale, sin mirar el reloj ni dónde se hizo cada paso", () => {
  const LEJOS = en(CORTE, 5 * 86_400_000), SUBIDA = en(CORTE, 120_000), previos = VIEJOS.slice(0, 3);
  /** previos: lo que ya estaba hecho; después, en una pestaña de antes, el resto. publicado: lo que contesta el sitio al completar el último. */
  const termina = (fechas, publicado, cuando = SUBIDA) => {
    const nav = navegador(fechas), p = pestaña(nav, VIEJOS);
    for (const x of VIEJOS.filter((x) => !(x in fechas))) p.completar(x, cuando, publicado);
    return nav;
  };
  const dice = (n) => conserva(n.e, n.marcas);
  for (const [caso, nav, vale] of [
    ["reloj adelantado, en dos páginas, sin respuesta", termina(con(previos, LEJOS), null, LEJOS), false],
    ["reloj adelantado, en una sola página", termina({}, null, LEJOS), true],
    ["reloj adelantado, en dos páginas, con el plan vigente", termina(con(previos, LEJOS), VIEJOS, LEJOS), true],
    ["dos dispositivos durante la subida, sin respuesta", termina({ previa: ANTES, ...con(["lectura", "chequeo"], SUBIDA) }, null), false],
    ["dos dispositivos durante la subida, con el plan vigente", termina({ previa: ANTES, ...con(["lectura", "chequeo"], SUBIDA) }, VIEJOS), true],
    ["una pestaña vieja que hizo todo lo de después", termina(con(["previa"], ANTES), TODOS), true],
    ["una pestaña vieja y un paso hecho en otra parte", termina({ previa: ANTES, lectura: ANTES, chequeo: SUBIDA }, TODOS), false],
    ["todos hechos y ninguna marca", navegador({ ...con(previos, ANTES), entrega: SUBIDA }), false],
  ]) assert.equal(dice(nav), vale, caso);
  // El último sin respuesta: no alcanza con que los demás se hayan hecho con ese plan publicado, porque se pregunta solo al terminar.
  const nav = navegador(con(["previa"], SUBIDA)), p = pestaña(nav, VIEJOS).completar("lectura", SUBIDA, VIEJOS).completar("chequeo", SUBIDA, VIEJOS);
  assert.deepEqual(nav.marcas, []);
  p.completar("entrega", SUBIDA);
  assert.ok(!dice(nav));
  // Reloj atrasado: consta, aunque un paso nuevo figure hecho antes de que existiera.
  const atrasado = termina(con(previos, SUBIDA), VIEJOS);
  Object.assign(atrasado.e.fechas, { "lectura-2": ANTES });
  atrasado.e.completos.push("lectura-2");
  assert.ok(dice(atrasado));
  assert.deepEqual(nuevosSinHacer(CAMBIOS, atrasado.e), ["chequeo-2"], "el otro nuevo no se da por hecho");
  // Viaja: vale también en el otro dispositivo, que tenía una parte.
  const a = navegador(con(previos.slice(0, 2), SUBIDA)), b = navegador();
  sincronizar(a, b);
  pestaña(b, VIEJOS).completar("chequeo", SUBIDA, VIEJOS).completar("entrega", SUBIDA, VIEJOS);
  sincronizar(a, b);
  assert.ok(dice(a) && dice(b));
  // Le falta un paso de los de antes: la marca no lo reemplaza.
  a.e.completos = a.e.completos.filter((x) => x !== "previa");
  assert.ok(!dice(a));
});

test("un plan mixto no se acredita, salvo que se vuelva al de antes y se termine ahí", () => {
  // Con el de hoy publicado hizo en la página nueva uno de los de antes. Le falta el último.
  const empezar = () => { const nav = navegador(con(["previa", "lectura"], ANTES)); pestaña(nav, TODOS, "1.1.0", CAMBIOS).completar("lectura-2", DESPUES, TODOS).completar("chequeo-2", DESPUES, TODOS).completar("chequeo", DESPUES, TODOS); nav.e.completos = nav.e.completos.filter((x) => x !== "chequeo-2"); return nav; };
  for (const [caso, publicado, vale] of [["en una pestaña vieja", TODOS, false], ["en una pestaña vieja, sin respuesta", null, false], ["con el plan de antes publicado de nuevo", VIEJOS, true]]) {
    const nav = empezar();
    pestaña(nav, VIEJOS).completar("entrega", en(DESPUES, 1000), publicado);
    assert.equal(conserva(nav.e, nav.marcas), vale, caso);
    assert.deepEqual(nuevosSinHacer(CAMBIOS, nav.e), ["chequeo-2"], `${caso}: los nuevos que no hizo siguen pendientes`);
  }
});

test("cuándo se confirma que el plan era el vigente", () => {
  const m = { fecha: ANTES, version: "1.0.0", plan: planDe(VIEJOS), aca: ["entrega"] }, otra = { ...m, aca: ["chequeo", "entrega"] }, bien = { "base/t/10": m.plan };
  assert.deepEqual(conPlanVigente([otra, m], m, bien, "base/t/10"), [otra, { ...m, vigente: true }], "solo esa marca");
  assert.equal(conPlanVigente([], m, bien, "base/t/10"), null, "se borró el avance mientras contestaba");
  for (const x of [null, undefined, "x", 3, [], {}, { "base/t/10": planDe(TODOS) }, { "base/t/10": null }, { "base/t/11": m.plan }]) assert.equal(conPlanVigente([m], m, x, "base/t/10"), null, JSON.stringify(x));
  assert.equal(conPlanVigente([m], m, bien, "toString"), null);
  // Vale para ese plan y no para otro, aunque los pasos de los dos estén hechos.
  const [ab, ac] = [["a", "b"], ["a", "c"]], otroPlan = { fecha: DESPUES, version: "1.0.0", aca: ["a"], vigente: true };
  for (const [pasos, vale] of [[ac, false], [ab, true]]) assert.equal(conserva(hecho(con(["a", "b", "c"], DESPUES)), [{ ...otroPlan, plan: planDe(pasos) }], [{ armado: CORTE, pasos: ab, nuevos: ["d"] }]), vale);
  // Se guarda y se junta sin perderlo, gane la que gane.
  const v = { ...m, vigente: true }, tarde = { ...m, fecha: DESPUES };
  assert.deepEqual(leerClaseTerminada({ marcas: [v, { ...otra, vigente: "sí" }] }), [v, otra]);
  for (const [x, y, esperada] of [[v, tarde, v], [m, { ...tarde, vigente: true }, v], [m, tarde, m]]) assert.deepEqual([juntarClaseTerminada([x], [y]), juntarClaseTerminada([y], [x])], [[esperada], [esperada]]);
});

test("con el reloj atrasado, un paso nuevo hecho antes de que se registre su cambio tampoco le saca la clase, ni la regala", () => {
  // Cada cambio se publica con la página armada unos minutos antes de su corte, y se registra después.
  const pasos = (nuevos) => [...VIEJOS.map((id) => ({ id })), ...nuevos.map((id) => ({ id, agregado: id === "extra" ? "1.2.0" : "1.1.0" }))];
  for (const [caso, registrados, todos, nuevo, corte] of [["el segundo", [uno], DOS, "extra", OTRO], ["el primero", [], CAMBIOS, "lectura-2", CORTE]]) {
    const piso = pisoSinRegistrar(pasos([...NUEVOS, ...(nuevo === "extra" ? ["extra"] : [])]), registrados, new Date(en(corte, -15 * 60_000)));
    for (const atraso of [5 * 86_400_000, 600_000, 0]) {
      const reloj = en(corte, 60_000 - atraso), nueva = (nav) => pestaña(nav, TODOS, "1.2.0", registrados, piso);
      const nav = navegador(con(VIEJOS, ANTES));
      nueva(nav).completar(nuevo, reloj);
      assert.ok(conserva(nav.e, nav.marcas, todos), `${caso}, atrasado ${atraso} ms`);
      // El atrasado es otro dispositivo, y se juntan.
      const bien = navegador(con(VIEJOS, ANTES)), otro = navegador(con(VIEJOS.slice(0, 2), ANTES));
      nueva(otro).completar(nuevo, reloj);
      sincronizar(bien, otro);
      assert.ok(conserva(bien.e, bien.marcas, todos), `${caso}, en otro dispositivo, atrasado ${atraso} ms`);
      // Plan mixto: uno de los de antes, hecho en esa página.
      const mixto = navegador(con(VIEJOS.slice(0, 3), ANTES));
      nueva(mixto).completar(nuevo, reloj).completar("entrega", reloj);
      assert.ok(!conserva(mixto.e, mixto.marcas, [todos.at(-1)]), `${caso}, no la había terminado, atrasado ${atraso} ms`);
    }
  }
  // El primero no se registró nunca (--sin-el-anterior), y el segundo sí: ya no queda ninguno pendiente, y la fecha es la del reloj.
  const segundo = [DOS[1]], sinPiso = pisoSinRegistrar(pasos([...NUEVOS, "extra"]), segundo, new Date(OTRO));
  assert.equal(sinPiso, undefined);
  assert.equal(fechaAlCompletar(segundo, new Date(en(OTRO, 60_000)), sinPiso), en(OTRO, 60_000));
  // Con todo registrado, o sin pasos agregados, no hay piso.
  assert.deepEqual([pisoSinRegistrar(pasos(NUEVOS), CAMBIOS, new Date(CORTE)), pisoSinRegistrar(pasos([]), [], new Date(CORTE)), pisoSinRegistrar(pasos([...NUEVOS, "extra"]), CAMBIOS, new Date(OTRO))], [undefined, undefined, en(OTRO, 1_800_000)]);
});

test("con dos ampliaciones, cada plan tiene su corte y se ofrece solo lo que se sumó después de lo que terminó", () => {
  const desde = (e, marcas = []) => (terminoAntes(DOS, e, marcas) ? nuevosSinHacer(DOS, e) : undefined), ENTRE = en(OTRO, -1000), LUEGO = en(OTRO, 1000);
  assert.deepEqual(desde(hecho(con(VIEJOS, ANTES))), [...NUEVOS, "extra"]);
  assert.deepEqual(desde(hecho({ ...con(VIEJOS, ANTES), ...con(NUEVOS, ENTRE) })), ["extra"]);
  assert.deepEqual(desde(hecho({ ...con(VIEJOS, DESPUES), ...con(NUEVOS, ENTRE) })), ["extra"], "terminó la segunda versión sin haber terminado la primera");
  assert.equal(desde(hecho(con(VIEJOS, DESPUES))), undefined, "hizo lo de la primera cuando ya se pedía más");
  assert.equal(desde(hecho({ ...con(VIEJOS, ANTES.replace("2027-01-09", "2027-01-20")), ...con(NUEVOS, OTRO) })), undefined, "en el segundo corte");
  assert.deepEqual(desde(hecho({ ...con(VIEJOS, ANTES), ...con(NUEVOS, LUEGO) })), ["extra"], "conserva la primera");
  // Una pestaña con el segundo plan, después de los dos cortes. Con el primero, le faltan los tres.
  for (const [plan, faltan] of [[[...VIEJOS, ...NUEVOS], ["extra"]], [VIEJOS, [...NUEVOS, "extra"]]]) {
    const nav = navegador(), p = pestaña(nav, plan, "1.1.0");
    for (const x of plan) p.completar(x, LUEGO);
    assert.deepEqual(desde(nav.e, nav.marcas), faltan);
  }
  // Una marca vale para el plan que mostraba esa página: la del primero no dice que se haya terminado el segundo.
  const nav = navegador({ ...con(["previa", "lectura", "chequeo"], ENTRE), ...con(NUEVOS, ENTRE) });
  pestaña(nav, VIEJOS).completar("entrega", LUEGO);
  assert.deepEqual([nav.marcas.length, desde(nav.e, nav.marcas)], [1, undefined]);
});

test("la clase cuenta terminada con lo que hizo, sin contar los nuevos como hechos", () => {
  const c = { id: "t/10", pasos: TODOS.length }, suya = (e, marcas = [], cambios = CAMBIOS) => conLoSuyo(c, cambios, e, () => marcas).pasos;
  assert.equal(suya(hecho(con(VIEJOS, ANTES))), 4);
  assert.equal(suya(hecho({ ...con(VIEJOS, ANTES), "lectura-2": DESPUES })), 5, "hizo uno de los nuevos");
  assert.equal(suya(hecho({ ...con(VIEJOS, ANTES), ...con(NUEVOS, DESPUES) })), 6);
  assert.equal(suya(hecho(con(VIEJOS, DESPUES))), 6, "no la conserva: pide todos");
  assert.equal(suya(null), 6);
  assert.equal(conLoSuyo(c, undefined, hecho(con(VIEJOS, ANTES)), () => assert.fail("no hace falta leer las marcas")), c);
});

test("lo guardado: se lee solo lo que tiene forma, viaja, y una versión anterior del sitio no lo borra", () => {
  const m = { fecha: ANTES, version: "1.0.0", plan: "x", aca: ["b", "a", "a"] }, bien = { ...m, aca: ["a", "b"] };
  assert.deepEqual(leerClaseTerminada({ marcas: [m, null, 3, { ...m, fecha: "x" }, { ...m, version: 1 }, { ...m, plan: "" }, { ...m, aca: [] }, { ...m, aca: [1] }, { ...m, aca: undefined }] }), [bien]);
  for (const x of [null, "x", {}, { marcas: 3 }]) assert.deepEqual(leerClaseTerminada(x), []);
  assert.deepEqual(juntarClaseTerminada([{ ...bien, fecha: DESPUES }], [bien]), [bien], "de dos iguales, la más vieja");
  assert.equal(juntarClaseTerminada([bien], [{ ...bien, plan: "y" }], [{ ...bien, aca: ["a"] }]).length, 3);
  const k = "gufa:base:t/10/terminada", texto = (...ms) => JSON.stringify({ marcas: ms });
  assert.ok(esDelAvance(k));
  assert.equal(juntar({}, { [k]: texto(bien) }).avance[k], texto(bien));
  assert.deepEqual(leerClaseTerminada(JSON.parse(juntar({ [k]: texto(bien) }, { [k]: texto({ ...bien, plan: "y" }) }).avance[k])).map((x) => x.plan), ["x", "y"]);
  assert.equal(planDe(["a", "b"]), planDe(["b", "a", "b"]), "sin importar el orden");
  assert.notEqual(planDe(["a", "b"]), planDe(["a", "bc"]));
});

test("una marca con «vigente», de una versión posterior del sitio, lo conserva al leerla, juntarla y viajar", () => {
  const m = { fecha: ANTES, version: "1.0.0", plan: "x", aca: ["a"] }, v = { ...m, vigente: true }, tarde = { ...m, fecha: DESPUES }, otra = { ...m, plan: "y" };
  assert.deepEqual(leerClaseTerminada({ marcas: [v, { ...otra, vigente: "sí" }, { ...m, plan: "z", nuevo: 1 }] }), [v, otra, { ...m, plan: "z" }], "solo ese campo, y solo si es true");
  for (const [x, y, esperada] of [[v, tarde, v], [m, { ...tarde, vigente: true }, v], [m, tarde, m]]) assert.deepEqual([juntarClaseTerminada([x], [y]), juntarClaseTerminada([y], [x])], [[esperada], [esperada]]);
  const k = "gufa:base:t/10/terminada", texto = (...ms) => JSON.stringify({ marcas: ms });
  for (const [aca, alla] of [[v, m], [m, v]]) assert.deepEqual(JSON.parse(juntar({ [k]: texto(aca) }, { [k]: texto(alla, otra) }).avance[k]).marcas, [v, otra]);
});

test("cuándo se guarda la marca", () => {
  const va = (paso, completos, aca = [paso]) => marcaAlCompletar(VIEJOS, "1.0.0", paso, completos, aca, ANTES);
  assert.ok(va("entrega", VIEJOS.slice(0, 3)));
  assert.equal(va("entrega", VIEJOS), null, "ya estaba hecho");
  assert.equal(va("entrega", VIEJOS.slice(0, 2)), null);
  assert.equal(va("otro", VIEJOS), null, "no es de esta clase");
  assert.deepEqual(va("entrega", [...VIEJOS.slice(0, 3), "sacado"], ["entrega", "sacado"]).aca, ["entrega"]);
});

const textos = (i) => crearTraductor(i, JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")));
test("lo que dice la clase, sin afirmar cuándo se terminó", () => {
  const T = { "lectura-2": "Dibujá y achicá", "chequeo-2": "Un caso más chico", extra: "Otro" }, dice = (e, { marcas = [], cambios = CAMBIOS, sin = false, i = "es", orden = TODOS } = {}) => avisoDeClase(textos(i), cambios, e, marcas, (id) => T[id], sin, orden);
  const suya = hecho(con(VIEJOS, ANTES)), PRUEBA = [{ ...uno, prueba: true }], conUno = (e) => hecho({ ...e.fechas, "lectura-2": DESPUES });
  const tarde = hecho({ ...con(VIEJOS, ANTES), entrega: DESPUES }), empezada = hecho(con(["previa"], ANTES)), prueba = { cambios: PRUEBA, sin: true };
  // Cada aviso, con varios pasos y con uno, en los dos idiomas.
  for (const [que, e, mas, es, en] of [
    ["la conserva", suya, {}, "Ya terminaste esta clase, y sigue terminada. Después se sumaron 2 pasos: podés hacerlos si querés.", "You already finished this class, and it still counts as finished. 2 steps were added later: you can do them if you like."],
    ["la conserva, uno", conUno(suya), {}, "Ya terminaste esta clase, y sigue terminada. Después se sumó 1 paso: podés hacerlo si querés.", "You already finished this class, and it still counts as finished. 1 step was added later: you can do it if you like."],
    ["entra en la prueba", suya, prueba, "Ya terminaste esta clase, y sigue terminada. Después se sumaron 2 pasos. La prueba del tramo pregunta por lo que enseñan: te conviene hacerlos antes de rendirla.", "You already finished this class, and it still counts as finished. 2 steps were added later. The stage quiz asks about what they teach, so it's a good idea to do them before you take the quiz."],
    ["entra en la prueba, uno", conUno(suya), prueba, "Ya terminaste esta clase, y sigue terminada. Después se sumó 1 paso. La prueba del tramo pregunta por lo que enseña ese paso: te conviene hacerlo antes de rendirla.", "You already finished this class, and it still counts as finished. 1 step was added later. The stage quiz asks about what that step teaches, so it's a good idea to do it before you take the quiz."],
    ["le faltan los nuevos", tarde, {}, "A esta clase se le sumaron 2 pasos: «Dibujá y achicá» y «Un caso más chico». Hacelos para terminarla. Lo que ya hiciste sigue hecho.", "2 steps were added to this class: “Dibujá y achicá” and “Un caso más chico”. Do them to finish the class. What you already did still counts."],
    ["le falta uno nuevo", conUno(tarde), {}, "A esta clase se le sumó 1 paso: «Un caso más chico». Hacelo para terminarla. Lo que ya hiciste sigue hecho.", "1 step was added to this class: “Un caso más chico”. Do it to finish the class. What you already did still counts."],
    ["le faltan también otros", empezada, {}, "A esta clase se le sumaron 2 pasos: «Dibujá y achicá» y «Un caso más chico». También hacen falta para terminarla. Lo que ya hiciste sigue hecho.", "2 steps were added to this class: “Dibujá y achicá” and “Un caso más chico”. You also need them to finish the class. What you already did still counts."],
    ["le falta uno nuevo y también otros", conUno(empezada), {}, "A esta clase se le sumó 1 paso: «Un caso más chico». También hace falta para terminarla. Lo que ya hiciste sigue hecho.", "1 step was added to this class: “Un caso más chico”. You also need it to finish the class. What you already did still counts."],
  ]) assert.deepEqual([dice(e, mas), dice(e, { ...mas, i: "en" })], [es, en], que);
  for (const [i, esperado] of [["es", ["1 paso nuevo", "2 pasos nuevos", "1 paso nuevo en Listas", "2 pasos nuevos en Listas"]], ["en", ["1 new step", "2 new steps", "1 new step in Listas", "2 new steps in Listas"]]])
    assert.deepEqual([1, 2].map((n) => textos(i)("avance.pasosNuevos", { n })).concat([1, 2].map((n) => textos(i)("avance.pasosNuevosEn", { n, clase: "Listas" }))), esperado);
  assert.equal(dice(suya, { cambios: PRUEBA }), dice(suya), "ya aprobó la prueba");
  assert.equal(dice(suya, { sin: true }), dice(suya), "la prueba no pregunta por eso");
  // La prueba pregunta por lo del primer cambio, que ya hizo, y le queda lo del segundo.
  assert.match(dice(hecho({ ...con(VIEJOS, ANTES), ...con(NUEVOS, DESPUES) }), { cambios: [PRUEBA[0], DOS[1]], sin: true }), /se sumó 1 paso: podés hacerlo si querés\.$/);
  // Le quedan de los dos y la prueba pregunta solo por los del primero: el aviso habla de los tres, y de la prueba no dice nada.
  assert.match(dice(suya, { cambios: [PRUEBA[0], DOS[1]], sin: true }), /se sumaron 3 pasos: podés hacerlos si querés\.$/);
  // Al revés: hizo los que la prueba no pregunta, y le queda el que sí.
  assert.match(dice(hecho({ ...con(VIEJOS, ANTES), ...con(NUEVOS, DESPUES) }), { cambios: [uno, { ...DOS[1], prueba: true }], sin: true }), /se sumó 1 paso\. La prueba del tramo pregunta por lo que enseña ese paso/);
  assert.match(dice(suya, { cambios: DOS.map((c) => ({ ...c, prueba: true })), sin: true }), /se sumaron 3 pasos\. La prueba del tramo pregunta por lo que enseñan/);
  assert.equal(dice(hecho({ ...con(VIEJOS, ANTES), ...con(NUEVOS, DESPUES) })), "", "ya los hizo");
  assert.deepEqual([dice(null), dice(hecho(con(["previa"], DESPUES))), dice(hecho(con(["previa"], CORTE))), dice(hecho({ previa: null })), dice(suya, { cambios: [] })], ["", "", "", "", ""], "la empezó con los pasos ya sumados, o no se sabe");
  assert.deepEqual(sumadosAlEmpezada(DOS, hecho({ "lectura-2": DESPUES }), [...TODOS, "extra"]), { pasos: ["extra"], otros: true });
  // Todo después del cambio, en páginas que no tenían los nuevos: lo dice haber hecho uno que va después de uno sin hacer.
  const repartida = hecho(con(VIEJOS, DESPUES));
  assert.match(dice(repartida), /^A esta clase se le sumaron 2 pasos: .* Hacelos para terminarla\./);
  assert.match(dice(hecho(con(["previa", "chequeo"], DESPUES))), /También hacen falta para terminarla/);
  assert.equal(dice(hecho(con(["previa", "lectura"], DESPUES))), "", "en la página de hoy se hacen en ese orden");
  assert.equal(dice(hecho(con(["previa", "lectura", "lectura-2"], DESPUES))), "", "va en orden");
  assert.equal(dice(repartida, { orden: [...VIEJOS, ...NUEVOS] }), "", "los nuevos van al final: puede haberla empezado con ellos");
  assert.deepEqual(sumadosAlEmpezada(DOS, hecho(con([...TODOS.slice(0, 5)], en(OTRO, 1000))), [...TODOS.slice(0, 4), "extra", ...TODOS.slice(4)]), { pasos: ["extra"], otros: true }, "solo lo del segundo cambio");
  assert.equal(sumadosAlEmpezada(DOS, hecho(con(TODOS.slice(0, 5), en(OTRO, 1000))), [...TODOS, "extra"]), undefined, "hizo los del primero en orden, y el del segundo va al final");
  for (const i of ["es", "en"]) for (const x of Object.values(JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")).clase.sumados)) assert.doesNotMatch(JSON.stringify(x), /antes del cambio|before the change/);
});

test("quien conserva la clase recupera el tramo, aunque un registro posterior ya pida los pasos nuevos", () => {
  const REGISTRO = en(OTRO, 0), ENTRE = en(OTRO, -1000), LUEGO = en(OTRO, 1000), dela = (e, marcas = [], cambios = CAMBIOS) => (_a, c) => (c === "t/10" ? { ...e, terminadas: versionesTerminadas(cambios, e, marcas) } : null);
  // El tramo suma una clase cuando a la 10 ya se le habían sumado los pasos.
  const m = { id: "t", ambito: "base", clases: [{ id: "t/10", numero: 10, pasos: 6 }, { id: "t/11", numero: 11, pasos: 1 }], clasesEnPrograma: 2, terminados: [{ armado: REGISTRO, clases: { 10: TODOS }, programa: [10] }] };
  const tramo = (...x) => recuperarTerminado(m, dela(...x));
  assert.deepEqual(tramo(hecho(con(VIEJOS, ANTES))), [{ fecha: ANTES, clases: [10], programa: [10] }], "la terminó antes de los pasos nuevos, en dos dispositivos");
  assert.equal(tramo(hecho({ ...con(VIEJOS, ANTES), ...con(NUEVOS, ENTRE) })).length, 1, "hizo también los nuevos");
  assert.deepEqual(tramo(hecho({ ...con(VIEJOS, ANTES), ...con(NUEVOS, LUEGO) })).map((x) => x.fecha), [ANTES], "los nuevos, después del registro");
  assert.deepEqual(tramo(hecho(con(VIEJOS, DESPUES))), [], "no la conserva");
  const suMarca = (fecha) => [marcaAlCompletar(VIEJOS, "1.0.0", "entrega", VIEJOS.slice(0, 3), VIEJOS, fecha)];
  assert.equal(tramo(hecho(con(VIEJOS, ENTRE)), suMarca(ENTRE)).length, 1, "la terminó en la página de antes, y antes del registro");
  assert.deepEqual(tramo(hecho(con(VIEJOS, LUEGO)), suMarca(LUEGO)), [], "la terminó después del registro");
  assert.deepEqual(tramo(hecho({ ...con(VIEJOS, ANTES), entrega: null })), [], "un paso sin fecha");
  // Un cambio que el tramo registrado todavía no pedía no alcanza para lo que sí pedía.
  assert.deepEqual(recuperarTerminado({ ...m, terminados: [{ ...m.terminados[0], clases: { 10: [...VIEJOS, "lectura-2"] } }] }, dela(hecho(con(VIEJOS, ANTES)))), []);
  // Y si lo que se amplió es la evaluación del tramo.
  const regla = { clases: [11, 12] }, conPrueba = { ...m, terminados: undefined, evaluacion: regla, anteriores: [{ hasta: REGISTRO, evaluadas: [11], clases: { 10: TODOS } }] }, datos = { aprobadas: [{ fecha: ANTES, clases: [11] }] };
  assert.deepEqual(marcasRecuperadas(conPrueba, dela(hecho(con(VIEJOS, ANTES))), datos).map((x) => [x.fecha, x.evaluadas, x.terminadas]), [[ANTES, [11], [10]]]);
  assert.deepEqual(marcasRecuperadas(conPrueba, dela(hecho(con(VIEJOS, DESPUES))), datos), []);
  // Y si lo que pasó después fue que se apagaron los niveles.
  const alApagar = { ...m, terminados: undefined, evaluacion: { verdaderoFalso: true, pares: [], criterios: [], esenciales: [], clases: [11] }, revertidas: [{ armado: REGISTRO, clases: { 10: TODOS }, optativas: [12], evaluacion: { clases: [11] } }] }, guardado = { vf: [], intentos: [], aprobadas: datos.aprobadas };
  assert.deepEqual(marcasDeReversiones(alApagar, dela(hecho(con(VIEJOS, ANTES))), guardado).map((x) => [x.fecha, x.evaluadas, x.terminadas, x.optativas]), [[ANTES, [11], [10], [12]]]);
  assert.deepEqual(marcasDeReversiones(alApagar, dela(hecho(con(VIEJOS, DESPUES))), guardado), []);
});
