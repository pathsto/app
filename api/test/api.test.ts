// Tests de la API de avances cifrados contra una D1 local (la de wrangler dev, api/test/base.ts): sin Docker ni cuentas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { TANDA, crearApp, limpiarBultos } from "../src/app.ts";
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

function armar(opciones: { env?: Record<string, string>; limite?: Limitador; limiteCrear?: Limitador; fetch?: typeof fetch; ahora?: () => Date; db?: Db } = {}) {
  return crearApp({ db: opciones.db ?? db, ahora: opciones.ahora, config: leerConfig({ ...ENV, ...opciones.env }), limite: opciones.limite, limiteCrear: opciones.limiteCrear, log: (s) => void logs.push(s), fetch: opciones.fetch });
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

// --- El vencimiento: 365 días sin una lectura ni una escritura válidas. El reloj lo mueve cada test.

const DIA = 86_400_000;
const INICIO = Date.parse("2030-01-01T10:00:00.000Z");

/** Una app con reloj propio y con lo que mandó a hacer después de contestar, para poder esperarlo. */
function conReloj(otraDb?: Db) {
  const r = { ms: INICIO, tareas: [] as Promise<unknown>[] };
  const interna = armar({ ahora: () => new Date(r.ms), db: otraDb });
  const ctx = { waitUntil: (p: Promise<unknown>) => void r.tareas.push(p), passThroughOnException() {}, props: {} };
  const en = { request: (ruta: string, init: RequestInit) => interna.request(ruta, init, {}, ctx) } as unknown as ReturnType<typeof crearApp>;
  return Object.assign(r, { en, terminar: () => Promise.all(r.tareas.splice(0)) });
}
type Reloj = ReturnType<typeof conReloj>;

async function crearEn(r: Reloj) {
  const k = llave();
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: bytes(1, 2, 3), en: r.en })).status, 201);
  await r.terminar();
  return k;
}
const usadoDe = async (id: string) => (await db.query<{ usado: string }>("select usado from bultos where id = ?1", [id]))[0]?.usado;
const poner = (r: Reloj, k: { id: string; token: string }, version: number) => pedir(`/avance/${k.id}`, { metodo: "PUT", token: k.token, cuerpo: bytes(7), version, en: r.en });

test("vence justo a los 365 días: un milisegundo antes sirve y renueva; en el momento exacto y después, no existe", async () => {
  for (const [falta, estado] of [[1, 200], [0, 404], [-1, 404], [-35 * DIA, 404]] as const) {
    for (const accion of ["leer", "escribir"] as const) {
      const r = conReloj();
      const k = await crearEn(r);
      r.ms = INICIO + 365 * DIA - falta;
      const res = accion === "leer" ? await pedir(`/avance/${k.id}`, { token: k.token, en: r.en }) : await poner(r, k, 1);
      assert.equal(res.status, estado, `${accion}, faltan ${falta} ms`);
      if (estado === 404) assert.equal((await leer(res)).codigo, "no-existe");
      assert.equal(await usadoDe(k.id), new Date(estado === 200 ? r.ms : INICIO).toISOString(), `${accion}, faltan ${falta} ms: la fecha de uso`);
    }
  }
});

test("cada lectura y cada escritura válidas dan otros 365 días", async () => {
  const r = conReloj();
  const k = await crearEn(r);
  r.ms += 300 * DIA;
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, en: r.en })).status, 200);
  r.ms += 300 * DIA;
  assert.equal((await poner(r, k, 1)).status, 200);
  r.ms += 365 * DIA - 1;
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, en: r.en })).status, 200);
  r.ms += 365 * DIA;
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, en: r.en })).status, 404);
});

test("un pedido que falla no renueva la fecha ni borra nada", async () => {
  const r = conReloj();
  const k = await crearEn(r);
  r.ms += 200 * DIA;
  const otro = llave().token;
  const fallan: [string, Pedido, number][] = [
    ["leer con otro token", { token: otro }, 403],
    ["leer sin token", {}, 401],
    ["escribir con otro token", { metodo: "PUT", token: otro, cuerpo: bytes(1), version: 1 }, 403],
    ["escribir sobre otra versión", { metodo: "PUT", token: k.token, cuerpo: bytes(1), version: 9 }, 409],
    ["escribir sin versión", { metodo: "PUT", token: k.token, cuerpo: bytes(1) }, 428],
    ["escribir de más", { metodo: "PUT", token: k.token, cuerpo: new Uint8Array(1001), version: 1 }, 413],
    ["crear de nuevo", { token: k.token, cuerpo: bytes(1) }, 409],
  ];
  for (const [que, p, estado] of fallan) {
    assert.equal((await pedir(`/avance/${k.id}`, { ...p, en: r.en })).status, estado, que);
    assert.equal(await usadoDe(k.id), new Date(INICIO).toISOString(), que);
  }
  assert.equal(r.tareas.length, 0, "un pedido que falla no pone a limpiar");
});

test("un vencido que sigue en la base no se reactiva ni se pisa; borrarlo sí se puede", async () => {
  const r = conReloj();
  const k = await crearEn(r);
  r.ms += 365 * DIA;
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, cuerpo: bytes(9), en: r.en })).status, 409, "crear encima");
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, en: r.en })).status, 404);
  assert.equal((await pedir(`/avance/${k.id}`, { metodo: "DELETE", token: llave().token, en: r.en })).status, 403);
  assert.equal((await pedir(`/avance/${k.id}`, { metodo: "DELETE", token: k.token, en: r.en })).status, 200);
  assert.equal(await usadoDe(k.id), undefined, "borrarlo lo saca de la base");
});

test("la limpieza va después de una actividad válida, de a TANDA, y no toca los vigentes", async () => {
  const r = conReloj();
  const viejos: { id: string; token: string }[] = [];
  for (let i = 0; i < TANDA + 2; i++) viejos.push(await crearEn(r));
  r.ms += 200 * DIA;
  const vigente = await crearEn(r);
  r.ms = INICIO + 400 * DIA;
  // Los de otros tests también vencieron con este reloj: puede hacer falta más de una tanda antes de llegar a estos.
  const quedan = async () => (await Promise.all(viejos.map((k) => usadoDe(k.id)))).filter(Boolean).length;
  assert.equal((await pedir(`/avance/${viejos[0].id}`, { token: viejos[0].token, en: r.en })).status, 404);
  assert.equal(r.tareas.length, 0);
  for (let i = 0; i < 40 && (await quedan()); i++) {
    const antes = await quedan();
    assert.equal((await pedir(`/avance/${vigente.id}`, { token: vigente.token, en: r.en })).status, 200);
    assert.equal(r.tareas.length, 1, "una limpieza por pedido, con waitUntil");
    await r.terminar();
    assert.ok(antes - (await quedan()) <= TANDA, "borró más de una tanda");
  }
  assert.equal(await quedan(), 0);
  assert.ok(await usadoDe(vigente.id), "borró uno vigente");
});

test("limpieza y actualización a la vez: lo recién usado no se borra, y lo vencido no revive", async () => {
  const r = conReloj();
  const ks: { id: string; token: string }[] = [];
  for (let i = 0; i < 8; i++) ks.push(await crearEn(r));
  // Falta un milisegundo: la actualización lo renueva; la limpieza, con el reloj ya pasado, llega antes o después.
  r.ms = INICIO + 365 * DIA - 1;
  const resultados = await Promise.all(ks.flatMap((k) => [poner(r, k, 1), limpiarBultos(db, 365, new Date(INICIO + 365 * DIA))]));
  for (const [i, k] of ks.entries()) {
    const estado = (resultados[i * 2] as Response).status;
    assert.equal(estado === 200, !!(await usadoDe(k.id)), `contestó ${estado} y en la base quedó otra cosa`);
    assert.ok(estado === 200 || estado === 404, String(estado));
  }
});

test("entre la comprobación del token y la lectura o la escritura, el blob se borra o vence: 404, y no se renueva", async () => {
  for (const metodo of ["PUT", "GET"]) for (const pasa of ["se borra", "vence"]) {
    const enElMedio: Db = {
      batch: (c) => db.batch(c),
      query: async (sql, params) => {
        const filas = await db.query(sql, params);
        if (sql.startsWith("select token_hash")) {
          if (pasa === "vence") r.ms = INICIO + 365 * DIA;
          else await db.query("delete from bultos where id = ?1", params!.slice(0, 1));
        }
        return filas as never;
      },
    };
    const r = conReloj(enElMedio);
    const k = await crearEn(r);
    r.ms = INICIO + 365 * DIA - 1;
    const res = metodo === "PUT" ? await poner(r, k, 1) : await pedir(`/avance/${k.id}`, { token: k.token, en: r.en });
    assert.equal(res.status, 404, `${metodo}, ${pasa}`);
    assert.equal(await usadoDe(k.id), pasa === "vence" ? new Date(INICIO).toISOString() : undefined, `${metodo}, ${pasa}`);
  }
});

test("la limpieza borra desde el momento exacto en que vence, no antes", async () => {
  for (const [falta, queda] of [[1, true], [0, false], [-1, false]] as const) {
    const k = await crearEn(conReloj());
    while (await limpiarBultos(db, 365, new Date(INICIO + 365 * DIA - falta)));
    assert.equal(!!(await usadoDe(k.id)), queda, `faltan ${falta} ms`);
  }
});

test("si la limpieza falla, el pedido sale bien y el error queda en el log sin la llave", async () => {
  const rota: Db = { batch: (c) => db.batch(c), query: (sql, params) => (sql.startsWith("delete") ? Promise.reject(new Error("D1 caída")) : db.query(sql, params)) };
  const r = conReloj(rota);
  const antes = logs.length;
  const k = await crearEn(r);
  assert.equal((await pedir(`/avance/${k.id}`, { token: k.token, en: r.en })).status, 200);
  await r.terminar();
  const nuevos = logs.slice(antes);
  assert.equal(nuevos.length, 2);
  assert.ok(nuevos.every((l) => l.includes("D1 caída") && !l.includes(k.id) && !l.includes(k.token)));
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
