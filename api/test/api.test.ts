// Tests de la API de avances cifrados contra una D1 local (la de wrangler dev, api/test/base.ts): sin Docker ni cuentas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { crearApp, limpiarBultos } from "../src/app.ts";
import { dbDeD1 } from "../src/d1.ts";
import { leerConfig } from "../src/tipos.ts";
import type { Db, Limitador } from "../src/tipos.ts";
import { sha256 } from "../src/cripto.ts";
import { SITEVERIFY } from "../src/proteccion.ts";
import { baseDePrueba } from "./base.ts";
// @ts-expect-error: deploy/worker.mjs es JavaScript, sin tipos
import worker from "../../deploy/worker.mjs";

const SITIO = "http://pathsto.test";
const IP = "203.0.113.7";
const ENV = { SITE_URL: SITIO, AVANCE_MAX_BYTES: "1000" };

let d1: D1Database;
let db: Db;
let cerrar: () => Promise<void>;
let logs: string[] = [];
let app: ReturnType<typeof crearApp>;

before(async () => {
  ({ d1, cerrar } = await baseDePrueba());
  db = dbDeD1(d1);
  app = armar();
});

after(async () => {
  await cerrar?.();
  assert.ok(!logs.some((l) => l.includes(IP)), `la IP no va a los logs: ${logs.join("\n")}`);
});

function armar(opciones: { env?: Record<string, string>; limite?: Limitador; limiteCrear?: Limitador; fetch?: typeof fetch } = {}) {
  return crearApp({ db, config: leerConfig({ ...ENV, ...opciones.env }), limite: opciones.limite, limiteCrear: opciones.limiteCrear, log: (s) => void logs.push(s), fetch: opciones.fetch });
}

/** Un id y un token con la forma de los que calcula el navegador (base64url de 16 y 32 bytes). */
function llave(): { id: string; token: string } {
  const b64 = (n: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return { id: b64(16), token: b64(32) };
}

type Pedido = { metodo?: string; token?: string | null; cuerpo?: Uint8Array<ArrayBuffer> | string; tipo?: string | null; origen?: string | null; version?: number; turnstile?: string; en?: ReturnType<typeof crearApp> };

function pedir(ruta: string, p: Pedido = {}) {
  const headers: Record<string, string> = { "cf-connecting-ip": IP };
  if (p.token) headers.authorization = `Bearer ${p.token}`;
  if (p.cuerpo !== undefined && p.tipo !== null) headers["content-type"] = p.tipo ?? "application/octet-stream";
  if (p.origen !== null) headers.origin = p.origen ?? SITIO;
  if (p.version !== undefined) headers["x-version"] = String(p.version);
  if (p.turnstile) headers["x-turnstile"] = p.turnstile;
  return (p.en ?? app).request(`/api${ruta}`, { method: p.metodo ?? (p.cuerpo !== undefined ? "POST" : "GET"), headers, body: p.cuerpo });
}

const bytes = (...n: number[]) => new Uint8Array(n);
const leer = async (r: Response): Promise<any> => r.json();

async function crear(datos = bytes(1, 2, 3)) {
  const k = llave();
  const r = await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: datos });
  assert.equal(r.status, 201, await r.clone().text());
  return k;
}

test("salud y lo que necesita el navegador antes de subir", async () => {
  assert.equal((await pedir("/salud")).status, 200);
  const r = await pedir("/avance");
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { maxBytes: 1000, turnstile: null });
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal((await pedir("/yo")).status, 404, "las rutas de las cuentas ya no existen");
});

test("crear, bajar con el token y nada más: ni el token ni la IP quedan en la base", async () => {
  const k = llave();
  const r = await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: bytes(9, 8, 7, 0, 255) });
  assert.equal(r.status, 201);
  assert.equal((await leer(r)).version, 1);

  const b = await pedir(`/avance/${k.id}`, { token: k.token });
  assert.equal(b.status, 200);
  assert.equal(b.headers.get("content-type"), "application/octet-stream");
  assert.equal(b.headers.get("x-version"), "1");
  assert.equal(b.headers.get("cache-control"), "no-store");
  assert.ok(Date.parse(b.headers.get("x-actualizado")!));
  assert.deepEqual(new Uint8Array(await b.arrayBuffer()), bytes(9, 8, 7, 0, 255));

  const [fila] = await db.query<Record<string, unknown>>("select * from bultos where id = ?1", [k.id]);
  assert.equal(fila.token_hash, await sha256(k.token));
  assert.deepEqual(Object.keys(fila).sort(), ["actualizado", "creado", "datos", "id", "token_hash", "usado", "version"]);
  assert.ok(!JSON.stringify(fila).includes(IP) && !JSON.stringify(fila).includes(k.token));
});

test("sin el token, con otro o con un id que no es, no se ve nada", async () => {
  const k = await crear();
  const otro = llave();
  assert.equal((await pedir(`/avance/${k.id}`)).status, 401);
  assert.equal((await pedir(`/avance/${k.id}`, { token: otro.token })).status, 403);
  assert.equal((await pedir(`/avance/${otro.id}`, { token: otro.token })).status, 404);
  assert.equal((await pedir(`/avance/corto`, { token: k.token })).status, 400);
  assert.equal((await pedir(`/avance/${k.id}`, { token: "no-es-un-token" })).status, 401);
  // Con otro token no se reemplaza ni se borra.
  assert.equal((await pedir(`/avance/${k.id}`, { metodo: "PUT", token: otro.token, cuerpo: bytes(1), version: 1 })).status, 403);
  assert.equal((await pedir(`/avance/${k.id}`, { metodo: "DELETE", token: otro.token })).status, 403);
});

test("el mismo id no se crea dos veces", async () => {
  const k = await crear();
  const r = await pedir(`/avance/${k.id}`, { token: llave().token, cuerpo: bytes(5) });
  assert.equal(r.status, 409);
  assert.equal((await leer(r)).codigo, "existe");
  const b = await pedir(`/avance/${k.id}`, { token: k.token });
  assert.deepEqual(new Uint8Array(await b.arrayBuffer()), bytes(1, 2, 3), "el primero queda como estaba");
});

test("reemplazar: con la versión de la que partió; si otro dispositivo escribió antes, 409 con la versión actual", async () => {
  const k = await crear();
  const r = await pedir(`/avance/${k.id}`, { metodo: "PUT", token: k.token, cuerpo: bytes(4, 4), version: 1 });
  assert.equal(r.status, 200);
  assert.equal((await leer(r)).version, 2);
  const tarde = await pedir(`/avance/${k.id}`, { metodo: "PUT", token: k.token, cuerpo: bytes(5, 5), version: 1 });
  assert.equal(tarde.status, 409);
  assert.deepEqual(await leer(tarde), { error: "El avance cambió desde otro dispositivo.", codigo: "version", version: 2 });
  assert.equal((await pedir(`/avance/${k.id}`, { metodo: "PUT", token: k.token, cuerpo: bytes(5) })).status, 428, "sin x-version");
  const b = await pedir(`/avance/${k.id}`, { token: k.token });
  assert.equal(b.headers.get("x-version"), "2");
  assert.deepEqual(new Uint8Array(await b.arrayBuffer()), bytes(4, 4));
  const ninguno = llave();
  assert.equal((await pedir(`/avance/${ninguno.id}`, { metodo: "PUT", token: ninguno.token, cuerpo: bytes(1), version: 1 })).status, 404);
});

test("borrar con el token", async () => {
  const k = await crear();
  const r = await pedir(`/avance/${k.id}`, { metodo: "DELETE", token: k.token });
  assert.equal(r.status, 200);
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token })).status, 404);
  assert.equal((await pedir(`/avance/${k.id}`, { metodo: "DELETE", token: k.token })).status, 404);
});

test("tope de tamaño, cuerpo vacío y tipo de contenido", async () => {
  const k = llave();
  const grande = await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: new Uint8Array(1001) });
  assert.equal(grande.status, 413);
  assert.equal((await leer(grande)).codigo, "grande");
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: new Uint8Array(1000) })).status, 201, "justo el tope entra");
  const otra = llave();
  assert.equal((await pedir(`/avance/${otra.id}`, { token: otra.token, cuerpo: new Uint8Array(0) })).status, 400);
  assert.equal((await pedir(`/avance/${otra.id}`, { token: otra.token, cuerpo: "{}", tipo: "application/json" })).status, 415);
  assert.equal((await pedir(`/avance/${otra.id}`, { token: otra.token, cuerpo: "x", tipo: "text/plain" })).status, 415, "un formulario de otro sitio no pasa");
  assert.equal((await pedir(`/avance/${k.id}`, { metodo: "PUT", token: k.token, cuerpo: new Uint8Array(1001), version: 1 })).status, 413);
});

test("desde otro origen no se cambia nada", async () => {
  const k = await crear();
  for (const p of [
    { cuerpo: bytes(1) },
    { metodo: "PUT", cuerpo: bytes(1), version: 1 },
    { metodo: "DELETE" },
  ] as Pedido[]) {
    const r = await pedir(`/avance/${k.id}`, { ...p, token: k.token, origen: "https://otro.example" });
    assert.equal(r.status, 403, p.metodo ?? "POST");
  }
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token })).status, 200, "sigue ahí");
});

test("límite por IP: para todo /api/avance/:id y otro para crear; la clave es la IP y no se guarda", async () => {
  const claves: string[] = [];
  const no: Limitador = { limit: async ({ key }) => (claves.push(key), { success: false }) };
  const si: Limitador = { limit: async ({ key }) => (claves.push(key), { success: true }) };
  const k = await crear();
  const conLimite = armar({ limite: no, limiteCrear: si });
  const r = await pedir(`/avance/${k.id}`, { token: k.token, en: conLimite });
  assert.equal(r.status, 429);
  assert.equal((await leer(r)).codigo, "limite");
  const soloCrear = armar({ limite: si, limiteCrear: no });
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, en: soloCrear })).status, 200, "leer no cuenta para el límite de crear");
  const nuevo = llave();
  assert.equal((await pedir(`/avance/${nuevo.id}`, { token: nuevo.token, cuerpo: bytes(1), en: soloCrear })).status, 429);
  assert.ok(claves.every((x) => x === IP));
  assert.equal((await db.query("select 1 from bultos where id = ?1", [nuevo.id])).length, 0);
});

test("Turnstile al crear, si está configurado: sin token o con uno malo no se crea", async () => {
  let preguntas: URLSearchParams[] = [];
  const buscar = (async (url: string, init: RequestInit) => {
    assert.equal(url, SITEVERIFY);
    const datos = new URLSearchParams(init.body as URLSearchParams);
    preguntas.push(datos);
    return Response.json({ success: datos.get("response") === "bueno" });
  }) as typeof fetch;
  const conTurnstile = armar({ env: { TURNSTILE_SITE_KEY: "0xclave", TURNSTILE_SECRET: "secreto" }, fetch: buscar });
  assert.deepEqual(await leer(await pedir("/avance", { en: conTurnstile })), { maxBytes: 1000, turnstile: "0xclave" });
  const k = llave();
  const sin = await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: bytes(1), en: conTurnstile });
  assert.equal(sin.status, 400);
  assert.equal((await leer(sin)).codigo, "turnstile");
  assert.equal(preguntas.length, 0, "sin token del widget no se pregunta");
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: bytes(1), turnstile: "malo", en: conTurnstile })).status, 400);
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: bytes(1), turnstile: "bueno", en: conTurnstile })).status, 201);
  assert.equal(preguntas.at(-1)!.get("secret"), "secreto");
  assert.equal(preguntas.at(-1)!.get("remoteip"), IP, "la IP va a Turnstile para que la compare, y a ningún otro lado");
  // Reemplazar no pide Turnstile: lo hace el navegador solo, mientras estudia.
  preguntas = [];
  assert.equal((await pedir(`/avance/${k.id}`, { metodo: "PUT", token: k.token, cuerpo: bytes(2), version: 1, en: conTurnstile })).status, 200);
  assert.equal(preguntas.length, 0);
});

test("lo que nadie usa en un año se borra; leer marca el uso una vez por día", async () => {
  const viejo = await crear();
  const usado = await crear();
  const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
  await db.query("update bultos set usado = ?2 where id = ?1", [viejo.id, hace(400)]);
  await db.query("update bultos set usado = ?2 where id = ?1", [usado.id, hace(400)]);
  assert.equal((await pedir(`/avance/${usado.id}`, { token: usado.token })).status, 200);
  const [fila] = await db.query<{ usado: string }>("select usado from bultos where id = ?1", [usado.id]);
  assert.ok(fila.usado > hace(1), "leerlo lo marcó como usado hoy");
  assert.ok((await limpiarBultos(db, 365)) >= 1);
  assert.equal((await db.query("select 1 from bultos where id = ?1", [viejo.id])).length, 0);
  assert.equal((await db.query("select 1 from bultos where id = ?1", [usado.id])).length, 1);
});

test("el Worker de pathsto.org: /api/avance va a la API con D1; el resto de /api, a momo solo con API_ORIGIN", async () => {
  const env = { SITE_URL: SITIO, DB: d1 };
  const k = llave();
  const crearlo = new Request(`${SITIO}/api/avance/${k.id}`, { method: "POST", headers: { authorization: `Bearer ${k.token}`, "content-type": "application/octet-stream", origin: SITIO }, body: bytes(3, 3) });
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  assert.equal((await worker.fetch(crearlo, env, ctx)).status, 201);
  const b = await worker.fetch(new Request(`${SITIO}/api/avance/${k.id}`, { headers: { authorization: `Bearer ${k.token}` } }), env, ctx);
  assert.deepEqual(new Uint8Array(await b.arrayBuffer()), bytes(3, 3));
  assert.equal((await worker.fetch(new Request(`${SITIO}/api/salud`), env, ctx)).status, 200);
  const vieja = await worker.fetch(new Request(`${SITIO}/api/exportar`), env, ctx);
  assert.equal(vieja.status, 404, "sin API_ORIGIN, la API vieja ya no está");
  assert.equal((await worker.fetch(new Request(`${SITIO}/api/avance`), { SITE_URL: SITIO }, ctx)).status, 503, "sin la base, 503");
});
