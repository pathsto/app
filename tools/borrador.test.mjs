// Vaciar la lista de Evaluarte con más de un dispositivo (site/src/lib/borrador.ts, docs/llevar-avance.md, «Vaciar la lista»).
// Cada dispositivo es un localStorage ficticio; el servidor, el último avance que se subió. Sin API ni datos de nadie.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { borradorLocal, contenidoDe, leerBorrador, sinNada, VACIO } from "../site/src/lib/borrador.ts";
import { avanceDe, firma, juntar, juntarArchivo } from "../site/src/lib/llevar.ts";

const BASE = "gufa:c:t/evaluacion", K = `${BASE}:borrador`;
const con = (texto, mas = {}) => ({ ...VACIO, marcadas: [1], frases: { 1: texto }, ...mas });

/** El servidor: lo último que subió alguien. */
const nube = () => ({ avance: null });
/** Un dispositivo con el sitio de hoy. clave: la del borrador de su versión. */
function dispositivo(clave = K, datos = {}) {
  const m = new Map(Object.entries(datos));
  const guardado = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), claves: () => [...m.keys()] };
  let pagina = borradorLocal(clave, undefined, guardado);
  const d = {
    m,
    get avance() { return avanceDe(m); },
    get lista() { return leerBorrador(JSON.parse(m.get(clave) ?? "null")); },
    get texto() { return d.lista.frases[1] ?? ""; },
    get apartes() { return pagina.apartes(); },
    get aparte() { return pagina.apartes().map((a) => a.borrador.frases[1]).sort(); },
    /** Escribe en la lista, como la página: sobre lo que tiene. */
    escribe(texto, sobre = d.lista) { return pagina.editar({ ...sobre, marcadas: [1], frases: { ...sobre.frases, 1: texto } }); },
    vacia(queda) { pagina.vaciar(d.lista, queda); },
    recupera(i = 0) { pagina.recuperar(pagina.apartes()[i], d.lista); },
    descarta(i = 0) { pagina.descartar(pagina.apartes()[i]); },
    otraPagina() { pagina = borradorLocal(clave, undefined, guardado); },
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

test("al azar, con tres dispositivos: se estabiliza, nada vaciado vuelve y ninguna edición sin ver se pierde", () => {
  let semilla = 7;
  const azar = (k) => { semilla = (Math.imul(semilla, 1103515245) + 12345) >>> 0; return Math.floor((semilla / 2 ** 32) * k); };
  let concurrentes = 0;
  for (let vuelta = 0; vuelta < 400; vuelta++) {
    const n = nube(), ds = [dispositivo(), dispositivo(), dispositivo()], muertos = new Set(), recuperados = new Set();
    // Vaciar o descartar un texto alcanza también a los anteriores del mismo borrador.
    const anterior = new Map(), muere = (x) => { for (let y = x; y; y = anterior.get(y)) muertos.add(y); };
    let t = 0;
    for (let paso = 0; paso < 25; paso++) {
      const d = ds[azar(3)], que = azar(10);
      if (que < 3) { anterior.set(`t${++t}`, d.texto); d.escribe(`t${t}`); }
      else if (que < 5) { muere(d.texto); d.vacia(); }
      else if (que === 5 && d.apartes.length) { const i = azar(d.apartes.length); recuperados.add(d.apartes[i].borrador.frases[1]); d.recupera(i); }
      else if (que === 6 && d.apartes.length) { const i = azar(d.apartes.length); muere(d.apartes[i].borrador.frases[1]); d.descarta(i); }
      else {
        const antes = ds.flatMap((x) => [x.texto, ...x.aparte]).filter(Boolean);
        d.sincroniza(n);
        // Sincronizar no hace desaparecer nada que nadie haya vaciado o descartado: queda en algún dispositivo.
        const despues = new Set(ds.flatMap((x) => [x.texto, ...x.aparte]));
        for (const x of antes) assert.ok(despues.has(x) || muertos.has(x), `vuelta ${vuelta}: se perdió ${x}`);
      }
      concurrentes += d.apartes.length ? 1 : 0;
    }
    calma(n, ...ds);
    const aparte = ds.map((d) => d.aparte.join());
    assert.deepEqual(new Set(aparte).size, 1, `vuelta ${vuelta}: lo aparte es lo mismo en todos: ${aparte}`);
    // Nadie se queda con algo vaciado que después no se haya recuperado.
    for (const d of ds) assert.ok(!d.texto || !muertos.has(d.texto) || recuperados.has(d.texto), `vuelta ${vuelta}: volvió ${d.texto}`);
  }
  assert.ok(concurrentes > 200, "hubo de los dos tipos");
});
