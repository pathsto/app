// Tests del foro por tramo (api/src/foro.ts) contra una D1 local (api/test/base.ts): leer sin nada, escribir con la llave
// de «Llevar mi avance», el nombre que se muestra, los límites, los reportes que pliegan solos y el borrado.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { crearApp } from "../src/app.ts";
import { dbDeD1 } from "../src/d1.ts";
import { leerConfig } from "../src/tipos.ts";
import type { Db, Limitador } from "../src/tipos.ts";
import { HORAS_PARA_CONTAR, PAGINA } from "../src/foro.ts";
import { autorDe, nombreGenerado } from "../../site/src/lib/foro.ts";
import { baseDePrueba } from "./base.ts";
// @ts-expect-error: deploy/worker.mjs es JavaScript, sin tipos
import worker from "../../deploy/worker.mjs";

const SITIO = "http://pathsto.test";
const IP = "203.0.113.9";
const DUENO = "d".repeat(40);
const ENV = { SITE_URL: SITIO, FORO_ADMIN_TOKEN: DUENO, FORO_POR_DIA: "5" };
const HILO = "es/base/logica";

let d1: D1Database;
let db: Db;
let cerrar: () => Promise<void>;
let app: ReturnType<typeof crearApp>;

before(async () => {
  ({ d1, cerrar } = await baseDePrueba());
  db = dbDeD1(d1);
  app = armar();
});

after(async () => {
  await cerrar?.();
});

function armar(opciones: { env?: Record<string, string>; limite?: Limitador; limiteForo?: Limitador; limiteForoIp?: Limitador; ahora?: () => Date } = {}) {
  return crearApp({ db, ahora: opciones.ahora, config: leerConfig({ ...ENV, ...opciones.env }), limite: opciones.limite, limiteForo: opciones.limiteForo, limiteForoIp: opciones.limiteForoIp, log: () => {} });
}

const b64 = (n: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Una llave con su blob creado, como la de un navegador que guardó su avance. */
async function llave(): Promise<{ id: string; token: string }> {
  const k = { id: b64(16), token: b64(32) };
  const r = await app.request(`/api/avance/${k.id}`, {
    method: "POST",
    headers: { authorization: `Bearer ${k.token}`, "content-type": "application/octet-stream", origin: SITIO },
    body: new Uint8Array([1, 2, 3]),
  });
  assert.equal(r.status, 201);
  return k;
}

type Llave = { id: string; token: string };

/** Una llave creada hace `horas` horas (por defecto, más que HORAS_PARA_CONTAR: sus reportes cuentan). */
async function llaveVieja(horas = HORAS_PARA_CONTAR + 1): Promise<Llave> {
  const k = await llave();
  await db.query("update bultos set creado = ?2 where id = ?1", [k.id, new Date(Date.now() - horas * 3_600_000).toISOString()]);
  return k;
}
type Pedido = { metodo?: string; con?: Llave | null; dueno?: string; cuerpo?: unknown; origen?: string | null; en?: ReturnType<typeof crearApp> };

function pedir(ruta: string, p: Pedido = {}) {
  const headers: Record<string, string> = { "cf-connecting-ip": IP };
  if (p.con) {
    headers.authorization = `Bearer ${p.con.token}`;
    headers["x-avance"] = p.con.id;
  }
  if (p.dueno) headers.authorization = `Bearer ${p.dueno}`;
  if (p.cuerpo !== undefined) headers["content-type"] = "application/json";
  if (p.origen !== null && p.metodo !== undefined && p.metodo !== "GET") headers.origin = p.origen ?? SITIO;
  return (p.en ?? app).request(`/api/foro${ruta}`, { method: p.metodo ?? "GET", headers, body: p.cuerpo === undefined ? undefined : JSON.stringify(p.cuerpo) });
}

const leer = async (r: Response): Promise<any> => r.json();

async function escribir(k: Llave, texto: string, extra: Record<string, unknown> = {}, hilo = HILO) {
  const r = await pedir("", { metodo: "POST", con: k, cuerpo: { hilo, texto, ...extra } });
  assert.equal(r.status, 201, await r.clone().text());
  return (await leer(r)).mensaje as { id: number; nombre: string; texto: string; estado: string; creado: string };
}

test("leer no pide nada; un hilo vacío es una lista vacía; el hilo tiene que tener la forma", async () => {
  const r = await pedir("?hilo=es/base/vacio");
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { hilo: "es/base/vacio", mensajes: [], mas: false });
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(r.headers.get("x-robots-tag"), "noindex");
  for (const h of ["", "fr/base/logica", "es/base", "es/Base/logica", "es/base/logica/1", "es/base/logica/01/x", "es/../logica"]) {
    assert.equal((await pedir(`?hilo=${encodeURIComponent(h)}`)).status, 400, h);
  }
  assert.equal((await pedir("?hilo=en/base/logica/01")).status, 200, "en inglés y por clase");
});

test("escribir pide la llave: sin ella, con un token que no es o con un bulto borrado, no", async () => {
  const k = await llave();
  const cuerpo = { hilo: HILO, texto: "hola" };
  const sin = await pedir("", { metodo: "POST", cuerpo });
  assert.equal(sin.status, 401);
  assert.equal((await leer(sin)).codigo, "sin-llave");
  assert.equal((await pedir("", { metodo: "POST", con: { id: k.id, token: b64(32) }, cuerpo })).status, 403);
  assert.equal((await pedir("", { metodo: "POST", con: { id: b64(16), token: k.token }, cuerpo })).status, 403, "un id sin bulto");
  await app.request(`/api/avance/${k.id}`, { method: "DELETE", headers: { authorization: `Bearer ${k.token}`, origin: SITIO } });
  assert.equal((await pedir("", { metodo: "POST", con: k, cuerpo })).status, 403, "con el bulto borrado, ya no");
  assert.equal((await pedir("", { metodo: "POST", con: await llave(), cuerpo, origen: "https://otro.example" })).status, 403, "desde otro sitio, no");
});

test("escribir y leer: el nombre es el alias o uno generado; no se guarda el id ni el token", async () => {
  const k = await llave();
  const autor = await autorDe(k.id);
  const hilo = "es/base/nombres";
  const a = await escribir(k, "  ¿Alguien entendió\r\n\r\n\r\n\r\nel ejercicio 3?  ", {}, hilo);
  assert.equal(a.nombre, nombreGenerado(autor));
  assert.equal(a.texto, "¿Alguien entendió\n\nel ejercicio 3?", "limpio: saltos de línea normales, una línea en blanco como mucho");
  const b = await escribir(k, "Ya lo entendí, gracias", { alias: "  Ana\u202E 🌱 " }, hilo);
  assert.equal(b.nombre, "Ana 🌱", "el alias, limpio como en Mi avance");
  const c = await escribir(k, "Otro más", { alias: "puma-cobalto-42" }, hilo);
  assert.equal(c.nombre, nombreGenerado(autor), "un alias con forma de nombre generado ajeno no pasa");
  const d = await escribir(k, "Y otro", { alias: nombreGenerado(autor) }, hilo);
  assert.equal(d.nombre, nombreGenerado(autor), "el propio sí");

  const r = await leer(await pedir(`?hilo=${hilo}`));
  assert.deepEqual(r.mensajes.map((m: any) => m.id), [a.id, b.id, c.id, d.id], "en orden");
  assert.deepEqual(Object.keys(r.mensajes[0]).sort(), ["creado", "estado", "id", "nombre", "texto"], "nada del autor");
  const filas = await db.query<Record<string, unknown>>("select * from foro_mensajes where hilo = ?1", [hilo]);
  assert.ok(filas.every((f) => f.autor === autor));
  assert.ok(!JSON.stringify(filas).includes(k.id) && !JSON.stringify(filas).includes(k.token) && !JSON.stringify(filas).includes(IP));
  assert.equal((await leer(await pedir("?hilo=en/base/nombres"))).mensajes.length, 0, "cada idioma tiene su conversación");
});

test("leer con la llave: cada mensaje dice si es de quien pide, desde cualquier navegador; con una llave que no es, se lee igual", async () => {
  const hilo = "es/base/tuyo";
  const ana = await llave();
  const beto = await llave();
  const a = await escribir(ana, "Lo escribió Ana", {}, hilo);
  assert.equal((a as any).tuyo, true, "al escribir, el mensaje es tuyo");
  const b = await escribir(beto, "Lo escribió Beto", {}, hilo);
  const borrado = await escribir(ana, "Ana lo borra", {}, hilo);
  await pedir(`/${borrado.id}`, { metodo: "DELETE", con: ana });
  const tuyos = async (k: Llave | null) => Object.fromEntries((await leer(await pedir(`?hilo=${hilo}`, { con: k }))).mensajes.map((m: any) => [m.id, m.tuyo]));
  // La misma llave en otro navegador manda lo mismo (id y token): no hay nada guardado en el navegador que haga falta.
  assert.deepEqual(await tuyos(ana), { [a.id]: true, [b.id]: false, [borrado.id]: false }, "lo borrado no es de nadie");
  assert.deepEqual(await tuyos(beto), { [a.id]: false, [b.id]: true, [borrado.id]: false });
  assert.deepEqual(await tuyos(null), { [a.id]: undefined, [b.id]: undefined, [borrado.id]: undefined }, "sin llave, sin tuyo");
  const mala = await pedir(`?hilo=${hilo}`, { con: { id: ana.id, token: b64(32) } });
  assert.equal(mala.status, 200, "una llave que no es no impide leer");
  assert.ok((await leer(mala)).mensajes.every((m: any) => !("tuyo" in m)));
});

test("con la llave vencida no se escribe, reporta ni borra; lo escrito queda, y usar el foro no renueva la copia", async () => {
  const k = await llave();
  const otra = await llave();
  const hilo = "es/base/vencida";
  const { id } = await escribir(k, "Lo que escribí antes de que venza.", {}, hilo);
  const ajeno = await escribir(otra, "Un mensaje de otra persona.", {}, hilo);
  const [{ usado }] = await db.query<{ usado: string }>("select usado from bultos where id = ?1", [k.id]);
  const vence = Date.parse(usado) + 365 * 86_400_000;
  const antes = armar({ ahora: () => new Date(vence - 1) });
  assert.equal((await pedir("", { metodo: "POST", con: k, cuerpo: { hilo, texto: "Todavía sirve." }, en: antes })).status, 201);
  const en = armar({ ahora: () => new Date(vence) });
  for (const [ruta, metodo, cuerpo] of [["", "POST", { hilo, texto: "Ya no sirve." }], [`/${ajeno.id}/reportes`, "POST", { motivo: "spam" }], [`/${id}`, "DELETE", undefined]] as const) {
    const r = await pedir(ruta, { metodo, con: k, cuerpo, en });
    assert.equal(r.status, 403, `${metodo} ${ruta}`);
    assert.equal((await leer(r)).codigo, "sin-llave");
  }
  const { mensajes } = await leer(await pedir(`?hilo=${hilo}`, { con: k, en }));
  assert.equal(mensajes.length, 3, "los mensajes quedan y se leen igual");
  assert.ok(mensajes.every((m: { tuyo?: boolean; texto: string }) => !m.tuyo && m.texto));
  assert.equal((await db.query<{ usado: string }>("select usado from bultos where id = ?1", [k.id]))[0].usado, usado);
});

test("largo, links, repetidos y cuerpo", async () => {
  const k = await llave();
  const mal = async (cuerpo: unknown, estado: number, codigo?: string) => {
    const r = await pedir("", { metodo: "POST", con: k, cuerpo });
    assert.equal(r.status, estado, JSON.stringify(cuerpo).slice(0, 80));
    if (codigo) assert.equal((await leer(r)).codigo, codigo);
  };
  await mal({ hilo: HILO, texto: " x \n" }, 400, "corto");
  await mal({ hilo: HILO, texto: "a".repeat(2001) }, 400, "largo");
  await mal({ hilo: HILO, texto: "https://a.example http://b.example www.c.example" }, 400, "links");
  await mal({ hilo: "es/base", texto: "hola" }, 400);
  await mal({ hilo: HILO, texto: 42 }, 400, "corto");
  await mal([1], 400);
  assert.equal((await escribir(k, "🌱".repeat(2000))).texto.length, 4000, "2000 caracteres entran, aunque sean emojis");
  await escribir(k, "Miren https://a.example y www.b.example");
  await mal({ hilo: HILO, texto: "Miren https://a.example y www.b.example" }, 409, "repetido");
  const r = await app.request("/api/foro", { method: "POST", headers: { "content-type": "text/plain", origin: SITIO, authorization: `Bearer ${k.token}`, "x-avance": k.id }, body: "{}" });
  assert.equal(r.status, 415, "solo JSON: un formulario de otro sitio no pasa");
});

test("límites: por autor en el binding, por día en la base y por IP para todo el foro", async () => {
  const claves: string[] = [];
  const no: Limitador = { limit: async ({ key }) => (claves.push(key), { success: false }) };
  const k = await llave();
  const r = await pedir("", { metodo: "POST", con: k, cuerpo: { hilo: HILO, texto: "uno" }, en: armar({ limiteForo: no }) });
  assert.equal(r.status, 429);
  assert.equal((await leer(r)).codigo, "limite");
  assert.deepEqual(claves, [`m:${await autorDe(k.id)}`], "la clave es el autor, no la IP");

  for (let i = 0; i < 5; i++) await escribir(k, `mensaje ${i}`);
  const dia = await pedir("", { metodo: "POST", con: k, cuerpo: { hilo: HILO, texto: "el sexto" } });
  assert.equal(dia.status, 429);
  assert.equal((await leer(dia)).codigo, "dia");
  await db.query("update foro_mensajes set creado = ?2 where autor = ?1", [await autorDe(k.id), new Date(Date.now() - 2 * 86_400_000).toISOString()]);
  await escribir(k, "al otro día, sí");

  const porIp = armar({ limiteForoIp: { limit: async ({ key }) => ({ success: key !== IP }) } });
  assert.equal((await pedir(`?hilo=${HILO}`, { en: porIp })).status, 429, "leer también cuenta por IP");
  const avanceAgotado = armar({ limite: no });
  assert.equal((await pedir(`?hilo=${HILO}`, { en: avanceAgotado })).status, 200, "el límite del avance no frena al foro: cada uno tiene el suyo");
});

test("de a PAGINA mensajes, los últimos primero; con antes, los anteriores", async () => {
  const hilo = "es/base/largo";
  const autor = "a".repeat(64);
  for (let i = 1; i <= PAGINA + 3; i++) await db.query("insert into foro_mensajes (hilo, autor, nombre, texto) values (?1, ?2, 'x', ?3)", [hilo, autor, `m${i}`]);
  const r = await leer(await pedir(`?hilo=${hilo}`));
  assert.equal(r.mensajes.length, PAGINA);
  assert.equal(r.mas, true);
  assert.equal(r.mensajes[0].texto, "m4");
  assert.equal(r.mensajes.at(-1).texto, `m${PAGINA + 3}`);
  const antes = await leer(await pedir(`?hilo=${hilo}&antes=${r.mensajes[0].id}`));
  assert.deepEqual(antes.mensajes.map((m: any) => m.texto), ["m1", "m2", "m3"]);
  assert.equal(antes.mas, false);
});

test("reportes: con llave, una vez por persona, no el propio; con FORO_REPORTES se pliega y sigue ahí", async () => {
  const autora = await llave();
  const m = await escribir(autora, "Esto es spam spam spam");
  const reportar = (k: Llave | null, motivo = "spam") => pedir(`/${m.id}/reportes`, { metodo: "POST", con: k, cuerpo: { motivo } });
  assert.equal((await reportar(null)).status, 401);
  assert.equal((await reportar(autora)).status, 400, "el propio no");
  const [a, b, c] = [await llaveVieja(), await llaveVieja(), await llaveVieja()];
  assert.equal((await reportar(a, "otra cosa")).status, 400, "motivo de la lista");
  assert.deepEqual(await leer(await reportar(a)), { ok: true, plegado: false });
  assert.deepEqual(await leer(await reportar(a)), { ok: true, plegado: false, ya: true }, "dos veces cuenta una");
  assert.deepEqual(await leer(await reportar(b, "agresion")), { ok: true, plegado: false });
  assert.deepEqual(await leer(await reportar(c, "datos")), { ok: true, plegado: true });
  const visto = (await leer(await pedir(`?hilo=${HILO}`))).mensajes.find((x: any) => x.id === m.id);
  assert.deepEqual(visto, { id: m.id, nombre: m.nombre, texto: m.texto, creado: m.creado, estado: "plegado" }, "plegado, pero entero: la página ofrece «Ver igual»");
  assert.equal((await pedir("/999999/reportes", { metodo: "POST", con: a, cuerpo: { motivo: "spam" } })).status, 404);

  // El dueño lo ve y lo vuelve a mostrar; los reportes se olvidan.
  assert.equal((await pedir("/reportados")).status, 401);
  assert.equal((await pedir("/reportados", { dueno: "x".repeat(40) })).status, 401);
  const lista = await leer(await pedir("/reportados", { dueno: DUENO }));
  const enLista = lista.mensajes.find((x: any) => x.id === m.id);
  assert.equal(enLista.texto, "Esto es spam spam spam");
  assert.equal(enLista.reportes, 3);
  assert.equal(enLista.todos, 3);
  assert.deepEqual(enLista.motivos.sort(), ["agresion", "datos", "spam"]);
  assert.equal((await pedir(`/${m.id}/mostrar`, { metodo: "POST", con: a })).status, 401, "con una llave no");
  assert.equal((await pedir(`/${m.id}/mostrar`, { metodo: "POST", dueno: DUENO })).status, 200);
  assert.equal((await leer(await pedir(`?hilo=${HILO}`))).mensajes.find((x: any) => x.id === m.id).estado, "visible");
  assert.deepEqual(await leer(await reportar(a)), { ok: true, plegado: false }, "se puede volver a reportar");
});

test(`reportes de llaves con menos de ${HORAS_PARA_CONTAR} horas: se guardan, pero no pliegan`, async () => {
  const autora = await llave();
  const m = await escribir(autora, "Un mensaje que a alguien no le gusta");
  const reportar = (k: Llave) => pedir(`/${m.id}/reportes`, { metodo: "POST", con: k, cuerpo: { motivo: "otro" } });
  for (let i = 0; i < 3; i++) assert.deepEqual(await leer(await reportar(await llaveVieja(HORAS_PARA_CONTAR - 1))), { ok: true, plegado: false }, "tres llaves nuevas no alcanzan");
  assert.equal((await leer(await pedir(`?hilo=${HILO}`))).mensajes.find((x: any) => x.id === m.id).estado, "visible");
  const enLista = (await leer(await pedir("/reportados", { dueno: DUENO }))).mensajes.find((x: any) => x.id === m.id);
  assert.deepEqual([enLista.reportes, enLista.todos], [0, 3], "el dueño los ve igual");
  const filas = await db.query<{ cuenta: number }>("select cuenta from foro_reportes where mensaje_id = ?1", [m.id]);
  assert.deepEqual(filas.map((f) => f.cuenta), [0, 0, 0]);
  // Con dos llaves viejas más, todavía no; con la tercera, sí.
  await reportar(await llaveVieja());
  await reportar(await llaveVieja());
  assert.deepEqual(await leer(await reportar(await llaveVieja())), { ok: true, plegado: true });
});

test("borrar: quien lo escribió con su llave, o el dueño con su token; queda el lugar sin texto ni nombre", async () => {
  const k = await llave();
  const otra = await llave();
  const m = await escribir(k, "Me equivoqué de hilo", { alias: "Ana" });
  assert.equal((await pedir(`/${m.id}`, { metodo: "DELETE" })).status, 401);
  assert.equal((await pedir(`/${m.id}`, { metodo: "DELETE", con: otra })).status, 404, "lo de otra persona no");
  assert.equal((await pedir(`/${m.id}`, { metodo: "DELETE", con: k })).status, 200);
  const [fila] = await db.query<Record<string, unknown>>("select texto, nombre, estado from foro_mensajes where id = ?1", [m.id]);
  assert.deepEqual(fila, { texto: "", nombre: "", estado: "borrado" });
  assert.equal((await pedir(`/${m.id}/reportes`, { metodo: "POST", con: otra, cuerpo: { motivo: "spam" } })).status, 404, "lo borrado no se reporta");

  const n = await escribir(otra, "Publicidad de algo");
  await pedir(`/${n.id}/reportes`, { metodo: "POST", con: k, cuerpo: { motivo: "spam" } });
  assert.equal((await pedir(`/${n.id}`, { metodo: "DELETE", dueno: "corto" })).status, 401);
  assert.equal((await pedir(`/${n.id}`, { metodo: "DELETE", dueno: DUENO, origen: null })).status, 200, "el dueño, con curl (sin Origin)");
  assert.equal((await db.query("select 1 from foro_reportes where mensaje_id = ?1", [n.id])).length, 0, "sus reportes se van");
  assert.equal((await pedir(`/abc`, { metodo: "DELETE", dueno: DUENO })).status, 400);

  // Sin FORO_ADMIN_TOKEN (o con uno corto), no hay dueño.
  const sinDueno = armar({ env: { FORO_ADMIN_TOKEN: "corto" } });
  const o = await escribir(otra, "Uno más");
  assert.equal((await pedir(`/${o.id}`, { metodo: "DELETE", dueno: "corto", en: sinDueno })).status, 401);
});

test("el Worker de pathsto.org pasa /api/foro a la API", async () => {
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const r = await worker.fetch(new Request(`${SITIO}/api/foro?hilo=${HILO}`), { SITE_URL: SITIO, DB: d1 }, ctx);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray((await r.json()).mensajes));
});
