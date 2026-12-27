// Vaciar la lista de Evaluarte con más de un dispositivo (site/src/lib/borrador.ts, docs/llevar-avance.md, «Vaciar la lista»).
// Cada dispositivo es un localStorage ficticio; el servidor, el último avance que se subió. Sin API ni datos de nadie.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { borradorLocal, esAparte, leerBorrador, sinNada, VACIO } from "../site/src/lib/borrador.ts";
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
  const n = nube(), V = `${BASE}:lista`, a = dispositivo(K, { [K]: JSON.stringify({ ...VACIO, marcadas: [0, 2] }) });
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
  assert.deepEqual(restaura(a), [K]);
  assert.notEqual(a.lista.id, antes);
  assert.deepEqual(restaura(a), [], "repetir no cambia nada");
  calma(n, b, a);
  assert.deepEqual([a.texto, b.texto, a.aparte], ["hola", "hola", []]);
  b.escribe("otra cosa");
  assert.deepEqual(restaura(b), []);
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

test("una página no repite el número de una edición, aunque tome un borrador donde contó menos", () => {
  const a = dispositivo(), uno = a.pestana(), primero = uno.editar(con("1")), tercero = uno.editar(uno.editar(primero)), otra = uno.editar(primero);
  assert.ok(Object.values(otra.ediciones)[0] > Object.values(tercero.ediciones)[0]);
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

test("lo que queda aparte se escribe antes que nada", () => {
  assert.deepEqual(["", ":vaciado::x", ":aparte::x", ":resuelto::x"].map((x) => esAparte(`${BASE}${x || ":borrador"}`)), [false, false, true, false]);
});

test("algo aparte que no se puede leer no se muestra", () => {
  assert.deepEqual(dispositivo(K, { [`${BASE}:aparte::x`]: "{", [`${BASE}:aparte::y`]: "{}" }).apartes, []);
});

test("al azar, con tres dispositivos y páginas que no vieron lo último: se estabiliza, nada vaciado vuelve y ninguna edición sin ver se pierde", () => {
  let semilla = 7;
  const azar = (k) => { semilla = (Math.imul(semilla, 1103515245) + 12345) >>> 0; return Math.floor((semilla / 2 ** 32) * k); };
  let concurrentes = 0, atrasadas = 0;
  for (let vuelta = 0; vuelta < 1500; vuelta++) {
    const n = nube(), ds = [dispositivo(), dispositivo(), dispositivo()], muertos = new Set(), seguidos = new Set(), salvados = new Set();
    // Vaciar o descartar un texto alcanza también a los anteriores del mismo borrador.
    const anterior = new Map(), muere = (x) => { for (let y = x; y; y = anterior.get(y)) muertos.add(y); }, enPagina = new Map();
    const todo = () => ds.flatMap((x) => [x.texto, ...x.aparte]).filter(Boolean);
    let t = 0;
    for (let paso = 0; paso < 25; paso++) {
      const d = ds[azar(3)], que = azar(10), tarde = vuelta % 2 && enPagina.has(d) && azar(3) === 0 && enPagina.get(d).frases[1] !== d.texto ? enPagina.get(d) : undefined;
      const antes = todo(), enLista = tarde ?? d.lista, texto = enLista.frases[1] ?? "";
      if (tarde) atrasadas++;
      if (que < 3) { anterior.set(`t${++t}`, texto); d.escribe(`t${t}`, tarde); for (let y = texto; y; y = anterior.get(y)) seguidos.add(y); }
      else if (que < 5) { muere(texto); d.vacia(undefined, tarde); }
      else if (que === 5 && d.apartes.length) { const i = azar(d.apartes.length); salvados.add(d.apartes[i].borrador.frases[1]); salvados.add(texto); d.recupera(i, tarde); }
      else if (que === 6 && d.apartes.length) { const i = azar(d.apartes.length); muere(d.apartes[i].borrador.frases[1]); d.descarta(i); }
      else d.sincroniza(n);
      if (que < 7) enPagina.set(d, d.lista);
      // Nada desaparece sin que nadie lo haya vaciado, descartado o seguido: queda en algún dispositivo.
      const despues = new Set(todo());
      for (const x of antes) assert.ok(despues.has(x) || muertos.has(x) || seguidos.has(x), `vuelta ${vuelta}: se perdió ${x}`);
      concurrentes += d.apartes.length ? 1 : 0;
    }
    calma(n, ...ds);
    // Lo vaciado o descartado no queda en ninguna lista ni aparte, si nadie lo recuperó ni lo dejó aparte a propósito.
    for (const x of todo()) assert.ok(!muertos.has(x) || salvados.has(x), `vuelta ${vuelta}: volvió ${x}`);
  }
  assert.ok(concurrentes > 200 && atrasadas > 500, `${concurrentes} y ${atrasadas}`);
});
