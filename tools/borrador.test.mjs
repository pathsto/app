// Vaciar la lista de Evaluarte con más de un dispositivo (site/src/lib/borrador.ts, docs/llevar-avance.md, «Vaciar la lista»).
// Cada dispositivo es un localStorage ficticio; el servidor, el último avance que se subió. Sin API ni datos de nadie.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { borradorLocal, esAparte, esCopia, leerBorrador, midioDe, restaurarBorradores, sinNada, VACIO } from "../site/src/lib/borrador.ts";
import { avanceDe, firma, juntar, juntarArchivo } from "../site/src/lib/llevar.ts";

const BASE = "gufa:c:t/evaluacion", K = `${BASE}:borrador`;
const con = (texto, mas = {}) => ({ ...VACIO, marcadas: [1], frases: { 1: texto }, ...mas });

/** El servidor: lo último que subió alguien. */
const nube = () => ({ avance: null });
/** Un dispositivo con el sitio de hoy. clave: la del borrador de su versión. */
function dispositivo(clave = K, datos = {}, mas = {}) {
  const m = new Map(Object.entries(datos));
  const guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  let pagina = borradorLocal(clave, { guardado, ...mas });
  const d = {
    m,
    get avance() { return avanceDe(m); },
    get lista() { return leerBorrador(JSON.parse(m.get(clave) ?? "null")); },
    get texto() { return d.lista.frases[1] ?? ""; },
    get apartes() { return pagina.apartes(); },
    get aparte() { return pagina.apartes().map((a) => a.borrador.frases[1]).sort(); },
    /** Escribe en la lista, como la página: sobre lo que se ve. Con sobre, la página no vio lo último que se guardó. */
    escribe(texto, sobre) { if (!sobre) pagina.leido(); sobre ??= d.lista; return pagina.editar({ ...sobre, marcadas: [1], frases: { ...sobre.frases, 1: texto } }); },
    vacia(queda, sobre) { if (!sobre) pagina.leido(); pagina.vaciar(sobre ?? d.lista, queda); },
    recupera(i = 0, sobre) { if (!sobre) pagina.leido(); pagina.recuperar(pagina.apartes()[i], sobre ?? d.lista); },
    descarta(i = 0) { pagina.descartar(pagina.apartes()[i]); },
    /** Otra pestaña del mismo dispositivo. */
    pestana: () => borradorLocal(clave, { guardado }),
    /** Cierra la llave: trae, junta y sube. Devuelve cuántas claves cambiaron acá. */
    sincroniza(n) {
      const { avance, cambiadas } = juntar(d.avance, n.avance ?? {});
      for (const k of cambiadas) k in avance ? m.set(k, avance[k]) : m.delete(k);
      n.avance = d.avance;
      return cambiadas.length;
    },
  };
  return d;
}
/** Uno con el sitio de antes: no conoce los vaciados, y al editar borra los campos que no conoce. */
function viejo(datos = {}) {
  const d = dispositivo(K, datos);
  return {
    get texto() { return d.texto; }, m: d.m,
    escribe(texto) { d.m.set(K, JSON.stringify({ caso: "", confianza: [], marcadas: [1], frases: { 1: texto } })); },
    vacia() { d.m.delete(K); },
    sincroniza(n) { for (const [k, v] of Object.entries(n.avance ?? {})) if (!d.m.has(k)) d.m.set(k, v); n.avance = avanceDe(d.m); },
  };
}
/** Los dos con el mismo borrador, sincronizados. */
function dos(texto = "hola") {
  const n = nube(), a = dispositivo(), b = dispositivo();
  a.escribe(texto);
  a.sincroniza(n);
  b.sincroniza(n);
  assert.equal(b.texto, texto);
  return { n, a, b };
}
/** Todos sincronizan tres veces, en ese orden. Una cuarta no cambia nada. */
function calma(n, ...ds) {
  for (let i = 0; i < 3; i++) for (const d of ds) d.sincroniza(n);
  assert.deepEqual(ds.map((d) => d.sincroniza(n)), ds.map(() => 0), "se estabiliza");
}

test("un borrador vaciado no vuelve, en los dos órdenes, y repetir no cambia nada", () => {
  for (const orden of ["ab", "ba"]) {
    const { n, a, b } = dos();
    a.vacia();
    for (const x of orden) (x === "a" ? a : b).sincroniza(n);
    calma(n, a, b);
    assert.deepEqual([a.texto, b.texto, a.aparte, b.aparte], ["", "", [], []], orden);
    assert.equal(K in n.avance, false, "tampoco en el servidor");
    assert.equal(firma(a.avance), firma(b.avance));
    assert.deepEqual([a.sincroniza(n), b.sincroniza(n)], [0, 0]);
  }
});

test("salir y volver a entrar con la llave no lo trae, y salir no vacía el de los demás", () => {
  const { n, a, b } = dos();
  const otro = dispositivo(); // salió: no le queda nada
  otro.sincroniza(n);
  assert.deepEqual([otro.texto, b.texto], ["hola", "hola"], "no tener datos no es vaciar");
  a.vacia();
  a.sincroniza(n);
  const vuelve = dispositivo();
  vuelve.sincroniza(n);
  b.sincroniza(n);
  vuelve.sincroniza(n);
  assert.deepEqual([vuelve.texto, b.texto], ["", ""]);
});

test("una copia anterior también se saca, aunque el otro dispositivo no haya visto las últimas ediciones", () => {
  const { n, a, b } = dos("v1");
  a.escribe("v2");
  a.vacia();
  calma(n, a, b);
  assert.deepEqual([a.texto, b.texto, b.aparte], ["", "", []]);
});

test("lo que se escribe después de vaciar se conserva en todos, y vaciar otra vez también viaja", () => {
  for (const orden of ["ab", "ba"]) {
    const { n, a, b } = dos();
    a.vacia();
    a.escribe("nuevo");
    for (const x of orden) (x === "a" ? a : b).sincroniza(n);
    calma(n, a, b);
    assert.deepEqual([a.texto, b.texto, a.aparte, b.aparte], ["nuevo", "nuevo", [], []], orden);
    b.escribe("nuevo de b");
    b.sincroniza(n);
    b.vacia();
    calma(n, b, a);
    // Lo que tenía a es una copia anterior de lo que vació b.
    assert.deepEqual([a.texto, b.texto, a.aparte], ["", "", []], orden);
  }
});

test("sin conexión: una edición que el vaciado no había visto queda aparte, y la lista sigue vacía en los dos", () => {
  for (const orden of ["ab", "ba"]) {
    const { n, a, b } = dos();
    b.escribe("hola, y más");
    a.vacia();
    for (const x of orden) (x === "a" ? a : b).sincroniza(n);
    calma(n, a, b);
    assert.deepEqual([a.texto, b.texto, a.aparte, b.aparte], ["", "", ["hola, y más"], ["hola, y más"]], orden);
  }
});

test("recuperar, descartar o intercambiar: otra sincronización no hace aparecer ni perder nada", () => {
  const conflicto = () => { const x = dos(); x.b.escribe("de b"); x.a.vacia(); calma(x.n, x.b, x.a); return x; };
  for (const quien of ["a", "b"]) {
    let x = conflicto();
    x[quien].recupera();
    calma(x.n, x.a, x.b);
    assert.deepEqual([x.a.texto, x.b.texto, x.a.aparte, x.b.aparte], ["de b", "de b", [], []], `recupera ${quien}`);
    x[quien].vacia();
    calma(x.n, x.b, x.a);
    assert.deepEqual([x.a.texto, x.b.texto, x.a.aparte], ["", "", []], "y se puede volver a vaciar");

    x = conflicto();
    x[quien].descarta();
    calma(x.n, x.a, x.b);
    assert.deepEqual([x.a.texto, x.b.texto, x.a.aparte, x.b.aparte], ["", "", [], []], `descarta ${quien}`);
    assert.equal(JSON.stringify(x.n.avance).includes("de b"), false, "descartar lo borra también del servidor");

    x = conflicto();
    x.a.escribe("nuevo");
    calma(x.n, x.a, x.b);
    x[quien].recupera();
    calma(x.n, x.b, x.a);
    for (const d of [x.a, x.b]) assert.deepEqual([d.texto, d.apartes.map((y) => [y.de, y.borrador.frases[1]])], ["de b", [["lista", "nuevo"]]], `intercambia ${quien}`);
    x[quien].recupera();
    calma(x.n, x.a, x.b);
    for (const d of [x.a, x.b]) assert.deepEqual([d.texto, d.apartes.map((y) => [y.de, y.borrador.frases[1]])], ["nuevo", [["otro", "de b"]]], `y vuelve ${quien}`);
    x[quien].descarta();
    calma(x.n, x.a, x.b);
    for (const d of [x.a, x.b]) assert.deepEqual([d.texto, d.aparte], ["nuevo", []]);
  }
});

test("dos ediciones concurrentes: quedan las dos, y resolver una no toca la otra", () => {
  const { n, a, b } = dos(), c = dispositivo();
  c.sincroniza(n);
  b.escribe("de b");
  c.escribe("de c");
  a.vacia();
  calma(n, a, b, c);
  for (const d of [a, b, c]) assert.deepEqual([d.texto, d.aparte], ["", ["de b", "de c"]]);
  a.recupera(a.apartes.findIndex((x) => x.borrador.frases[1] === "de b"));
  calma(n, c, b, a);
  for (const d of [a, b, c]) assert.deepEqual([d.texto, d.aparte], ["de b", ["de c"]]);
  a.recupera();
  calma(n, b, a, c);
  for (const d of [a, b, c]) assert.deepEqual([d.texto, d.aparte], ["de c", ["de b"]]);
});

test("los dos la vacían, y uno sigue escribiendo", () => {
  const { n, a, b } = dos();
  a.vacia();
  b.vacia();
  a.escribe("nuevo");
  calma(n, b, a);
  assert.deepEqual([a.texto, b.texto, a.aparte], ["nuevo", "nuevo", []]);
});

test("un reloj atrasado o adelantado no cambia nada", () => {
  const { Date: Real } = globalThis;
  const reloj = (fecha) => { globalThis.Date = class extends Real { constructor(...x) { super(...(x.length ? x : [fecha])); } static now() { return Real.parse(fecha); } }; };
  try {
    for (const [deA, deB] of [["2001-01-01", "2030-01-01"], ["2030-01-01", "2001-01-01"]]) {
      const { n, a, b } = dos();
      reloj(deB);
      b.escribe("de b");
      reloj(deA);
      a.vacia();
      a.escribe("nuevo");
      calma(n, b, a);
      assert.deepEqual([a.texto, b.texto, a.aparte], ["nuevo", "nuevo", ["de b"]]);
    }
  } finally {
    globalThis.Date = Real;
  }
});

test("un dispositivo con el sitio de antes: su copia no vuelve, lo que cambió queda aparte y no se pierde ningún vaciado", () => {
  const n = nube(), a = dispositivo(), v = viejo();
  v.escribe("hola");
  v.sincroniza(n);
  a.sincroniza(n);
  assert.equal(a.lista.id, undefined);
  a.vacia();
  for (let i = 0; i < 3; i++) { a.sincroniza(n); v.sincroniza(n); }
  a.sincroniza(n);
  assert.deepEqual([a.texto, a.aparte, v.texto], ["", [], "hola"], "la copia idéntica, aunque el viejo la vuelva a subir");
  v.escribe("hola, y más");
  for (let i = 0; i < 3; i++) { v.sincroniza(n); a.sincroniza(n); }
  assert.deepEqual([a.texto, a.aparte], ["", ["hola, y más"]]);
  a.descarta();
  for (let i = 0; i < 3; i++) { v.sincroniza(n); a.sincroniza(n); }
  assert.deepEqual([a.texto, a.aparte, [...a.m.keys()].some((k) => k.includes(":aparte:"))], ["", [], false], "descartada, no reaparece ni queda guardada");
  a.escribe("nuevo");
  a.vacia();
  a.sincroniza(n);
  v.sincroniza(n);
  const c = dispositivo();
  c.sincroniza(n);
  assert.deepEqual([c.texto, c.aparte], ["", []]);
  // Ya actualizado, su copia se saca también ahí.
  const actualizado = dispositivo(K, Object.fromEntries(v.m));
  calma(n, actualizado, a);
  assert.deepEqual([actualizado.texto, actualizado.aparte], ["", []]);
});

test("la copia sin id se compara dentro de la misma lista y la misma versión, y la marca no guarda el texto", () => {
  const n = nube(), a = dispositivo(K, { [K]: JSON.stringify(con("secreto")), "gufa:c:otro/evaluacion:borrador": JSON.stringify(con("secreto")), [`${K}:2`]: JSON.stringify(con("secreto")) });
  a.sincroniza(n);
  a.vacia();
  a.sincroniza(n);
  assert.deepEqual(Object.keys(a.avance).filter((k) => k.includes("borrador")).sort(), ["gufa:c:otro/evaluacion:borrador", `${K}:2`].sort());
  const marca = Object.entries(a.avance).filter(([k]) => k.includes(":vaciado:"));
  assert.equal(marca.length, 1);
  assert.equal(JSON.stringify(marca).includes("secreto"), false);
});

test("con versiones: vaciar la de hoy no toca la anterior, y la lista vacía queda escrita en los dos", () => {
  const n = nube(), V2 = `${K}:2`, a = dispositivo(V2), b = dispositivo(V2);
  a.m.set(K, JSON.stringify(con("de antes")));
  a.escribe("hola");
  a.sincroniza(n);
  b.sincroniza(n);
  a.vacia();
  calma(n, b, a);
  for (const d of [a, b]) assert.deepEqual([d.m.has(V2), sinNada(d.lista), JSON.parse(d.m.get(K)).frases[1]], [true, true, "de antes"]);
  // Los dos empezaron de la versión anterior, cada uno por su lado: lo de b no lo había visto nadie.
  const [c, e] = [dispositivo(V2), dispositivo(V2)], m = nube();
  c.escribe("de c", con("de antes"));
  e.escribe("de e", con("de antes"));
  c.vacia();
  calma(m, e, c);
  for (const d of [c, e]) assert.deepEqual([d.texto, d.aparte], ["", ["de e"]]);
});

test("la lista de antes de los borradores tampoco vuelve desde el servidor", () => {
  const n = nube(), V = `${BASE}:lista`, a = dispositivo(K, { [K]: JSON.stringify({ ...VACIO, consignas: undefined, marcadas: [0, 2] }) });
  n.avance = { [V]: "[0,2]" };
  a.vacia();
  a.sincroniza(n);
  assert.deepEqual([a.m.has(V), a.m.has(K), a.apartes.length], [false, false, 0]);
  n.avance = { [V]: "[0,1]" };
  a.sincroniza(n);
  assert.deepEqual([a.m.has(V), a.m.has(K), a.apartes[0].borrador.marcadas], [false, false, [0, 1]]);
});

test("un archivo restaurado a propósito trae su borrador a una lista vacía, con otro id, y con algo escrito no lo pisa", () => {
  const { n, a, b } = dos(), archivo = a.avance;
  const restaura = (d) => { const { avance, cambiadas } = juntarArchivo(d.avance, archivo); for (const k of cambiadas) k in avance ? d.m.set(k, avance[k]) : d.m.delete(k); return cambiadas; };
  a.vacia();
  calma(n, a, b);
  const antes = JSON.parse(archivo[K]).id;
  assert.deepEqual(restaura(a).filter((k) => !esCopia(k)), [K]);
  assert.notEqual(a.lista.id, antes);
  assert.deepEqual(restaura(a), [], "repetir no cambia nada");
  calma(n, b, a);
  assert.deepEqual([a.texto, b.texto, a.aparte], ["hola", "hola", []]);
  b.escribe("otra cosa");
  assert.deepEqual(restaura(b).filter((k) => !esCopia(k)), []);
  assert.equal(b.texto, "otra cosa");
});

test("vaciar una lista vacía no deja marca, y las frases sueltas que quedan a la vista siguen", () => {
  const a = dispositivo();
  a.vacia();
  assert.equal(a.m.size, 0);
  const n = nube(), b = dispositivo();
  a.escribe("hola");
  a.sincroniza(n);
  b.sincroniza(n);
  a.vacia({ ...VACIO, sueltas: ["suelta"] });
  calma(n, b, a);
  for (const d of [a, b]) assert.deepEqual([d.texto, d.lista.sueltas, d.aparte], ["", ["suelta"], []]);
});

test("una pestaña que quedó con el borrador vaciado en otro lado: si se sigue escribiendo ahí, queda en la lista y no también aparte", () => {
  const { n, a, b } = dos();
  const enPantalla = b.escribe("de b");
  a.vacia();
  calma(n, a, b);
  assert.deepEqual([b.texto, b.aparte], ["", ["de b"]]);
  b.escribe("de b, sigue", enPantalla);
  calma(n, b, a);
  for (const d of [a, b]) assert.deepEqual([d.texto, d.aparte], ["de b, sigue", []]);
});

test("no toca intentos, aprobados, otras claves ni lo que no se puede leer", () => {
  const otras = { [`${BASE}:intentos`]: '{"intentos":[{"id":"x","fecha":"2026-12-01"}]}', [`${BASE}:aprobada`]: '{"marcas":[]}', [BASE]: '{"intentos":[]}', "gufa:borrador:c:t/01:paso": "texto", "gufa:c:t/01": '{"completos":["a"]}' };
  const { n, a, b } = dos();
  for (const [k, v] of Object.entries(otras)) b.m.set(k, v);
  a.vacia();
  calma(n, b, a);
  for (const [k, v] of Object.entries(otras)) assert.equal(a.m.get(k), b.m.get(k) && v, k);
  // Una marca rota no saca nada.
  assert.equal(juntar({ [K]: JSON.stringify(con("x")) }, { [`${BASE}:vaciado::roto`]: "{" }).avance[K], JSON.stringify(con("x")));
  assert.equal(juntar({ [K]: "{roto" }, {}).avance[K], "{roto");
});

test("lo que se vació o se guardó después no queda aparte, tampoco si ya lo estaba en otro dispositivo", () => {
  for (const orden of ["ab", "ba"]) {
    const { n, a, b } = dos();
    b.escribe("hola de b");
    b.sincroniza(n);
    a.vacia();
    a.sincroniza(n);
    assert.deepEqual(a.aparte, ["hola de b"], "a no la había visto");
    b.vacia();
    for (const x of orden) (x === "a" ? a : b).sincroniza(n);
    calma(n, a, b);
    assert.deepEqual([a.texto, b.texto, a.aparte, b.aparte], ["", "", [], []], orden);
    assert.equal(JSON.stringify(n.avance).includes("hola de b"), false);
  }
});

test("una página que no vio lo último no lo pisa al escribir, vaciar ni recuperar: queda aparte", () => {
  // En la de a sigue «hola». b vació y escribió otra cosa, que llegó a lo guardado de a.
  const llega = () => { const x = dos(), vieja = x.a.lista; x.b.vacia(); x.b.escribe("nuevo"); x.b.sincroniza(x.n); x.a.escribe("hola", vieja); x.a.m.set(K, JSON.stringify(vieja)); x.a.sincroniza(x.n); return { ...x, vieja }; };
  let x = llega();
  x.a.escribe("hola, sigue", x.vieja);
  calma(x.n, x.a, x.b);
  assert.deepEqual([x.a.texto, x.a.aparte.includes("nuevo"), x.b.texto], ["hola, sigue", true, "nuevo"]);
  x = llega();
  x.a.vacia(undefined, x.vieja);
  assert.deepEqual([x.a.texto, x.a.aparte.includes("nuevo")], ["", true]);
  // Dos pestañas del mismo dispositivo, sin llave.
  const a = dispositivo(), uno = a.pestana();
  const enUna = uno.editar(con("hola")), otra = a.pestana();
  otra.editar({ ...enUna, frases: { 1: "hola con mucho más" } });
  assert.equal(uno.cambio(), true);
  uno.vaciar(enUna);
  assert.deepEqual([a.texto, a.aparte], ["", ["hola con mucho más"]]);
  assert.equal(uno.cambio(), false);
  // Y al recuperar, lo que había y lo que esta no vio quedan los dos.
  const enOtra = otra.editar(con("de la otra")), [aparte] = uno.apartes();
  uno.recuperar(aparte, con("de la una"));
  assert.ok(enOtra.id);
  assert.deepEqual([a.texto, a.aparte], ["hola con mucho más", ["de la otra", "de la una"]]);
  // Una edición propia no es un conflicto, tampoco de un borrador sin id.
  const c = dispositivo(K, { [K]: JSON.stringify(con("sin id")) });
  c.escribe("sin id, sigue");
  c.escribe("sin id, sigue más");
  assert.deepEqual([c.texto, c.aparte], ["sin id, sigue más", []]);
});

test("lo que quedó aparte entre dos pestañas sigue ahí aunque la otra tome el borrador y escriba", () => {
  const a = dispositivo(), una = a.pestana(), otra = a.pestana(), base = una.editar(con("base"));
  una.editar({ ...base, frases: { 1: "base y un párrafo" } });
  const b = otra.editar({ ...base, frases: { 1: "base b" } }); // no había visto el párrafo
  assert.deepEqual([a.texto, a.aparte], ["base b", ["base y un párrafo"]]);
  una.leido();
  const sigue = una.editar({ ...b, frases: { 1: "base b." } });
  assert.deepEqual(a.aparte, ["base y un párrafo"], "al seguir");
  una.vaciar(sigue);
  assert.deepEqual([a.texto, a.aparte], ["", ["base y un párrafo"]], "al vaciar");
});

test("una lista que quedó sin nada a mano, y que nadie vació, no pisa lo que escribió otro dispositivo", () => {
  for (const clave of [K, `${K}:2`]) {
    const n = nube(), a = dispositivo(clave), b = dispositivo(clave);
    const nada = (d) => { d.pestana().editar({ ...d.lista, marcadas: [], frases: {} }); };
    a.escribe("x");
    nada(a);
    assert.ok(a.lista.id && sinNada(a.lista));
    b.escribe("TRABAJO");
    b.sincroniza(n);
    calma(n, a);
    assert.deepEqual([a.texto, JSON.parse(n.avance[clave]).frases[1]], ["TRABAJO", "TRABAJO"], clave);
    // Frente a una copia anterior de lo mismo, sigue sin nada. También si hubo un vaciado antes.
    for (const antes of [false, true]) {
      const m = nube(), c = dispositivo(clave), e = dispositivo(clave);
      if (antes) { c.escribe("viejo"); c.vacia(); }
      c.escribe("hola");
      c.sincroniza(m);
      e.sincroniza(m);
      nada(c);
      c.sincroniza(m);
      assert.equal(c.texto, "", `${clave} ${antes}: no vuelve de su copia`);
      e.escribe("hola, sigue");
      e.sincroniza(m);
      c.sincroniza(m);
      assert.equal(c.texto, "hola, sigue", `${clave} ${antes}: lo que se siguió en el otro sí llega`);
    }
  }
});

test("un borrador sin nada y sin id tampoco pisa lo que escribió otro dispositivo", () => {
  // «Vaciar» sobre una lista vacía, y el que dejaba el sitio de antes al vaciar o al guardar un intento.
  const casos = [() => { const d = dispositivo(`${K}:2`); d.vacia(); return d; }, () => dispositivo(`${K}:2`, { [`${K}:2`]: JSON.stringify(VACIO) }), () => dispositivo(K, { [K]: JSON.stringify(VACIO) })];
  for (const [i, nuevo] of casos.entries()) {
    const n = nube(), a = nuevo(), b = dispositivo(i < 2 ? `${K}:2` : K);
    b.escribe("TRABAJO");
    b.sincroniza(n);
    calma(n, a);
    assert.equal(a.texto, "TRABAJO", `caso ${i}`);
    assert.equal(JSON.parse(n.avance[i < 2 ? `${K}:2` : K]).frases[1], "TRABAJO", `caso ${i}, en el servidor`);
  }
  // Si ninguno de los dos tiene id, sigue como siempre: queda el de acá.
  const n = nube(), viejo = dispositivo(`${K}:2`, { [`${K}:2`]: JSON.stringify(con("copia")) }), a = casos[1]();
  viejo.sincroniza(n);
  a.sincroniza(n);
  assert.equal(a.texto, "");
});

test("restaurar otra vez el mismo archivo, después de borrar todo a mano, es otro borrador", () => {
  const archivo = { [K]: JSON.stringify(con("del archivo")) }, primera = {};
  restaurarBorradores(primera, archivo);
  const a = dispositivo(K, primera), id = a.lista.id;
  a.pestana().editar({ ...a.lista, marcadas: [], frases: {} });
  const n = nube(), c = dispositivo();
  a.sincroniza(n);
  c.sincroniza(n);
  const segunda = { [K]: JSON.stringify(a.lista) };
  restaurarBorradores(segunda, archivo);
  assert.notEqual(JSON.parse(segunda[K]).id, id);
  const otra = dispositivo(K, segunda);
  otra.sincroniza(n);
  calma(n, c, otra);
  assert.deepEqual([c.texto, otra.texto], ["del archivo", "del archivo"]);
});

test("el aviso distingue un vaciado en otro dispositivo de dos pestañas que se pisan sin vaciar", () => {
  const dice = (d) => d.apartes.map((a) => [a.borrador.frases[1], a.vaciada]);
  // Vaciado en a. b tenía cambios sin sincronizar: los dos dicen que no se borraron al vaciar.
  const { n, a, b } = dos();
  b.escribe("de b");
  a.vacia();
  calma(n, a, b);
  assert.deepEqual([dice(a), dice(b)], [[["de b", true]], [["de b", true]]], "vaciado en otro dispositivo");
  // Recuperar y volver a lo que había: sigue siendo cierto.
  a.escribe("nuevo");
  a.recupera();
  assert.deepEqual(a.apartes.map((x) => x.de), ["lista"]);
  calma(n, a, b);
  b.recupera();
  assert.deepEqual(dice(b), [["de b", true]], "al volver a lo que había");

  // Dos pestañas, sin vaciar nada. Y también si la lista se había vaciado antes de empezar.
  for (const antes of [false, true]) {
    const d = dispositivo(), una = d.pestana(), otra = d.pestana();
    if (antes) { d.escribe("viejo"); d.vacia(); }
    for (const p of [una, otra]) p.leido();
    una.editar({ ...d.lista, ...con("una") });
    const vista = otra.editar(con("otra"));
    assert.deepEqual(dice(d), [["una", false]], `dos pestañas, antes ${antes}`);
    // Recuperar cambia uno por otro: tampoco es vaciar.
    const puesta = otra.recuperar(d.apartes[0], vista);
    otra.recuperar(d.apartes[0], puesta);
    assert.deepEqual(dice(d), [["una", false]], `al volver a lo que había, antes ${antes}`);
    // Si después se vacía sin recuperarlo, sí: no se borró al vaciar.
    d.vacia();
    assert.deepEqual(dice(d), [["una", true]], `y después se vació, antes ${antes}`);
  }
});

test("lo escrito después de vaciar no hereda el aviso de lo que se había recuperado antes", () => {
  const { n, a, b } = dos(), dice = () => a.apartes.map((x) => [x.borrador.frases[1], x.vaciada]);
  b.escribe("de b");
  a.vacia();
  calma(n, a, b);
  a.escribe("nuevo");
  a.recupera();
  // Se guarda un intento con lo recuperado, se escribe otra cosa y se vuelve a lo que había.
  const pagina = a.pestana();
  pagina.vaciar(a.lista, undefined, "intento");
  a.escribe("fresco");
  a.recupera();
  assert.deepEqual([a.texto, dice()], ["nuevo", [["fresco", false]]]);
  calma(n, a, b);
  assert.deepEqual(dice(), [["fresco", false]]);
});

test("guardar un intento no es vaciar la lista: el aviso no lo dice", () => {
  const { n, a, b } = dos(), pagina = a.pestana();
  b.escribe("de b");
  pagina.vaciar(a.lista, undefined, "intento");
  calma(n, a, b);
  assert.deepEqual([a.texto, b.texto, ...[a, b].flatMap((d) => d.apartes.map((x) => [x.borrador.frases[1], x.vaciada]))], ["", "", ["de b", false], ["de b", false]]);
});

test("los textos de lo que quedó aparte, si se vació la lista y si no, en los dos idiomas", () => {
  const de = (i) => { const { vaciada, deOtro, cambiado } = JSON.parse(readFileSync(new URL(`../site/src/textos/${i}.json`, import.meta.url), "utf8")).evaluarte.lista.aparte; return [vaciada.vacia, vaciada.escrita, deOtro.vacia, deOtro.escrita, cambiado.texto]; };
  assert.deepEqual(de("es"), [
    "Hay cambios de esta lista que no se borraron cuando la vaciaste. Quedaron guardados aparte: podés recuperarlos o descartarlos. Si los descartás, se borran.",
    "Hay cambios de esta lista que no se borraron cuando la vaciaste. Quedaron guardados aparte. Si los recuperás, lo que hay ahora en la lista pasa a quedar aparte; si los descartás, se borran.",
    "Había otros cambios en esta lista. Quedaron guardados aparte: podés recuperarlos o descartarlos. Si los descartás, se borran.",
    "Había otros cambios en esta lista. Quedaron guardados aparte. Si los recuperás, lo que hay ahora en la lista pasa a quedar aparte; si los descartás, se borran.",
    "Recuperaste esos cambios. Lo que había en la lista quedó guardado aparte: podés volver a ponerlo o descartarlo. Si lo descartás, se borra.",
  ]);
  assert.deepEqual(de("en"), [
    "Some changes to this checklist weren’t deleted when you cleared it. They were saved separately: you can restore them or discard them. If you discard them, they’re deleted.",
    "Some changes to this checklist weren’t deleted when you cleared it. They were saved separately. If you restore them, what’s in the checklist now is set aside instead; if you discard them, they’re deleted.",
    "There were other changes in this checklist. They were saved separately: you can restore them or discard them. If you discard them, they’re deleted.",
    "There were other changes in this checklist. They were saved separately. If you restore them, what’s in the checklist now is set aside instead; if you discard them, they’re deleted.",
    "You restored those changes. What was in the checklist was saved separately: you can put it back or discard it. If you discard it, it’s deleted.",
  ]);
});

test("restaurar un archivo no tapa las casillas guardadas antes de que hubiera borradores", () => {
  const junto = { [`${BASE}:lista`]: "[1,2]" };
  restaurarBorradores(junto, { [K]: JSON.stringify(con("del archivo")) });
  assert.deepEqual(junto, { [`${BASE}:lista`]: "[1,2]" });
});

test("algo aparte que dice lo mismo que la lista no aparece al seguir escribiendo", () => {
  const a = dispositivo(K, { [`${BASE}:aparte::x~1`]: JSON.stringify({ de: "otro", borrador: con("hola", { id: "x", ediciones: { p: 1 }, vio: [] }) }) });
  a.escribe("hola");
  assert.deepEqual(a.aparte, []);
  a.escribe("hola!");
  assert.deepEqual([a.texto, a.aparte], ["hola!", []]);
});

test("la huella no depende del orden de las casillas ni de las claves", () => {
  for (const suya of [{ frases: { 2: "b", 1: "a" }, marcadas: [2, 1], confianza: [], consignas: {}, caso: "" }, { ...VACIO, marcadas: [1, 2], frases: { 1: "a", 2: "b" } }]) {
    const n = nube(), a = dispositivo(K, { [K]: JSON.stringify({ ...VACIO, marcadas: [1, 2], frases: { 1: "a", 2: "b" } }) }), b = dispositivo(K, { [K]: JSON.stringify(suya) });
    a.vacia();
    calma(n, a, b);
    assert.deepEqual([b.texto, b.aparte], ["", []]);
  }
  // Frases que no son números también: las claves llegan en cualquier orden.
  const n = nube(), a = dispositivo(K, { [K]: JSON.stringify(con("x", { nota: { uno: 1, dos: 2 } })) }), b = dispositivo(K, { [K]: JSON.stringify(con("x", { nota: { dos: 2, uno: 1 } })) });
  a.vacia();
  calma(n, a, b);
  assert.deepEqual([b.texto, b.aparte], ["", []]);
});

test("dos vaciados de la misma copia sin id: conocer uno alcanza", () => {
  const datos = { [K]: JSON.stringify(con("hola")) }, n = nube(), a = dispositivo(K, datos), b = dispositivo(K, datos);
  a.vacia();
  b.vacia();
  a.escribe("nuevo");
  calma(n, b, a);
  assert.deepEqual([a.texto, b.texto, a.aparte], ["nuevo", "nuevo", []]);
});

test("de varias copias del mismo borrador queda aparte la última, y descartarla alcanza a las anteriores aunque lleguen tarde", () => {
  const { n, a, b } = dos(), c = dispositivo();
  b.escribe("hola mu");
  b.sincroniza(n);
  c.sincroniza(n); // se queda con la del medio
  b.escribe("hola mundo");
  const { [K]: _, ...sin } = n.avance; // a vacía sin haber visto ninguna
  a.vacia();
  a.sincroniza(n);
  assert.deepEqual([a.aparte, K in sin], [["hola mu"], false]);
  b.sincroniza(n);
  a.sincroniza(n);
  assert.deepEqual([a.aparte, b.aparte], [["hola mundo"], ["hola mundo"]]);
  a.descarta();
  calma(n, a, b, c);
  for (const d of [a, b, c]) assert.deepEqual([d.texto, d.aparte], ["", []]);
});

test("con un solo dispositivo no aparece nada aparte, aunque la lista quede sin nada a mano en el medio", () => {
  const n = nube(), a = dispositivo();
  a.escribe("primero");
  a.sincroniza(n);
  a.escribe("");
  a.m.set(K, JSON.stringify({ ...a.lista, marcadas: [], frases: {} }));
  a.sincroniza(n);
  a.escribe("otra");
  a.vacia();
  calma(n, a);
  assert.deepEqual([a.texto, a.aparte], ["", []]);
});

test("lo que quedó aparte en una versión anterior de la lista se ve en la de hoy, con cada casilla en su lugar", () => {
  const { n, a, b } = dos();
  b.escribe("de b");
  a.vacia();
  a.sincroniza(n);
  // El sitio pasa a la versión 2: la casilla 1 ahora es la 4.
  const V2 = `${K}:2`, pasar = ({ caso, confianza, marcadas, frases }) => ({ caso, confianza, marcadas: marcadas.map((x) => x + 3), frases: Object.fromEntries(Object.entries(frases).map(([k, v]) => [Number(k) + 3, v])) });
  const hoy = dispositivo(V2, Object.fromEntries(b.m), { anteriores: [{ version: "", pasar }] });
  hoy.sincroniza(n);
  assert.deepEqual(hoy.apartes.map((x) => [x.borrador.marcadas, x.borrador.frases]), [[[4], { 4: "de b" }]]);
  hoy.recupera();
  calma(n, hoy, a);
  assert.deepEqual([hoy.lista.frases, hoy.aparte.length, a.aparte], [{ 4: "de b" }, 0, []]);
  // Un vaciado de una versión no toca la otra.
  hoy.vacia();
  a.escribe("en la 1");
  calma(n, a, hoy);
  assert.deepEqual([a.texto, a.aparte], ["en la 1", []]);
});

test("recuperar lo mismo en dos dispositivos da el mismo borrador: vaciarlo en uno lo saca del otro", () => {
  const { n, a, b } = dos();
  b.escribe("de b");
  a.vacia();
  calma(n, b, a);
  for (const d of [a, b]) { d.escribe("nuevo"); }
  a.m.set(K, b.m.get(K));
  a.recupera();
  b.recupera();
  calma(n, a, b);
  for (const d of [a, b]) assert.deepEqual([d.texto, d.aparte], ["de b", ["nuevo"]]);
  b.vacia();
  calma(n, a, b);
  for (const d of [a, b]) assert.deepEqual([d.texto, d.aparte], ["", ["nuevo"]]);
});

test("si no hay lugar para la marca, vaciar no borra nada y avisa", () => {
  const datos = new Map([[K, JSON.stringify(con("hola"))]]), antes = datos.get(K);
  const guardado = { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => { if (k.includes(":vaciado:")) throw new Error("lleno"); datos.set(k, v); }, removeItem: (k) => void datos.delete(k), claves: () => [...datos.keys()] };
  const pagina = borradorLocal(K, { guardado });
  assert.throws(() => pagina.vaciar(con("hola")), /lleno/);
  assert.equal(datos.get(K), antes);
});

// --- La evaluación cambia de versión con un borrador a medio escribir

const K2 = `${K}:2`, sinQuien = ({ id: _i, ediciones: _e, vio: _v, ...b }) => b;
/** Un dispositivo que puede abrir la página de la versión 1 o la de la 2, que muestra lo de la 1 mientras no tiene lo suyo. */
function conVersiones(datos = {}) {
  const d1 = dispositivo(K, datos), { m } = d1;
  const guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  const lee = (k) => leerBorrador(JSON.parse(m.get(k) ?? "null"));
  const abrir = (v) => {
    const p = v === 1 ? borradorLocal(K, { guardado }) : borradorLocal(K2, { guardado, anteriores: [{ version: "", pasar: sinQuien }] });
    const lista = () => (v === 1 ? lee(K) : m.has(K2) ? lee(K2) : sinQuien(lee(K)));
    const x = {
      v, p, ve: lista(), lista,
      mira() { x.ve = lista(); p.leido(); return x; },
      get texto() { return lista().frases[1] ?? ""; },
      get aparte() { return p.apartes().map((a) => a.borrador.frases[1]).sort(); },
      escribe(t) { x.ve = p.editar({ ...x.ve, marcadas: [1], frases: { 1: t } }); },
      vacia(por) { x.ve = p.vaciar(x.ve, VACIO, por); },
    };
    return x;
  };
  return { m, abrir, get ve() { const x = abrir(2); return [x.texto, x.aparte]; }, sincroniza: d1.sincroniza };
}
const ORDENES = ["ab", "ba"].map((o) => [o, (a, b) => (o === "ab" ? [a, b] : [b, a])]);

test("entre versiones: vaciar o guardar un intento en la nueva no revive lo de la anterior, y lo que nadie vio queda aparte", () => {
  for (const por of [undefined, "intento"]) for (const conId of [true, false]) for (const [orden, en] of ORDENES) {
    const n = nube(), a = conVersiones(), b = conVersiones();
    // Cada uno escribió lo suyo en la 1, sin sincronizar.
    for (const [d, t] of [[a, "de a"], [b, "de b"]]) conId ? d.abrir(1).escribe(t) : d.m.set(K, JSON.stringify(con(t)));
    a.abrir(2).vacia(por);
    calma(n, ...en(a, b));
    for (const d of [a, b]) {
      assert.deepEqual(d.ve, ["", ["de b"]], `${por} ${conId} ${orden}`);
      assert.equal(d.abrir(2).p.apartes()[0].vaciada, !por, "dice que se vació solo si fue a mano");
    }
  }
});

test("entre versiones: lo que otro dispositivo le sumó al borrador en la anterior se ve aparte en la nueva, y se puede recuperar o descartar", () => {
  for (const que of ["vacia", "sigue"]) for (const luego of ["recupera", "descarta"]) for (const [orden, en] of ORDENES) {
    const n = nube(), a = conVersiones(), b = conVersiones(), donde = `${que} ${luego} ${orden}`;
    a.abrir(1).escribe("hola");
    a.sincroniza(n);
    b.sincroniza(n);
    b.abrir(1).escribe("hola, y lo de b");
    que === "vacia" ? a.abrir(2).vacia() : a.abrir(2).escribe("hola, de a");
    calma(n, ...en(a, b));
    const suya = que === "vacia" ? "" : "hola, de a";
    for (const d of [a, b]) assert.deepEqual(d.ve, [suya, ["hola, y lo de b"]], donde);
    const x = a.abrir(2), [aparte] = x.p.apartes();
    luego === "recupera" ? x.p.recuperar(aparte, x.ve) : x.p.descartar(aparte);
    calma(n, ...en(a, b));
    for (const d of [a, b]) assert.deepEqual(d.ve, luego === "recupera" ? ["hola, y lo de b", suya ? [suya] : []] : [suya, []], donde);
  }
});

test("entre versiones: seguir en la nueva deja el de la anterior donde estaba, sin mostrarlo dos veces, y no va y viene del servidor", () => {
  for (const [orden, en] of ORDENES) {
    const n = nube(), a = conVersiones(), b = conVersiones();
    a.abrir(1).escribe("hola");
    calma(n, ...en(a, b));
    a.abrir(2).escribe("hola, sigue");
    calma(n, ...en(a, b));
    const c = conVersiones();
    c.sincroniza(n);
    const subido = firma(n.avance);
    for (const d of [a, b, c]) {
      assert.deepEqual([d.ve, d.abrir(1).texto], [["hola, sigue", []], "hola"], orden);
      d.sincroniza(n);
      assert.equal(firma(n.avance), subido, "el servidor queda igual");
    }
  }
});

test("entre versiones: si el de la anterior cambia mientras se ve en la nueva, la página se entera, y si no llegó a verlo queda aparte", () => {
  const a = conVersiones();
  a.abrir(1).escribe("hola");
  const hoy = a.abrir(2);
  assert.equal(hoy.p.cambio(), false);
  a.abrir(1).escribe("hola, y más");
  assert.equal(hoy.p.cambio(), true);
  hoy.vacia();
  assert.deepEqual([a.ve, hoy.p.apartes()[0].vaciada], [["", ["hola, y más"]], true]);
  // Lo mismo con el aviso ya en pantalla: descartar alcanza a lo que se mostró, y no a lo que se escribió después.
  const [mostrado] = hoy.p.apartes();
  a.abrir(1).escribe("hola, y más, y más");
  hoy.p.descartar(mostrado);
  assert.deepEqual(a.ve, ["", ["hola, y más, y más"]]);
});

test("entre versiones: vaciar en la nueva lo saca enseguida de la anterior, también su copia", () => {
  const n = nube(), a = conVersiones();
  a.abrir(1).escribe("hola");
  a.sincroniza(n);
  assert.ok([...a.m.keys()].some((k) => k.includes(":copia:")));
  a.abrir(2).vacia();
  assert.deepEqual([a.m.has(K), [...a.m].filter(([, v]) => v.includes("hola"))], [false, []]);
});

test("entre versiones: recuperar algo mientras se ve el de la anterior lo cambia de lugar una sola vez", () => {
  const n = nube(), a = conVersiones(), b = conVersiones();
  a.abrir(1).escribe("de a");
  b.abrir(1).escribe("de b");
  calma(n, a, b);
  assert.deepEqual(a.ve, ["de a", ["de b"]]);
  const x = a.abrir(2);
  x.p.recuperar(x.p.apartes()[0], x.ve);
  assert.deepEqual(a.ve, ["de b", ["de a"]]);
  x.p.descartar(x.p.apartes()[0]);
  assert.deepEqual(a.ve, ["de b", []], "descartado, no queda otra vez el de la anterior");
});

test("entre versiones: lo que quedó aparte se ve aunque la lista de hoy tenga las mismas palabras, como dentro de una versión", () => {
  const n = nube(), a = conVersiones(), b = conVersiones();
  a.abrir(1).escribe("hola");
  b.abrir(1).escribe("chau");
  a.abrir(2).escribe("hola y chau");
  calma(n, a, b);
  assert.deepEqual(a.ve, ["hola y chau", ["chau"]]);
});

test("entre versiones: vaciar una lista que no tenía nada no tapa lo que otro dispositivo escribió en la anterior", () => {
  for (const conId of [true, false]) for (const [orden, en] of ORDENES) {
    const n = nube(), a = conVersiones(), b = conVersiones();
    conId ? b.abrir(1).escribe("de b") : b.m.set(K, JSON.stringify(con("de b")));
    a.abrir(2).vacia();
    calma(n, ...en(a, b));
    for (const d of [a, b]) assert.deepEqual(d.ve, ["de b", []], `${conId} ${orden}`);
  }
});

test("entre versiones: con tres, se sigue con el de la última que tenga", () => {
  const m = new Map(), guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  const anteriores = [{ version: "", pasar: sinQuien }, { version: "2", pasar: sinQuien }];
  borradorLocal(K, { guardado }).editar(con("en la 1"));
  borradorLocal(K2, { guardado, anteriores: anteriores.slice(0, 1) }).editar(con("en la 2"));
  const p = borradorLocal(`${K}:3`, { guardado, anteriores });
  p.vaciar(con("en la 2"));
  assert.deepEqual([m.has(K2), p.apartes()], [false, []]);
});

test("entre versiones: el que ya había pasado a la nueva con un sitio que no dejaba marcas no aparece aparte, ni al restaurar un archivo", () => {
  const datos = { [K]: JSON.stringify(con("hola")), [K2]: JSON.stringify(con("lo corregí")) };
  for (const que of ["escribe", "vacia", "recupera"]) {
    const a = conVersiones(datos), x = a.abrir(2);
    assert.deepEqual(a.ve, ["lo corregí", []]);
    if (que === "escribe") x.escribe("y lo sigo");
    else if (que === "vacia") x.vacia();
    else {
      a.m.set(`${BASE}:aparte:2:x`, JSON.stringify({ de: "otro", borrador: con("de otro", { id: "x", ediciones: { p: 1 }, vio: [] }) }));
      x.p.recuperar(x.p.apartes()[0], x.ve);
      x.p.descartar(x.p.apartes()[0]);
    }
    assert.deepEqual(a.ve, [{ escribe: "y lo sigo", vacia: "", recupera: "de otro" }[que], []], que);
  }
  // El archivo de quien pasó a la nueva con el sitio de hoy también trae los dos.
  const e = conVersiones();
  e.abrir(1).escribe("hola");
  e.abrir(2).escribe("lo corregí");
  for (const archivo of [datos, Object.fromEntries(e.m)]) for (const de of [{}, { [K2]: JSON.stringify(VACIO) }]) {
    const c = conVersiones(de), { avance } = juntarArchivo(avanceDe(c.m), avanceDe(new Map(Object.entries(archivo))));
    for (const [k, v] of Object.entries(avance)) c.m.set(k, v);
    assert.deepEqual(c.ve, ["lo corregí", []]);
    c.abrir(2).vacia();
    assert.deepEqual(c.ve, ["", []]);
  }
});

test("entre versiones: lo que ya se vació o se guardó en la nueva con un sitio que no dejaba marcas no reaparece", () => {
  const main = { [K]: JSON.stringify(con("ya guardado")), [K2]: JSON.stringify(VACIO) };
  // En un solo dispositivo, al escribir la primera letra y al vaciar.
  const uno = conVersiones(main), x = uno.abrir(2);
  x.escribe("n");
  assert.deepEqual(uno.ve, ["n", []]);
  x.vacia();
  assert.deepEqual(uno.ve, ["", []]);
  // En dos: b no toca nada. a ya había sincronizado con eso, o no.
  for (const antes of [true, false]) for (const [orden, en] of ORDENES) {
    const n = nube(), a = conVersiones(antes ? main : {}), b = conVersiones(main);
    if (antes) { n.avance = { ...main }; a.sincroniza(n); }
    const y = a.abrir(2);
    y.escribe("n");
    y.vacia();
    calma(n, ...en(a, b));
    for (const d of [a, b]) assert.deepEqual(d.ve, ["", []], `${antes} ${orden}`);
  }
  // Con tres versiones, los dos primeros de ese sitio.
  for (const que of ["escribe", "vacia"]) {
    const m = new Map([[K, JSON.stringify(con("uno"))], [K2, JSON.stringify(con("lo corregí"))]]), guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
    const p = borradorLocal(`${K}:3`, { guardado, anteriores: [{ version: "", pasar: sinQuien }, { version: "2", pasar: sinQuien }] });
    assert.deepEqual(p.apartes(), []);
    que === "escribe" ? p.editar(con("lo corregí y sigo")) : p.vaciar(con("lo corregí"));
    assert.deepEqual(p.apartes(), [], que);
  }
});

test("entre versiones: uno sin id que se estaba viendo queda aparte si de otro dispositivo llega el de la versión nueva", () => {
  for (const enLaDos of [VACIO, con("de a en la 2")]) for (const luego of ["descarta", "recupera"]) for (const [orden, en] of ORDENES) {
    const n = nube(), a = conVersiones({ [K2]: JSON.stringify(enLaDos) }), b = conVersiones({ [K]: JSON.stringify(con("vivo de b")) });
    assert.deepEqual(b.ve, ["vivo de b", []]);
    calma(n, ...en(a, b));
    const suya = enLaDos.frases[1] ?? "";
    for (const d of [a, b]) assert.deepEqual(d.ve, [suya, ["vivo de b"]], orden);
    b.abrir(2).escribe("n");
    calma(n, ...en(a, b));
    assert.deepEqual(b.ve, ["n", ["vivo de b"]], "sigue aparte después de escribir");
    const x = b.abrir(2), i = x.p.apartes().findIndex((y) => y.borrador.frases[1] === "vivo de b");
    luego === "descarta" ? x.p.descartar(x.p.apartes()[i]) : x.p.recuperar(x.p.apartes()[i], x.ve);
    calma(n, ...en(a, b));
    assert.deepEqual(b.ve, luego === "descarta" ? ["n", []] : ["vivo de b", ["n"]]);
  }
  // Si a ya lo había pasado, o tenía uno que lo incluye, no reaparece.
  for (const texto of ["hola", "hola, y más"]) for (const [orden, en] of ORDENES) {
    const n = nube(), a = conVersiones({ [K]: JSON.stringify(con(texto)), [K2]: JSON.stringify(VACIO) }), b = conVersiones({ [K]: JSON.stringify(con("hola")) });
    calma(n, ...en(a, b));
    a.abrir(2).escribe("n");
    calma(n, ...en(a, b));
    for (const d of [a, b]) assert.deepEqual(d.ve, ["n", []], `${texto} ${orden}`);
  }
});

test("entre versiones: lo que dejó ese sitio en el servidor se marca al bajarlo, y solo el de la anterior", () => {
  const n = { avance: { [K]: JSON.stringify(con("uno")), [K2]: JSON.stringify(con("lo corregí")) } }, a = conVersiones();
  a.abrir(2).escribe("de a");
  a.sincroniza(n);
  assert.deepEqual(a.ve, ["de a", ["lo corregí"]]);
  assert.deepEqual([...a.m.keys()].filter((k) => k.includes(":resuelto:")).map((k) => k.split(":resuelto:")[1].split(":")[0]), [""]);
});

test("entre versiones: con tres, uno sin id que nadie pasó se ve si la siguiente ya la escribió un sitio que deja marcas", () => {
  const m = new Map(), guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  borradorLocal(K2, { guardado, anteriores: [{ version: "", pasar: sinQuien }] }).editar(con("en la 2"));
  m.set(K, JSON.stringify(con("de una pestaña")));
  const p = borradorLocal(`${K}:3`, { guardado, anteriores: [{ version: "", pasar: sinQuien }, { version: "2", pasar: sinQuien }] });
  assert.deepEqual(p.apartes().map((x) => x.borrador.frases[1]), ["de una pestaña"]);
  p.editar(con("en la 3"));
  assert.deepEqual(p.apartes().map((x) => x.borrador.frases[1]), ["de una pestaña"]);
});

test("entre versiones: lo que escribe una pestaña con la página de main después de vaciar en la nueva se ve aparte, también al sincronizar", () => {
  const n = nube(), a = conVersiones(), b = conVersiones();
  a.abrir(1).escribe("hola");
  a.abrir(2).vacia();
  a.m.set(K, JSON.stringify(con("de la pestaña")));
  assert.deepEqual(a.ve, ["", ["de la pestaña"]]);
  calma(n, a, b);
  for (const d of [a, b]) assert.deepEqual(d.ve, ["", ["de la pestaña"]]);
});

test("entre versiones: si no hay lugar para la marca, vaciar no borra el de la anterior, y vaciar solo acá no lo muestra aparte", () => {
  const m = new Map([[K, JSON.stringify(con("hola"))]]);
  const guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (k.includes(":vaciado:")) throw new Error("lleno"); m.set(k, v); }, removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  const antes = [...m], p = borradorLocal(K2, { guardado, anteriores: [{ version: "", pasar: sinQuien }] });
  assert.throws(() => p.vaciar(con("hola")), /lleno/);
  assert.deepEqual([...m], antes);
  p.vaciarAca();
  assert.deepEqual([m.has(K), sinNada(leerBorrador(JSON.parse(m.get(K2)))), p.apartes()], [false, true, []]);
});

test("al azar, con páginas de las dos versiones a la vez: se estabiliza, nada vaciado vuelve y nada que no se haya visto se pierde", () => {
  let semilla = 23, conAparte = 0, pasaron = 0;
  const azar = (k) => { semilla = (semilla + 0x6d2b79f5) | 0; let x = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) % k; };
  for (let vuelta = 0; vuelta < 600; vuelta++) {
    const n = nube(), antes = vuelta % 3 ? {} : { [K]: JSON.stringify(con("t0.")) };
    n.avance = { ...antes };
    const ds = [conVersiones(antes), conVersiones(antes), conVersiones()], paginas = ds.flatMap((d) => [{ d, x: d.abrir(1) }, { d, x: d.abrir(1) }]);
    // Como en la otra prueba al azar. Lo que se vacía en la 1 puede seguir en la 2, si ya había pasado.
    const anterior = new Map(), muertos = new Set(), enLaUno = new Set(), descartados = new Set(), seguidos = new Set(), salvados = new Set(), alcanza = (t, donde) => { for (let y = t; y; y = anterior.get(y)) donde.add(y); };
    const todo = () => ds.flatMap((d) => d.ve.flat()).filter(Boolean);
    let t = 0;
    for (let paso = 0; paso < 25; paso++) {
      const pagina = paginas[azar(6)], { d } = pagina, que = azar(10), habia = todo();
      // La página se recarga y pasa a la versión nueva.
      if (pagina.x.v === 1 && !azar(5)) { pagina.x = d.abrir(2); pasaron++; }
      const { x } = pagina, { p, v } = x;
      if (vuelta % 2 === 0 || azar(3)) x.mira();
      const texto = x.ve.frases[1] ?? "", hay = p.apartes();
      if (que < 3) { anterior.set(`t${++t}.`, texto); x.escribe(`t${t}.`); alcanza(texto, seguidos); }
      else if (que < 5) { alcanza(texto, v === 1 ? enLaUno : muertos); x.vacia(); }
      else if (que === 5 && hay.length) { const a = hay[azar(hay.length)]; salvados.add(a.borrador.frases[1]).add(texto); x.ve = p.recuperar(a, x.ve); }
      else if (que === 6 && hay.length) { const a = hay[azar(hay.length)]; alcanza(a.borrador.frases[1], v === 1 ? enLaUno : descartados); p.descartar(a); }
      else d.sincroniza(n);
      const despues = new Set(todo());
      for (const y of habia) assert.ok(despues.has(y) || [muertos, enLaUno, descartados, seguidos].some((s) => s.has(y)), `vuelta ${vuelta}, paso ${paso}: se perdió ${y}`);
      conAparte += d.ve[1].length ? 1 : 0;
    }
    calma(n, ...ds);
    for (const y of todo()) assert.ok(!muertos.has(y) || salvados.has(y), `vuelta ${vuelta}: volvió ${y}`);
    for (const y of ds.flatMap((d) => d.ve[1])) assert.ok(!descartados.has(y) || salvados.has(y), `vuelta ${vuelta}: volvió aparte ${y}`);
  }
  assert.ok(conAparte > 200 && pasaron > 1000, `${conAparte} y ${pasaron}`);
});

test("lo que queda aparte se escribe antes que nada", () => {
  assert.deepEqual(["", ":vaciado::x", ":aparte::x", ":resuelto::x"].map((x) => esAparte(`${BASE}${x || ":borrador"}`)), [false, false, true, false]);
});

test("algo aparte que no se puede leer no se muestra", () => {
  assert.deepEqual(dispositivo(K, { [`${BASE}:aparte::x`]: "{", [`${BASE}:aparte::y`]: "{}" }).apartes, []);
});

test("al azar, con tres dispositivos y dos pestañas en cada uno: se estabiliza, nada vaciado vuelve y nada que no se haya visto se pierde", () => {
  let semilla = 7;
  const azar = (k) => { semilla = (semilla + 0x6d2b79f5) | 0; let x = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) % k; };
  let concurrentes = 0, atrasadas = 0;
  for (let vuelta = 0; vuelta < 3000; vuelta++) {
    const n = nube(), antes = vuelta % 3 ? {} : { [K]: JSON.stringify(con("t0", vuelta % 2 ? {} : { consignas: undefined })) };
    // En una de cada tres, dos ya tenían un borrador del sitio de antes, sin id, y también el servidor.
    n.avance = { ...antes };
    const ds = [dispositivo(K, antes), dispositivo(K, antes), dispositivo()], paginas = ds.flatMap((d) => [d, d].map((x) => ({ d: x, p: x.pestana(), ve: x.lista })));
    // Vaciar o descartar un texto alcanza también a los anteriores del mismo borrador. Seguirlo lo reemplaza.
    const anterior = new Map(), muertos = new Set(), descartados = new Set(), seguidos = new Set(), salvados = new Set(), alcanza = (x, donde) => { for (let y = x; y; y = anterior.get(y)) donde.add(y); };
    const todo = () => ds.flatMap((x) => [x.texto, ...x.aparte]).filter(Boolean);
    let t = 0;
    for (let paso = 0; paso < 25; paso++) {
      const x = paginas[azar(6)], { d, p } = x, que = azar(10), antes = todo();
      // Casi siempre está al día. Si no, trabaja con lo que ve.
      if (vuelta % 2 === 0 || azar(3)) { x.ve = d.lista; p.leido(); } else if (p.cambio()) atrasadas++;
      const texto = x.ve.frases[1] ?? "", hay = p.apartes();
      if (que < 3) { anterior.set(`t${++t}`, texto); x.ve = p.editar({ ...x.ve, marcadas: [1], frases: { 1: `t${t}` } }); alcanza(texto, seguidos); }
      else if (que < 5) { alcanza(texto, muertos); x.ve = p.vaciar(x.ve); }
      else if (que === 5 && hay.length) { const a = hay[azar(hay.length)]; salvados.add(a.borrador.frases[1]).add(texto); x.ve = p.recuperar(a, x.ve); }
      else if (que === 6 && hay.length) { const a = hay[azar(hay.length)]; alcanza(a.borrador.frases[1], descartados); p.descartar(a); }
      else d.sincroniza(n);
      const despues = new Set(todo());
      for (const y of antes) assert.ok(despues.has(y) || muertos.has(y) || descartados.has(y) || seguidos.has(y), `vuelta ${vuelta}: se perdió ${y}`);
      concurrentes += d.apartes.length ? 1 : 0;
    }
    calma(n, ...ds);
    // Lo vaciado no queda en ninguna lista ni aparte, si nadie lo recuperó ni lo dejó aparte a propósito. Lo descartado no vuelve a quedar
    // aparte; si en otro dispositivo seguía en la lista, ahí sigue.
    for (const y of todo()) assert.ok(!muertos.has(y) || salvados.has(y), `vuelta ${vuelta}: volvió ${y}`);
    for (const y of ds.flatMap((x) => x.aparte)) assert.ok(!descartados.has(y) || salvados.has(y), `vuelta ${vuelta}: volvió aparte ${y}`);
  }
  assert.ok(concurrentes > 500 && atrasadas > 1000, `${concurrentes} y ${atrasadas}`);
});

// Un dispositivo con el sitio de hoy (A) sale de su llave y vuelve, y otro con el sitio de antes (B) sube su lista encima en el medio.
// Los cinco casos del recuperado, y el que ya se perdía antes de que hubiera marcas de vaciado.
/** Salir: sincroniza y borra lo de este dispositivo. */
const salir = (d, n) => { d.sincroniza(n); d.m.clear(); };
const CON_EL_DE_ANTES = {
  "A escribe y sale; B tenía otra edición": { prepara: ({ n, a, b }) => { b.escribe("de B"); a.escribe("de A"); salir(a, n); b.sincroniza(n); }, lista: "de B", aparte: ["de A"] },
  "A recupera la edición de B": { prepara: ({ n, a, b }) => { apartada({ n, a, b }); a.recupera(); salir(a, n); b.sincroniza(n); }, lista: "de B", aparte: [] },
  "A recupera la edición de B y la sigue": { prepara: ({ n, a, b }) => { apartada({ n, a, b }); a.recupera(); a.escribe("de B, seguida por A"); salir(a, n); b.sincroniza(n); }, lista: "de B, seguida por A", aparte: [] },
  "A tenía algo nuevo y recupera la edición de B": { prepara: ({ n, a, b }) => { apartada({ n, a, b }, "nuevo de A"); a.recupera(); salir(a, n); b.sincroniza(n); }, lista: "de B", aparte: ["nuevo de A"] },
  "la edición de B queda aparte y A no la toca": { prepara: ({ n, a, b }) => { apartada({ n, a, b }); salir(a, n); b.sincroniza(n); }, lista: "", aparte: ["de B"] },
  "A recupera la edición de B, y B sigue escribiendo antes de sincronizar": { prepara: ({ n, a, b }) => { apartada({ n, a, b }); a.recupera(); salir(a, n); b.escribe("de B, seguida por B"); b.sincroniza(n); }, lista: "de B", aparte: ["de B, seguida por B"] },
};
/** B escribió sin conexión, A vació: la edición de B queda aparte en A. */
function apartada({ n, a, b }, nuevo) {
  b.escribe("de B");
  a.vacia();
  if (nuevo) a.escribe(nuevo);
  b.sincroniza(n);
  a.sincroniza(n);
  assert.deepEqual([a.texto, a.aparte], [nuevo ?? "", ["de B"]]);
}
for (const [caso, { prepara, lista, aparte }] of Object.entries(CON_EL_DE_ANTES)) for (const saleB of [true, false]) for (const orden of ["ab", "ba"])
  test(`con el sitio de antes: ${caso}${saleB ? "; B sale antes de que A vuelva" : ""}; vuelve primero ${orden[0].toUpperCase()}`, () => {
    const n = nube(), a = dispositivo(), b = viejo();
    a.escribe("hola");
    a.sincroniza(n);
    b.sincroniza(n);
    prepara({ n, a, b });
    if (saleB) salir(b, n);
    const ve = (d) => [d.texto, d.aparte];
    for (const x of orden) (x === "a" ? a : b).sincroniza(n);
    assert.deepEqual(ve(a), [lista, aparte], "al volver");
    for (let i = 0; i < 2; i++) {
      for (const x of orden) (x === "a" ? a : b).sincroniza(n);
      assert.deepEqual(ve(a), [lista, aparte], `sincronización de más ${i + 1}`);
    }
    // Uno que entra después, con el sitio de hoy, ve lo mismo; y B también cuando se actualiza. Lo vaciado no vuelve en ninguno.
    const c = dispositivo();
    c.sincroniza(n);
    const alDia = dispositivo(K, Object.fromEntries(b.m));
    alDia.sincroniza(n);
    for (const d of [c, alDia, a]) {
      const hay = [d.texto, ...d.aparte].filter(Boolean);
      assert.deepEqual(hay.toSorted(), [lista, ...aparte].filter(Boolean).toSorted(), "todos ven lo mismo, sin repetir");
      assert.ok(!hay.includes("hola"));
    }
  });

test("al azar, con un dispositivo con el sitio de antes y otros que salen y vuelven: nada que no se haya visto se pierde ni lo vaciado vuelve", () => {
  let semilla = 11, salidas = 0, encima = 0;
  const azar = (k) => { semilla = (semilla + 0x6d2b79f5) | 0; let x = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) % k; };
  for (let vuelta = 0; vuelta < 1500; vuelta++) {
    const n = nube(), a = dispositivo(), c = dispositivo(), b = viejo(), hoy = [a, c], anterior = new Map(), fuera = new Set(), salvados = new Set(), vaciados = new Set(), sinId = new Set(), vistos = new Set();
    const alcanza = (x, donde) => { for (let y = x; y; y = anterior.get(y)) donde.add(y); };
    // Lo que se ve en cada uno, y lo que vería uno que entra ahora con la llave.
    const todo = () => { const x = dispositivo(); x.sincroniza({ ...n }); return [...hoy, x].flatMap((d) => [d.texto, ...d.aparte]).concat(b.texto).filter(Boolean); };
    let t = 0;
    for (let paso = 0; paso < 20; paso++) {
      const antes = todo(), que = azar(12), d = hoy[azar(2)];
      for (const x of hoy) for (const y of [x.texto, ...x.aparte]) vistos.add(y);
      if (que < 2) { anterior.set(`t${++t}`, d.texto); alcanza(d.texto, fuera); d.escribe(`t${t}`); }
      else if (que === 2) { alcanza(d.texto, fuera); alcanza(d.texto, vaciados); d.vacia(); }
      else if (que === 3 && d.apartes.length) { const i = azar(d.apartes.length); salvados.add(d.apartes[i].borrador.frases[1]).add(d.texto); d.recupera(i); }
      else if (que === 4 && d.apartes.length) { const i = azar(d.apartes.length); alcanza(d.apartes[i].borrador.frases[1], fuera); d.descarta(i); }
      else if (que === 5) { salir(d, n); salidas++; }
      else if (que === 6) { anterior.set(`t${++t}`, b.texto); alcanza(b.texto, fuera); b.escribe(`t${t}`); sinId.add(`t${t}`); }
      else if (que === 7) { if (n.avance?.[K] && b.m.has(K) && n.avance[K] !== b.m.get(K)) encima++; b.sincroniza(n); }
      else if (que === 8 && !azar(3)) salir(b, n);
      else d.sincroniza(n);
      const despues = new Set(todo());
      for (const y of antes)
        // Lo que solo pasó por el sitio de antes lo pisa el sitio de antes, como siempre.
        assert.ok(despues.has(y) || fuera.has(y) || (sinId.has(y) && !vistos.has(y)), `vuelta ${vuelta}, paso ${paso}: se perdió ${y}`);
    }
    // El de antes se actualiza, y todos quedan iguales.
    const alDia = dispositivo(K, Object.fromEntries(b.m)), suyo = b.texto;
    calma(n, a, c, alDia);
    // En la lista no vuelve nada vaciado. Aparte, solo lo que escribió el de antes: sin id no se sabe si es anterior a lo que se vació.
    for (const d of [a, c, alDia]) {
      assert.ok(!vaciados.has(d.texto) || salvados.has(d.texto) || d.texto === suyo, `vuelta ${vuelta}: volvió a la lista ${d.texto}`);
      for (const y of d.aparte) assert.ok(!vaciados.has(y) || salvados.has(y) || sinId.has(y), `vuelta ${vuelta}: volvió aparte ${y}`);
    }
  }
  assert.ok(salidas > 1000 && encima > 500, `${salidas} y ${encima}`);
});

test("si lo recuperado no entra en la lista, sigue aparte y no queda como resuelto", () => {
  const { n, a, b } = dos();
  b.escribe("de B");
  a.vacia();
  b.sincroniza(n);
  a.sincroniza(n);
  const m = a.m, lleno = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (k === K) throw new Error("lleno"); m.set(k, v); }, removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  const p = borradorLocal(K, { guardado: lleno });
  assert.throws(() => p.recuperar(p.apartes()[0], VACIO));
  assert.deepEqual([...m.keys()].filter((k) => k.includes(":resuelto:")), []);
  assert.deepEqual([a.texto, a.aparte], ["", ["de B"]]);
  calma(n, a, b);
  assert.deepEqual([a.aparte, b.aparte], [["de B"], ["de B"]]);
});

test("a salvo: dice si lo que hay en la página ya está guardado tal cual", () => {
  const m = new Map(), guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] }, p = borradorLocal(K, { guardado });
  const b = p.editar(con("hola"));
  assert.equal(p.aSalvo(b), true);
  assert.equal(p.aSalvo({ ...b, frases: { 1: "hola, y más" } }), false);
  assert.equal(borradorLocal(K, { guardado: { ...guardado, getItem: () => { throw new Error("sin localStorage"); }, claves: () => [] } }).aSalvo(b), false);
});

test("lo recuperado no se da por resuelto si el borrador donde sigue no está en ningún lado", () => {
  const { n, a, b } = dos();
  b.escribe("de B");
  a.vacia();
  b.sincroniza(n);
  a.sincroniza(n);
  const antes = { ...n.avance };
  a.recupera();
  a.sincroniza(n);
  const resuelto = Object.entries(n.avance).filter(([k]) => k.includes(":resuelto:"));
  assert.equal(resuelto.length, 1);
  // Llegó la marca y no el borrador recuperado ni su copia.
  const c = dispositivo(K, { ...antes, ...Object.fromEntries(resuelto) });
  assert.deepEqual([c.texto, c.aparte], ["", ["de B"]]);
  c.sincroniza(n);
  assert.deepEqual([c.texto, c.aparte], ["de B", []], "cuando llega, ya no está aparte");
});

test("lo que se siguió escribiendo después de un vaciado tampoco se da por resuelto sin su borrador", () => {
  const { n, a, b } = dos();
  b.escribe("de B");
  const sobre = b.lista;
  a.vacia();
  a.sincroniza(n);
  b.sincroniza(n);
  const antes = { ...n.avance };
  b.escribe("de B", sobre);
  b.sincroniza(n);
  const resuelto = Object.entries(n.avance).filter(([k]) => k.includes(":resuelto:"));
  assert.equal(resuelto.length, 1);
  const c = dispositivo(K, { ...antes, ...Object.fromEntries(resuelto) });
  assert.deepEqual([c.texto, c.aparte], ["", ["de B"]]);
});

test("lo que va escribiendo el sitio de antes, letra por letra, queda aparte una sola vez", () => {
  const n = nube(), a = dispositivo(), b = viejo();
  a.escribe("de A");
  a.sincroniza(n);
  for (const x of ["d", "de", "de B"]) {
    b.escribe(x);
    b.sincroniza(n);
    a.sincroniza(n);
  }
  assert.deepEqual([a.texto, a.aparte], ["de A", ["de B"]]);
  assert.equal(Object.keys(n.avance).filter(esAparte).length, 1);
});

test("de la copia y la lista del servidor, si una es la edición siguiente de la otra, queda aparte solo esa", () => {
  const n = nube(), a = dispositivo(), b = dispositivo(), c = dispositivo();
  b.escribe("de B");
  b.sincroniza(n);
  const primera = Object.fromEntries(Object.entries(n.avance).filter(([k]) => esCopia(k)));
  b.escribe("de B, seguida");
  a.escribe("de A");
  const junto = juntar(a.avance, { ...primera, [K]: b.avance[K] }).avance;
  assert.deepEqual(Object.entries(junto).filter(([k]) => esAparte(k)).map(([, x]) => JSON.parse(x).borrador.frases[1]), ["de B, seguida"]);
  c.sincroniza({ avance: junto });
  assert.deepEqual([c.texto, c.aparte], ["de A", ["de B, seguida"]]);
});

test("descartar algo en una versión de la lista no esconde lo mismo en otra", () => {
  const otra = `${K}:2`, igual = JSON.stringify({ de: "otro", borrador: con("igual") });
  const d = dispositivo(K, { [`${BASE}:aparte::x`]: igual, [`${BASE}:aparte:2:x`]: igual });
  d.descarta();
  assert.deepEqual(d.aparte, []);
  assert.deepEqual(dispositivo(otra, Object.fromEntries(d.m)).aparte, ["igual"]);
});

test("un archivo no trae la copia de su lista: con algo escrito, no toca nada", () => {
  const n = nube(), a = dispositivo(), b = dispositivo();
  a.escribe("del archivo");
  a.sincroniza(n);
  assert.ok(Object.keys(a.avance).some(esCopia));
  b.escribe("de B");
  const { avance } = juntarArchivo(b.avance, a.avance), c = dispositivo(K, avance);
  assert.deepEqual([c.texto, c.aparte], ["de B", []]);
});

test("lo escrito antes de que hubiera ids también tiene copia: el sitio de antes no lo pisa", () => {
  const n = nube(), a = dispositivo(K, { [K]: JSON.stringify(con("de A, sin id")) }), b = viejo();
  b.escribe("de B");
  salir(a, n);
  b.m.set(K, JSON.stringify(con("de B")));
  n.avance = { ...n.avance, [K]: b.m.get(K) };
  a.sincroniza(n);
  assert.deepEqual([a.texto, a.aparte], ["de B", ["de A, sin id"]]);
});

test("seguir escribiendo no junta copias ni deja nada aparte, y el otro dispositivo ve la última edición", () => {
  const { n, a, b } = dos();
  for (const x of ["hola, uno", "hola, dos", "tres"]) {
    a.escribe(x);
    a.sincroniza(n);
    b.sincroniza(n);
    assert.deepEqual([b.texto, b.aparte], [x, []]);
    assert.equal(Object.keys(n.avance).filter(esCopia).length, 1);
  }
});

test("dos borradores distintos que nadie vació: al recuperar en uno el del otro, el otro sigue en ese", () => {
  const n = nube(), a = dispositivo(), b = dispositivo();
  a.escribe("de A");
  b.escribe("de B");
  a.sincroniza(n);
  b.sincroniza(n);
  a.sincroniza(n);
  assert.deepEqual([a.texto, a.aparte, b.texto, b.aparte], ["de A", ["de B"], "de B", ["de A"]]);
  a.recupera();
  calma(n, a, b);
  for (const d of [a, b]) assert.deepEqual([d.texto, d.aparte], ["de B", ["de A"]]);
  assert.equal(a.lista.id, b.lista.id, "es el mismo borrador");
});

test("lo descartado no vuelve aunque el sitio de antes lo suba otra vez, ni desde una copia", () => {
  const n = nube(), a = dispositivo(), b = viejo();
  a.escribe("hola");
  a.sincroniza(n);
  b.sincroniza(n);
  apartada({ n, a, b });
  a.descarta();
  for (let i = 0; i < 3; i++) {
    b.sincroniza(n);
    a.sincroniza(n);
    assert.deepEqual([a.texto, a.aparte], ["", []]);
  }
  // Descartado después de que quedara su copia.
  const c = dispositivo(), m = nube();
  c.escribe("de C");
  c.sincroniza(m);
  const [clave, texto] = Object.entries(m.avance).find(([k]) => esCopia(k)), { borrador } = JSON.parse(texto), d = dispositivo(K, { [`${BASE}:aparte::x`]: JSON.stringify({ de: "otro", borrador }) });
  d.descarta();
  d.sincroniza({ avance: { [clave]: texto } });
  assert.deepEqual([d.texto, d.aparte], ["", []]);
});

test("algo que se recuperó y después se descartó sigue resuelto, aunque ya no esté en ningún lado", () => {
  const de = (id, texto) => con(texto, { id, ediciones: { p: 1 }, vio: [] }), marca = (id, en) => JSON.stringify({ id, ediciones: { p: 1 }, huella: "x", ...(en ? { en } : {}) });
  const datos = { [`${BASE}:aparte::a`]: JSON.stringify({ de: "otro", borrador: de("a", "de A") }), [`${BASE}:resuelto::a`]: marca("a", "b"), [`${BASE}:resuelto::b`]: marca("b", "c") };
  assert.deepEqual(dispositivo(K, datos).aparte, ["de A"], "nadie descartó el último");
  assert.deepEqual(dispositivo(K, { ...datos, [`${BASE}:resuelto::c`]: marca("c") }).aparte, []);
});

test("sin ningún vaciado: lo que se recuperó en otro dispositivo sigue en ese borrador, y lo que se descartó no entra en una lista borrada a mano", () => {
  for (const que of ["recupera", "descarta"]) {
    const n = nube(), a = dispositivo(), c = dispositivo();
    a.escribe("de A");
    c.escribe("de C");
    a.sincroniza(n);
    c.sincroniza(n);
    a.sincroniza(n);
    // La borra letra por letra: no es vaciarla.
    a.pestana().editar({ ...a.lista, marcadas: [], frases: {} });
    assert.deepEqual([a.texto, a.aparte], ["", ["de C"]]);
    a[que]();
    assert.ok(![...a.m.keys()].some((k) => k.includes(":vaciado:")));
    if (que === "recupera") {
      const id = a.lista.id;
      c.sincroniza({ avance: a.avance });
      assert.deepEqual([c.texto, c.lista.id], ["de C", id]);
      c.escribe("de C, seguida");
      n.avance = c.avance;
      a.sincroniza(n);
      assert.deepEqual([a.texto, a.aparte], ["de C, seguida", []]);
    } else {
      a.sincroniza({ avance: { [K]: c.m.get(K) } });
      assert.deepEqual([a.texto, a.aparte], ["", []]);
    }
  }
});

test("lo escrito para otro texto del caso no es lo mismo, aunque diga igual", () => {
  const de = (consignas) => con("igual", { caso: "A", consignas }), H = ["0a1b2c3d", "4e5f6071"];
  for (const [suyo, otro] of [[{ A: H[0] }, { A: H[1] }], [{ A: H[0] }, undefined], [undefined, { A: H[0] }]]) {
    const n = nube(), a = dispositivo(K, { [K]: JSON.stringify(de(suyo)) }), b = dispositivo(K, { [K]: JSON.stringify(de(otro)) });
    a.sincroniza(n);
    b.sincroniza(n);
    assert.deepEqual([b.lista.consignas, b.apartes.map((x) => x.borrador.consignas)], [otro, [suyo]]);
    b.recupera();
    assert.deepEqual(b.lista.consignas, suyo, "recuperar trae de qué texto era");
    b.vacia();
    assert.deepEqual(leerBorrador(JSON.parse(b.m.get(K) ?? "null")).consignas, {}, "vaciada, lo que se escriba responde al texto de hoy");
  }
  // El sitio anterior a estos cambios también guarda de qué texto era: lo que va escribiendo queda aparte una sola vez.
  const n = nube(), a = dispositivo();
  a.escribe("de A");
  for (const x of ["d", "de", "de B"]) a.sincroniza({ avance: { ...n.avance, [K]: JSON.stringify(con(x, { caso: "A", consignas: { A: H[0] } })) } });
  assert.deepEqual([a.texto, a.aparte], ["de A", ["de B"]]);
});

test("un borrador del sitio de antes, con un solo dispositivo: corregirlo, vaciarlo o guardar el intento no deja aparte lo anterior", () => {
  for (const mas of [{}, { consignas: undefined }, { caso: "A", consignas: { A: "0a1b2c3d" } }]) for (const sincroniza of [true, false]) {
    const texto = JSON.stringify(con("la muestra es chica", mas)), n = nube(), a = dispositivo(K, { [K]: texto });
    n.avance = { [K]: texto };
    a.sincroniza(n);
    a.escribe("la muestra es chica"); // Tocar sin cambiar nada también le da un id.
    a.escribe("la muestra es muy chica");
    if (sincroniza) a.sincroniza(n);
    assert.deepEqual([a.texto, a.aparte], ["la muestra es muy chica", []]);
    a.vacia();
    calma(n, a);
    assert.deepEqual([a.texto, a.aparte], ["", []]);
    const c = dispositivo();
    c.sincroniza(n);
    assert.deepEqual([c.texto, c.aparte], ["", []]);
  }
});

test("un borrador sin id de un caso que ya no está: vaciarlo, seguirlo o cambiarlo alcanza a lo guardado, aunque la página muestre otra cosa", () => {
  const texto = JSON.stringify(con("mi frase", { caso: "A2" })), seVe = { ...VACIO, sueltas: ["mi frase"] };
  for (const que of ["vacia", "sigue", "recupera"]) {
    const n = nube(), a = dispositivo(K, { [K]: texto, ...(que === "recupera" ? { [`${BASE}:aparte::x`]: JSON.stringify({ de: "otro", borrador: con("otra", { id: "o", ediciones: { p: 1 }, vio: [] }) }) } : {}) });
    n.avance = { [K]: texto };
    if (que === "vacia") a.vacia(undefined, seVe);
    else if (que === "sigue") a.escribe("nueva", seVe);
    else a.recupera(0, seVe);
    calma(n, a);
    assert.deepEqual(a.apartes.map((x) => [x.borrador.caso, x.borrador.sueltas]), que === "recupera" ? [["", ["mi frase"]]] : [], que);
    assert.deepEqual([a.texto, a.lista.sueltas], { vacia: ["", undefined], sigue: ["nueva", ["mi frase"]], recupera: ["otra", undefined] }[que]);
  }
});

test("borrar todo a mano olvida de qué texto era el caso", () => {
  const a = dispositivo(`${K}:2`);
  a.pestana().editar(con("x", { caso: "A", consignas: { A: "0a1b2c3d" } }));
  a.pestana().editar({ ...a.lista, caso: "", marcadas: [], frases: {} });
  assert.deepEqual(a.lista.consignas, {});
});

test("si la marca entra y lo que queda en la lista no, vaciar deja todo como estaba", () => {
  const a = dispositivo(`${K}:2`), m = a.m;
  a.escribe("hola");
  const antes = [...m].sort();
  const lleno = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (k === `${K}:2` && !v.includes("hola")) throw new Error("lleno"); m.set(k, v); }, removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  assert.throws(() => borradorLocal(`${K}:2`, { guardado: lleno }).vaciar(a.lista));
  assert.deepEqual([...m].sort(), antes);
});

test("lo que otra pestaña dejó sin id y esta no había visto queda aparte: escribir o vaciar no lo da por resuelto", () => {
  for (const que of ["editar", "vaciar"]) {
    const a = dispositivo(), p = a.pestana();
    a.m.set(K, JSON.stringify(con("de la otra")));
    p[que](con("de esta"));
    assert.deepEqual([a.texto, a.aparte], [que === "editar" ? "de esta" : "", ["de la otra"]]);
  }
});

test("con el navegador lleno, vaciar hace lugar para la marca con la lista y su copia", () => {
  const n = nube(), a = dispositivo();
  a.escribe("x".repeat(300));
  a.sincroniza(n);
  const m = a.m, pesa = () => [...m].reduce((t, [k, v]) => t + k.length + v.length, 0), copia = [...m].find(([k]) => esCopia(k)), tope = pesa();
  // Entra una marca más otra cosa, pero no si queda la copia.
  m.set("otra", "y".repeat(a.m.get(K).length - 60));
  const guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (pesa() - (m.has(k) ? k.length + m.get(k).length : 0) + k.length + v.length > tope) throw new Error("lleno"); m.set(k, v); }, removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  borradorLocal(K, { guardado }).vaciar(a.lista);
  assert.deepEqual([a.texto, m.has(copia[0]), [...m.keys()].filter((k) => k.includes(":vaciado:")).length], ["", false, 1]);
});

test("lo de una versión anterior que se recuperó en la de hoy sigue resuelto", () => {
  const v2 = `${K}:2`, datos = { [`${BASE}:aparte::x`]: JSON.stringify({ de: "otro", borrador: con("de antes", { id: "o", ediciones: { p: 1 }, vio: [] }) }) };
  const n = nube(), a = dispositivo(v2, datos, { anteriores: [{ version: "", pasar: (b) => b }] });
  a.recupera();
  assert.deepEqual([a.texto, a.aparte], ["de antes", []]);
  calma(n, a);
  // Desde otro dispositivo llega otra vez lo que estaba aparte.
  n.avance = { ...n.avance, ...datos };
  a.sincroniza(n);
  assert.deepEqual([a.texto, a.aparte], ["de antes", []]);
  // Y si después se vació, también.
  a.vacia();
  calma(n, a);
  n.avance = { ...n.avance, ...datos };
  a.sincroniza(n);
  assert.deepEqual([a.texto, a.aparte], ["", []]);
});

test("al seguir un borrador sin id, lo de antes queda resuelto en el nuevo, y si esa marca no entra lo escrito se guarda igual", () => {
  for (const entra of [true, false]) {
    const m = new Map([[K, JSON.stringify(con("de antes"))]]);
    const guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (!entra && k.includes(":resuelto:")) throw new Error("lleno"); m.set(k, v); }, removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
    const p = borradorLocal(K, { guardado }), nuevo = p.editar({ ...p.leido(), ...con("de antes, y sigue") });
    assert.deepEqual([JSON.parse(m.get(K)).frases[1], JSON.parse(m.get(K)).id], ["de antes, y sigue", nuevo.id]);
    assert.deepEqual([...m].filter(([k]) => k.includes(":resuelto:")).map(([, v]) => JSON.parse(v).en), entra ? [nuevo.id] : []);
  }
});

const HOY = "s1-3r1.1", OTRA = "n1-5r1.2";
const midio = (d) => midioDe(d.lista);

test("qué medía la evaluación: solo si todo se escribió con la misma", () => {
  const d = dispositivo(K, {}, { midio: HOY });
  assert.equal(midio(d), undefined, "sin nada escrito");
  d.escribe("uno");
  d.escribe("dos");
  assert.equal(midio(d), HOY);
  // Otra pestaña con la misma evaluación, y otra con una distinta.
  const m = d.m, guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  const igual = borradorLocal(K, { guardado, midio: HOY }), distinta = borradorLocal(K, { guardado, midio: OTRA }), vieja = borradorLocal(K, { guardado });
  const seguir = (p, texto) => { p.leido(); p.editar({ ...d.lista, frases: { 1: texto } }); };
  seguir(igual, "tres");
  assert.equal(midio(d), HOY);
  const antes = m.get(K);
  seguir(vieja, "cuatro");
  assert.equal(midio(d), undefined, "una página que no lo dice");
  m.set(K, antes);
  seguir(distinta, "cuatro");
  assert.equal(midio(d), undefined, "mezclado");
  seguir(igual, "cinco");
  assert.equal(midio(d), undefined, "y no vuelve a saberse por seguir");
});

test("lo escrito sin decir qué medía queda sin dato, y lo que se empieza de cero lo dice", () => {
  // De una versión de antes, con id y sin él.
  const viejoConId = dispositivo();
  viejoConId.escribe("antes");
  for (const guardado of [viejoConId.m.get(K), JSON.stringify(con("antes"))]) {
    const d = dispositivo(K, { [K]: guardado }, { midio: HOY });
    assert.equal(midio(d), undefined);
    d.escribe("sigue");
    assert.equal(midio(d), undefined, "seguirlo no alcanza");
    d.vacia();
    d.escribe("de cero");
    assert.equal(midio(d), HOY);
  }
  // Un sitio de antes que lo reescribe sin los campos que no conoce.
  const d = dispositivo(K, {}, { midio: HOY });
  d.escribe("uno");
  d.m.set(K, JSON.stringify(con("reescrito")));
  d.escribe("sigue");
  assert.equal(midio(d), undefined);
});

test("borrar todo a mano y escribir otra vez es empezar con la evaluación de hoy", () => {
  const d = dispositivo(K, { [K]: JSON.stringify(con("antes")) }, { midio: HOY });
  d.escribe("sigue");
  const p = borradorLocal(K, { guardado: { getItem: (k) => d.m.get(k) ?? null, setItem: (k, v) => void d.m.set(k, v), removeItem: (k) => void d.m.delete(k), claves: () => [...d.m.keys()] }, midio: HOY });
  p.leido();
  p.editar({ ...d.lista, marcadas: [], frases: {} });
  p.leido();
  p.editar({ ...d.lista, marcadas: [1], frases: { 1: "nuevo" } });
  assert.equal(midio(d), HOY);
});

test("qué medía viaja con el borrador, y lo de otra versión de la lista queda sin dato", () => {
  const n = nube(), a = dispositivo(K, {}, { midio: HOY }), b = dispositivo(K, {}, { midio: HOY }), c = dispositivo(K, {}, { midio: OTRA });
  a.escribe("uno");
  a.sincroniza(n);
  for (const [d, queda] of [[b, HOY], [c, undefined]]) {
    d.sincroniza(n);
    d.escribe("sigue");
    assert.equal(midio(d), queda);
  }
  // Restaurado de un archivo, con otro id.
  const r = dispositivo(K, {}, { midio: HOY }), junto = {};
  restaurarBorradores(junto, { [K]: a.m.get(K) });
  r.m.set(K, junto[K]);
  assert.equal(midio(r), HOY);
  r.escribe("sigue");
  assert.equal(midio(r), HOY);
});

test("restaurar o recuperar lo que no decía qué medía, y seguirlo, queda sin dato; si lo decía, se conserva", () => {
  const APARTE = "gufa:c:t/evaluacion:aparte::zz", conId = (texto, mas) => con(texto, { id: `q-${texto}`, ediciones: { p: 3 }, vio: [], ...mas });
  const sinDato = { "sin id": con("antes"), "con id": conId("antes") }, conDato = { "con id": conId("antes", { midio: { p: HOY } }) };
  for (const [casos, queda] of [[sinDato, undefined], [conDato, HOY]]) for (const [dice, viejo] of Object.entries(casos)) {
    const sigue = (d, que) => { d.escribe("sigue"); assert.equal(midio(d), queda, `${dice}: ${que}`); };
    // De un respaldo.
    const junto = {};
    restaurarBorradores(junto, { [K]: JSON.stringify(viejo) });
    sigue(dispositivo(K, junto, { midio: HOY }), "restaurado");
    // De lo que quedó aparte.
    const d = dispositivo(K, { [APARTE]: JSON.stringify({ de: "otro", borrador: viejo }) }, { midio: HOY });
    d.recupera();
    sigue(d, "recuperado");
    // Lo que estaba en la lista queda aparte al recuperar otra cosa, y después se vuelve.
    const v = dispositivo(K, { [K]: JSON.stringify(viejo), [APARTE]: JSON.stringify({ de: "otro", borrador: conId("otra", { midio: { p: OTRA } }) }) }, { midio: HOY });
    v.recupera();
    assert.equal(v.texto, "otra");
    v.recupera();
    assert.equal(v.texto, "antes");
    sigue(v, "ida y vuelta");
  }
  // Si lo restauró un sitio de antes, tiene id y ninguna edición, y no dice nada.
  const d = dispositivo(K, { [K]: JSON.stringify(con("antes", { id: "f1", ediciones: {}, vio: [] })) }, { midio: HOY });
  d.escribe("sigue");
  assert.equal(midio(d), undefined);
});

test("un sitio de antes que restaura o recupera un borrador mezclado no lo deja como si se hubiera medido todo hoy", () => {
  // Le pone otro id, le vacía las ediciones y conserva midio tal cual. p: la página nueva; vieja: la que no lo anotó.
  const mezclado = con("mezclado", { id: "q", ediciones: { p: 1, vieja: 2 }, vio: [], midio: { p: HOY } }), entero = con("entero", { id: "q", ediciones: { p: 1 }, vio: [], midio: { p: HOY } });
  assert.deepEqual([mezclado, entero].map((b) => midioDe(leerBorrador(b))), [undefined, HOY]);
  // El mismo, si la nueva ya lo había restaurado: lo de antes va con su id.
  const junto = {};
  restaurarBorradores(junto, { [K]: JSON.stringify(entero) });
  const restaurado = JSON.parse(junto[K]);
  assert.deepEqual([restaurado.midio, midioDe(leerBorrador(restaurado))], [{ [restaurado.id]: HOY }, HOY]);
  for (const b of [mezclado, { ...restaurado, ediciones: { vieja: 2 } }]) {
    const d = dispositivo(K, { [K]: JSON.stringify({ ...b, id: "de-la-vieja", ediciones: {} }) }, { midio: HOY });
    assert.equal(midio(d), undefined);
    d.escribe("sigue");
    assert.equal(midio(d), undefined, "seguirlo no alcanza");
    d.vacia();
    d.escribe("de cero");
    assert.equal(midio(d), HOY);
  }
});

test("seguir lo de una versión anterior de la lista queda sin dato, aunque midiera lo mismo", () => {
  const d = dispositivo(K, {}, { midio: HOY });
  d.escribe("en la 1");
  assert.equal(midio(d), HOY);
  const { m } = d, guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  const nueva = borradorLocal(K2, { guardado, midio: HOY, anteriores: [{ version: "", pasar: sinQuien }] });
  nueva.editar({ ...sinQuien(d.lista), frases: { 1: "en la 2" } });
  assert.equal(midioDe(leerBorrador(JSON.parse(m.get(K2)))), undefined);
});

test("qué medía no es parte del contenido: dos copias iguales son la misma", () => {
  const n = nube(), a = dispositivo(K, { [K]: JSON.stringify(con("x", { midio: { p: HOY } })) }), b = dispositivo(K, { [K]: JSON.stringify(con("x")) });
  a.vacia();
  calma(n, a, b);
  assert.deepEqual([b.texto, b.aparte], ["", []]);
});
