// Tests de la API contra un Postgres real. Necesitan TEST_DATABASE_URL
// (la base se vacía en cada corrida). Sin esa variable se saltean.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { crearApp, COOKIE } from "../src/app.ts";
import { migrar } from "../src/migrar.ts";
import { leerConfig } from "../src/tipos.ts";
import type { Db, Mail } from "../src/tipos.ts";
import { firmarFormulario, revisarFormulario, SITEVERIFY } from "../src/proteccion.ts";
import { huellaDeMail } from "../src/cripto.ts";
import { mailerLog } from "../src/mail.ts";
import { RE_NOMBRE } from "../src/nombres.ts";

const url = process.env.TEST_DATABASE_URL;
const SITIO = "http://gufa.test";
const skip = !url && "falta TEST_DATABASE_URL";

const SECRETO = "secreto-de-prueba";
const SECRETO_MAIL = "clave-de-huellas-de-prueba";
const ENV = { SITE_URL: SITIO, ALLOWED_EMAILS: "yo@ejemplo.com,otra@ejemplo.com", LOGIN_FORM_SECRET: SECRETO, EMAIL_HASH_SECRET: SECRETO_MAIL };
const huella = (email: string) => huellaDeMail(SECRETO_MAIL, email);

let pool: pg.Pool;
let db: Db;
let buzon: Mail[] = [];
let pendientes: Promise<unknown>[] = [];
let app: ReturnType<typeof crearApp>;

before(async () => {
  if (!url) return;
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query("drop schema public cascade; create schema public;");
  await c.end();
  await migrar(url, () => {});
  pool = new pg.Pool({ connectionString: url });
  db = { query: async (sql, params) => (await pool.query(sql, params)).rows };
  app = armarApp(ENV);
});

function armarApp(env: Record<string, string>, buscar?: typeof fetch) {
  return crearApp({
    db,
    mailer: { enviar: async (m) => void buzon.push(m) },
    config: leerConfig(env),
    log: () => {},
    fetch: buscar,
    segundoPlano: (_c, tarea) => void pendientes.push(tarea),
  });
}

after(async () => {
  await pool?.end();
});

type Opciones = { metodo?: string; body?: unknown; cookie?: string; origen?: string | null; ip?: string; en?: ReturnType<typeof crearApp> };

function pedir(ruta: string, opts: Opciones = {}) {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.cookie) headers.cookie = `${COOKIE}=${opts.cookie}`;
  if (opts.origen !== null) headers.origin = opts.origen ?? SITIO;
  headers["cf-connecting-ip"] = opts.ip ?? "203.0.113.1";
  return (opts.en ?? app).request(`/api${ruta}`, {
    method: opts.metodo ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

/** Pide un link como lo hace el formulario: firmado hace 10 segundos y con la trampa vacía. Espera al mail. */
async function pedirLink(email: string, extra: Record<string, unknown> = {}, opts: Opciones = {}) {
  const r = await pedir("/auth/link", { ...opts, body: { email, web: "", formulario: await firmarFormulario(SECRETO, Date.now() - 10_000), ...extra } });
  await Promise.all(pendientes.splice(0));
  return r;
}

async function limpiarLimites() {
  await pool.query("delete from tokens_login");
  await pool.query("delete from limites_login");
}

async function leer(r: Response | Promise<Response>): Promise<any> {
  return (await r).json();
}

function tokenDelMail(m: Mail): string {
  const t = m.texto.match(/\/entrar\/\?token=([A-Za-z0-9_-]+)/)?.[1];
  assert.ok(t, "el mail trae un link con token");
  return t;
}

function cookieDe(r: Response): string {
  const sc = r.headers.get("set-cookie") ?? "";
  const v = sc.match(new RegExp(`${COOKIE}=([^;]*)`))?.[1];
  assert.ok(v, "la respuesta pone la cookie de sesión");
  return v;
}

async function entrar(email: string, en?: ReturnType<typeof crearApp>): Promise<string> {
  buzon = [];
  await limpiarLimites(); // que el límite de links no frene a los tests
  const r = await pedirLink(email, {}, { en });
  assert.equal(r.status, 200);
  const r2 = await pedir("/auth/verificar", { body: { token: tokenDelMail(buzon.at(-1)!) }, en });
  assert.equal(r2.status, 200);
  return cookieDe(r2);
}

test("salud", { skip }, async () => {
  assert.equal((await pedir("/salud")).status, 200);
});

test("login por link: el mail trae un link al sitio, sirve una vez y deja una cookie segura", { skip }, async () => {
  buzon = [];
  const r = await pedirLink("  Yo@Ejemplo.com ");
  assert.equal(r.status, 200);
  assert.equal(buzon.length, 1);
  assert.equal(buzon[0].para, "yo@ejemplo.com");
  assert.match(buzon[0].texto, new RegExp(`^${SITIO}/entrar/\\?token=`, "m"));
  const token = tokenDelMail(buzon[0]);

  // El token no se guarda en claro.
  const { rows } = await pool.query("select token_hash from tokens_login");
  assert.ok(rows.every((f) => f.token_hash !== token));

  const r2 = await pedir("/auth/verificar", { body: { token } });
  assert.equal(r2.status, 200);
  const sc = r2.headers.get("set-cookie")!;
  assert.match(sc, /HttpOnly/i);
  assert.match(sc, /SameSite=Lax/i);
  const cookie = cookieDe(r2);

  const yo = await pedir("/yo", { cookie });
  assert.equal(yo.status, 200);
  const datos = await leer(yo);
  assert.match(datos.nombre, RE_NOMBRE, "la cuenta se muestra con un nombre generado");
  assert.ok(!JSON.stringify(datos).includes("ejemplo"), "la API no devuelve el mail");

  // Segundo uso del mismo link: no.
  assert.equal((await pedir("/auth/verificar", { body: { token } })).status, 400);
});

test("un link vencido no sirve", { skip }, async () => {
  buzon = [];
  await pedirLink("otra@ejemplo.com");
  const token = tokenDelMail(buzon[0]);
  await pool.query("update tokens_login set expira = now() - interval '1 minute' where huella = $1", [await huella("otra@ejemplo.com")]);
  assert.equal((await pedir("/auth/verificar", { body: { token } })).status, 400);
});

test("un mail no habilitado recibe la misma respuesta pero no le llega nada", { skip }, async () => {
  await limpiarLimites();
  buzon = [];
  const habilitado = await pedirLink("yo@ejemplo.com");
  const extrano = await pedirLink("extrano@ejemplo.com");
  assert.equal(extrano.status, 200);
  assert.deepEqual(await leer(extrano), await leer(habilitado));
  assert.deepEqual(buzon.map((m) => m.para), ["yo@ejemplo.com"]);
  const { rows } = await pool.query("select huella from tokens_login");
  assert.deepEqual(rows.map((f) => f.huella), [await huella("yo@ejemplo.com")], "un mail no habilitado no deja nada en la base");
});

test("límite por mail: igual para un mail habilitado que para uno que no, y no guarda el mail en claro", { skip }, async () => {
  await limpiarLimites();
  const respuestas = async (email: string) => {
    const out = [];
    // Cada pedido desde otra IP, para que frene el límite por mail y no el de IP.
    for (let i = 0; i < 7; i++) {
      const r = await pedirLink(email, {}, { ip: `198.51.100.${i}` });
      out.push([r.status, await r.text()]);
    }
    return out;
  };
  const habilitado = await respuestas("otra@ejemplo.com");
  const extrano = await respuestas("nadie@ejemplo.com");
  assert.deepEqual(habilitado.map(([s]) => s), [200, 200, 200, 200, 200, 429, 429], "5 por hora por defecto");
  assert.deepEqual(extrano, habilitado, "misma respuesta, byte a byte");
  assert.match(String(habilitado[5][1]), /"codigo":"limite-mail"/);
  const { rows } = await pool.query("select clave from limites_login");
  assert.ok(rows.length > 0);
  assert.ok(rows.every((f) => /^(ip|mail):[0-9a-f]{64}$/.test(f.clave)), "las claves son hashes");
  assert.ok(rows.every((f) => !f.clave.includes("ejemplo") && !f.clave.includes("198.51")));
});

test("límite por IP, contando mails distintos; con CF-Connecting-IP", { skip }, async () => {
  await limpiarLimites();
  for (let i = 0; i < 20; i++) {
    assert.equal((await pedirLink(`bot${i}@ejemplo.com`, {}, { ip: "192.0.2.7" })).status, 200);
  }
  const r = await pedirLink("bot99@ejemplo.com", {}, { ip: "192.0.2.7" });
  assert.equal(r.status, 429);
  assert.equal((await leer(r)).codigo, "limite-ip");
  assert.equal((await pedirLink("bot99@ejemplo.com", {}, { ip: "192.0.2.8" })).status, 200, "otra IP sigue pudiendo");
  await limpiarLimites();
});

test("límites configurables por .env y ventanas viejas que se borran", { skip }, async () => {
  await limpiarLimites();
  const chica = armarApp({ ...ENV, LOGIN_MAX_PER_IP: "2", LOGIN_MAX_PER_EMAIL: "1" });
  const desde = (ip: string, email: string) => pedirLink(email, {}, { ip, en: chica });
  assert.equal((await desde("192.0.2.20", "otra@ejemplo.com")).status, 200);
  assert.equal((await desde("192.0.2.21", "otra@ejemplo.com")).status, 429, "1 por mail");
  assert.equal((await desde("192.0.2.20", "a@ejemplo.com")).status, 200);
  assert.equal((await desde("192.0.2.20", "b@ejemplo.com")).status, 429, "2 por IP");
  await pool.query("insert into limites_login (clave, ventana, n) values ('ip:viejo', 1, 99)");
  await desde("192.0.2.22", "c@ejemplo.com");
  assert.equal((await pool.query("select 1 from limites_login where clave = 'ip:viejo'")).rowCount, 0);
  await limpiarLimites();
});

test("campo trampa lleno: responde igual, no manda nada ni guarda nada", { skip }, async () => {
  await limpiarLimites();
  buzon = [];
  const r = await pedirLink("yo@ejemplo.com", { web: "https://spam.example" });
  assert.equal(r.status, 200);
  assert.equal((await leer(r)).ok, true);
  assert.equal(buzon.length, 0);
  assert.equal((await pool.query("select 1 from tokens_login")).rowCount, 0);
  assert.equal((await pool.query("select 1 from limites_login")).rowCount, 0);
});

test("formulario: hace falta uno firmado por la API y cargado hace unos segundos", { skip }, async () => {
  await limpiarLimites();
  buzon = [];
  const conFormulario = async (formulario: unknown) => {
    const r = await pedir("/auth/link", { body: { email: "yo@ejemplo.com", formulario } });
    return [r.status, (await leer(r)).codigo];
  };
  assert.deepEqual(await conFormulario(undefined), [400, "formulario"]);
  assert.deepEqual(await conFormulario("123.abc"), [400, "formulario"]);
  assert.deepEqual(await conFormulario(await firmarFormulario("otro-secreto", Date.now() - 10_000)), [400, "formulario"]);
  assert.deepEqual(await conFormulario(await firmarFormulario(SECRETO, Date.now() - 13 * 3_600_000)), [400, "formulario"], "vencido");
  assert.deepEqual(await conFormulario(await firmarFormulario(SECRETO)), [400, "rapido"], "recién cargado");
  assert.deepEqual(await conFormulario(await firmarFormulario(SECRETO, Date.now() - 1_000)), [400, "rapido"]);
  assert.equal(buzon.length, 0);

  // El que da la API sirve después de los segundos que ella misma dice.
  const f = await leer(pedir("/auth/formulario"));
  assert.equal(f.segundos, 3);
  assert.equal(f.turnstile, null);
  assert.equal(await revisarFormulario(f.formulario, SECRETO, 3), "rapido");
  assert.equal(await revisarFormulario(f.formulario, SECRETO, 3, Date.now() + 3_500), "ok");
  assert.equal((await pedir("/auth/formulario")).headers.get("cache-control"), "no-store");
});

test("Turnstile: si hay claves, la API pide el token y lo verifica con siteverify", { skip }, async () => {
  await limpiarLimites();
  buzon = [];
  const consultas: { url: string; datos: URLSearchParams }[] = [];
  const falso = (async (url: string, init: RequestInit) => {
    const datos = init.body as URLSearchParams;
    consultas.push({ url, datos });
    return Response.json({ success: datos.get("response") === "token-bueno", "error-codes": [] });
  }) as unknown as typeof fetch;
  const conTurnstile = armarApp({ ...ENV, TURNSTILE_SITE_KEY: "clave-del-sitio", TURNSTILE_SECRET: "clave-secreta" }, falso);
  const opts = { en: conTurnstile, ip: "192.0.2.30" };

  assert.equal((await leer(pedir("/auth/formulario", opts))).turnstile, "clave-del-sitio");
  const sin = await pedirLink("yo@ejemplo.com", {}, opts);
  assert.equal(sin.status, 400);
  assert.equal((await leer(sin)).codigo, "turnstile");
  assert.equal(consultas.length, 0, "sin token no hace falta preguntar");
  const malo = await pedirLink("yo@ejemplo.com", { turnstile: "token-malo" }, opts);
  assert.equal(malo.status, 400);
  assert.equal(buzon.length, 0);
  const bueno = await pedirLink("yo@ejemplo.com", { turnstile: "token-bueno" }, opts);
  assert.equal(bueno.status, 200);
  assert.equal(buzon.length, 1);
  assert.equal(consultas.at(-1)!.url, SITEVERIFY);
  assert.equal(consultas.at(-1)!.datos.get("secret"), "clave-secreta");
  assert.equal(consultas.at(-1)!.datos.get("remoteip"), "192.0.2.30");

  // Si Cloudflare no responde, no pasa.
  const caido = armarApp({ ...ENV, TURNSTILE_SITE_KEY: "k", TURNSTILE_SECRET: "s" }, (async () => {
    throw new Error("sin red");
  }) as unknown as typeof fetch);
  assert.equal((await pedirLink("yo@ejemplo.com", { turnstile: "token-bueno" }, { en: caido })).status, 400);

  // Con una sola de las dos claves, Turnstile queda apagado.
  const media = armarApp({ ...ENV, TURNSTILE_SITE_KEY: "k" });
  assert.equal((await leer(pedir("/auth/formulario", { en: media }))).turnstile, null);
  assert.equal((await pedirLink("yo@ejemplo.com", {}, { en: media })).status, 200);
  await limpiarLimites();
});

test("al entrar, los otros links pendientes de ese mail dejan de servir", { skip }, async () => {
  await limpiarLimites();
  buzon = [];
  await pedirLink("yo@ejemplo.com");
  await pedirLink("yo@ejemplo.com");
  const [primero, segundo] = buzon.map(tokenDelMail);
  assert.equal((await pedir("/auth/verificar", { body: { token: segundo } })).status, 200);
  assert.equal((await pedir("/auth/verificar", { body: { token: primero } })).status, 400);
});

test("si el mailer falla, la respuesta es la misma", { skip }, async () => {
  await limpiarLimites();
  const roto = crearApp({
    db,
    mailer: { enviar: async () => { throw new Error("resend caído"); } },
    config: leerConfig(ENV),
    log: () => {},
    segundoPlano: (_c, tarea) => void pendientes.push(tarea),
  });
  const r = await pedirLink("yo@ejemplo.com", {}, { en: roto });
  assert.equal(r.status, 200);
  await limpiarLimites();
});

test("sin sesión no se ve ni se guarda progreso", { skip }, async () => {
  assert.equal((await pedir("/yo")).status, 401);
  assert.equal((await pedir("/progreso?carrera=ciberseguridad&clase=intro-seguridad/01")).status, 401);
  assert.equal((await pedir("/pasos", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "previa", version: "0.1.0" } })).status, 401);
  assert.equal((await pedir("/yo", { cookie: "inventada" })).status, 401);
});

test("CSRF: rechaza otro origen y cuerpos que no son JSON", { skip }, async () => {
  const cookie = await entrar("yo@ejemplo.com");
  const r = await pedir("/pasos", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "previa", version: "0.1.0" }, cookie, origen: "https://malo.example" });
  assert.equal(r.status, 403);
  const r2 = await app.request("/api/pasos", {
    method: "POST",
    headers: { cookie: `${COOKIE}=${cookie}`, "content-type": "text/plain", origin: SITIO },
    body: "{}",
  });
  assert.equal(r2.status, 415);
  assert.equal((await pedir("/cuenta", { metodo: "DELETE", cookie, origen: "https://malo.example" })).status, 403);
});

test("progreso: pasos, entregas y autoevaluaciones de una clase", { skip }, async () => {
  const cookie = await entrar("yo@ejemplo.com");
  const carrera = "ciberseguridad";
  const clase = "intro-seguridad/01";
  const v = "0.1.0";
  assert.equal((await pedir("/pasos", { body: { carrera, clase, paso: "previa", version: v }, cookie })).status, 200);
  assert.equal((await pedir("/pasos", { body: { carrera, clase, paso: "previa", version: v }, cookie })).status, 200, "repetir no falla");
  assert.equal((await pedir("/entregas", { body: { carrera, clase, paso: "previa", version: v, contenido: "primera" }, cookie })).status, 200);
  assert.equal((await pedir("/entregas", { body: { carrera, clase, paso: "previa", version: v, contenido: "corregida" }, cookie })).status, 200);
  assert.equal(
    (await pedir("/autoevaluaciones", { body: { carrera, clase, pregunta: "cbu-factura", version: v, respuesta: "1", correcta: true }, cookie })).status,
    200,
  );
  assert.equal(
    (await pedir("/autoevaluaciones", { body: { carrera, clase, pregunta: "llave-maestra", version: v, respuesta: "texto", correcta: null }, cookie })).status,
    200,
  );

  const p = await leer(pedir(`/progreso?carrera=${carrera}&clase=${clase}`, { cookie }));
  assert.deepEqual(p.pasos.map((x: { paso: string }) => x.paso), ["previa"]);
  assert.equal(p.entregas.length, 1);
  assert.equal(p.entregas[0].contenido, "corregida", "devuelve la última versión");
  assert.equal(p.autoevaluaciones.length, 2);

  const resumen = await leer(pedir("/progreso", { cookie }));
  assert.deepEqual(resumen.clases.map((x: { carrera: string; clase: string; pasos: number }) => [x.carrera, x.clase, x.pasos]), [[carrera, clase, 1]]);

  // Otro alumno no ve nada de esto.
  const otra = await entrar("otra@ejemplo.com");
  const p2 = await leer(pedir(`/progreso?carrera=${carrera}&clase=${clase}`, { cookie: otra }));
  assert.equal(p2.pasos.length + p2.entregas.length + p2.autoevaluaciones.length, 0);
});

test("dos carreras con el mismo id de materia no mezclan el progreso", { skip }, async () => {
  const cookie = await entrar("yo@ejemplo.com");
  const clase = "programacion/01";
  const v = "0.1.0";
  for (const carrera of ["una", "otra"]) {
    assert.equal((await pedir("/pasos", { body: { carrera, clase, paso: "previa", version: v }, cookie })).status, 200);
    assert.equal((await pedir("/entregas", { body: { carrera, clase, paso: "previa", version: v, contenido: `entrega de ${carrera}` }, cookie })).status, 200);
    assert.equal(
      (await pedir("/autoevaluaciones", { body: { carrera, clase, pregunta: "p1", version: v, respuesta: carrera, correcta: carrera === "una" }, cookie })).status,
      200,
    );
  }
  await pedir("/pasos", { body: { carrera: "una", clase, paso: "lectura", version: v }, cookie });

  const una = await leer(pedir(`/progreso?carrera=una&clase=${clase}`, { cookie }));
  const otra = await leer(pedir(`/progreso?carrera=otra&clase=${clase}`, { cookie }));
  assert.deepEqual(una.pasos.map((x: { paso: string }) => x.paso).sort(), ["lectura", "previa"]);
  assert.deepEqual(otra.pasos.map((x: { paso: string }) => x.paso), ["previa"]);
  assert.deepEqual([una.entregas[0].contenido, otra.entregas[0].contenido], ["entrega de una", "entrega de otra"]);
  assert.deepEqual([una.autoevaluaciones[0].correcta, otra.autoevaluaciones[0].correcta], [true, false]);

  const resumenUna = await leer(pedir("/progreso?carrera=una", { cookie }));
  assert.deepEqual(resumenUna.clases.map((x: { carrera: string; clase: string; pasos: number }) => [x.carrera, x.clase, x.pasos]), [["una", clase, 2]]);
  const todas = await leer(pedir("/progreso", { cookie }));
  assert.ok(todas.clases.some((x: { carrera: string; clase: string }) => x.carrera === "otra" && x.clase === clase));

  const ex = await leer(pedir("/exportar", { cookie }));
  assert.deepEqual(new Set(ex.pasos.filter((p: { clase: string }) => p.clase === clase).map((p: { carrera: string }) => p.carrera)), new Set(["una", "otra"]));

  assert.equal((await pedir(`/progreso?clase=${clase}`, { cookie })).status, 400, "el detalle de una clase pide la carrera");
  assert.equal((await pedir(`/progreso?carrera=../x&clase=${clase}`, { cookie })).status, 400);
});

test("la evaluación de una materia guarda su autoevaluación, sin pasos ni entregas y sin contar en el resumen", { skip }, async () => {
  const cookie = await entrar("yo@ejemplo.com");
  const carrera = "base";
  const clase = "pensamiento-critico/evaluacion";
  const v = "0.1.0";
  const respuesta = JSON.stringify({ puntaje: 17, total: 20, aprueba: 16, aprobado: true });
  assert.equal((await pedir("/autoevaluaciones", { body: { carrera, clase, pregunta: "verdadero-falso", version: v, respuesta, correcta: true }, cookie })).status, 200);
  const otro = JSON.stringify({ puntaje: 9, total: 20, aprueba: 16, aprobado: false });
  assert.equal((await pedir("/autoevaluaciones", { body: { carrera, clase, pregunta: "verdadero-falso", version: v, respuesta: otro, correcta: false }, cookie })).status, 200);
  const p = await leer(pedir(`/progreso?carrera=${carrera}&clase=${clase}`, { cookie }));
  assert.equal(p.autoevaluaciones.length, 1, "queda el último intento");
  assert.equal(p.autoevaluaciones[0].respuesta, otro);
  assert.equal(p.autoevaluaciones[0].correcta, false);
  assert.equal((await pedir("/pasos", { body: { carrera, clase, paso: "previa", version: v }, cookie })).status, 400, "no es una clase: no tiene pasos");
  assert.equal((await pedir("/entregas", { body: { carrera, clase, paso: "previa", version: v, contenido: "x" }, cookie })).status, 400);
  const resumen = await leer(pedir("/progreso", { cookie }));
  assert.ok(!resumen.clases.some((x: { clase: string }) => x.clase === clase), "no cuenta en el avance");
  assert.equal((await pedir("/autoevaluaciones", { body: { carrera, clase: "pensamiento-critico/otra", pregunta: "verdadero-falso", version: v, respuesta, correcta: true }, cookie })).status, 400);
});

test("fusionar: el avance del navegador se suma a la cuenta sin pisar nada, y repetirlo no cambia nada", { skip }, async () => {
  const cookie = await entrar("otra@ejemplo.com");
  const v = "0.2.0";
  // La cuenta ya tiene algo de esta clase: un paso, una entrega y una respuesta.
  await pedir("/pasos", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/02", paso: "previa", version: "0.1.0" }, cookie });
  await pedir("/entregas", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/02", paso: "previa", version: "0.1.0", contenido: "de la cuenta" }, cookie });
  await pedir("/autoevaluaciones", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/02", pregunta: "p1", version: "0.1.0", respuesta: "0", correcta: false }, cookie });

  const local = {
    clases: [
      {
        carrera: "ciberseguridad",
        clase: "intro-seguridad/02",
        version: v,
        completos: ["previa", "lectura", "lectura"],
        entregas: { previa: "del navegador", practica: "mi práctica" },
        autoev: { p1: { respuesta: "2", correcta: true }, p2: { respuesta: "abierta", correcta: null } },
      },
      // Una materia común: se guarda con el id de la base.
      { carrera: "base", clase: "logica/01", version: v, completos: ["previa"], entregas: {}, autoev: {} },
      // Lo que no tiene forma se saltea, sin perder lo demás.
      { carrera: "../x", clase: "logica/01", version: v, completos: ["previa"] },
      { carrera: "base", clase: "logica/02", version: v, completos: ["Paso Raro!", "previa"], entregas: { practica: "  " } },
    ],
  };
  const r = await leer(pedir("/progreso/fusionar", { body: local, cookie }));
  assert.deepEqual(r.agregados, { pasos: 3, fechas: 0, entregas: 1, autoevaluaciones: 1, intentos: 0, desafios: 0, respuestasVf: 0 });
  assert.equal(r.ignorados, 3);

  const p = await leer(pedir("/progreso?carrera=ciberseguridad&clase=intro-seguridad/02", { cookie }));
  assert.deepEqual(p.pasos.map((x: { paso: string }) => x.paso).sort(), ["lectura", "previa"]);
  const entregas = Object.fromEntries(p.entregas.map((e: { paso: string; contenido: string }) => [e.paso, e.contenido]));
  assert.deepEqual(entregas, { previa: "de la cuenta", practica: "mi práctica" }, "la entrega de la cuenta no se pisa");
  const respuestas = Object.fromEntries(p.autoevaluaciones.map((a: { pregunta: string; respuesta: string }) => [a.pregunta, a.respuesta]));
  assert.deepEqual(respuestas, { p1: "0", p2: "abierta" }, "la respuesta de la cuenta no se pisa");
  const previa = p.pasos.find((x: { paso: string }) => x.paso === "previa");
  assert.equal(previa.version, "0.1.0", "el paso que ya estaba queda como estaba");

  const resumen = await leer(pedir("/progreso", { cookie }));
  assert.ok(resumen.clases.some((x: { carrera: string; clase: string }) => x.carrera === "base" && x.clase === "logica/01"));

  // Otra vez lo mismo: no agrega nada ni duplica entregas.
  const r2 = await leer(pedir("/progreso/fusionar", { body: local, cookie }));
  assert.deepEqual(r2.agregados, { pasos: 0, fechas: 0, entregas: 0, autoevaluaciones: 0, intentos: 0, desafios: 0, respuestasVf: 0 });
  const { rows } = await pool.query(
    "select count(*)::int as n from entregas e join alumnos a on a.id = e.alumno_id where a.huella = $1 and e.clase = 'intro-seguridad/02'",
    [await huella("otra@ejemplo.com")],
  );
  assert.equal(rows[0].n, 2);

  assert.deepEqual((await leer(pedir("/progreso/fusionar", { body: { clases: [] }, cookie }))).agregados, { pasos: 0, fechas: 0, entregas: 0, autoevaluaciones: 0, intentos: 0, desafios: 0, respuestasVf: 0 });
  assert.equal((await pedir("/progreso/fusionar", { body: { clases: "no" }, cookie })).status, 400);
  assert.equal((await pedir("/progreso/fusionar", { body: local })).status, 401);
  assert.equal((await pedir("/progreso/fusionar", { body: local, cookie, origen: "https://malo.example" })).status, 403);
});

test("fechas de los pasos: la fusión conserva las del navegador, no inventa las que faltan y la tira de actividad las lee", { skip }, async () => {
  const email = "fechas@ejemplo.com";
  const cookie = await entrar(email, armarApp({ ...ENV, ALLOWED_EMAILS: email }));
  const cerca = (a: string | null, b: string) => assert.ok(a && Math.abs(Date.parse(a) - Date.parse(b)) < 5_000, `${a} no es ${b}`);
  const v = "0.2.0";
  const carrera = "ciberseguridad", clase = "intro-seguridad/03";
  const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
  const fechaDe = async (paso: string) =>
    (await leer(pedir(`/progreso?carrera=${carrera}&clase=${clase}`, { cookie }))).pasos.find((x: { paso: string }) => x.paso === paso)?.completado;

  // Un paso completado ahora con la cuenta: la fecha es la de ahora.
  const antes = Date.now();
  assert.equal((await pedir("/pasos", { body: { carrera, clase, paso: "previa", version: v }, cookie })).status, 200);
  const ahora = Date.parse(await fechaDe("previa"));
  assert.ok(ahora >= antes - 5_000 && ahora <= Date.now() + 5_000);
  // Repetirlo conserva la primera fecha.
  await pedir("/pasos", { body: { carrera, clase, paso: "previa", version: v, completado: hace(3) }, cookie });
  assert.equal(Date.parse(await fechaDe("previa")), ahora, "un paso que ya estaba conserva su fecha");

  // Un paso del navegador con su fecha, y uno viejo sin fecha.
  assert.equal((await pedir("/pasos", { body: { carrera, clase, paso: "lectura", version: v, completado: hace(10) }, cookie })).status, 200);
  cerca(await fechaDe("lectura"), hace(10));
  assert.equal((await pedir("/pasos", { body: { carrera, clase, paso: "practica", version: v, completado: null }, cookie })).status, 200);
  assert.equal(await fechaDe("practica"), null, "sin fecha conocida no se inventa una");
  for (const mala of ["ayer", "1999-01-01T00:00:00Z", hace(-3), 12]) {
    assert.equal((await pedir("/pasos", { body: { carrera, clase, paso: "otro", version: v, completado: mala }, cookie })).status, 400, `fecha ${mala}`);
  }

  // La fusión: lleva la fecha de cada paso; sin fecha entra sin fecha; completa la de un paso que no la tenía.
  const r = await leer(
    pedir("/progreso/fusionar", {
      body: {
        clases: [
          {
            carrera,
            clase,
            version: v,
            completos: ["previa", "practica", "error", "informe", "cierre"],
            fechas: { previa: hace(30), practica: hace(5), error: hace(2), informe: "cualquier cosa" },
            entregas: {},
            autoev: {},
          },
        ],
      },
      cookie,
    }),
  );
  assert.deepEqual(r.agregados, { pasos: 3, fechas: 1, entregas: 0, autoevaluaciones: 0, intentos: 0, desafios: 0, respuestasVf: 0 });
  assert.equal(r.ignorados, 1, "la fecha que no sirve se cuenta, pero el paso entra");
  assert.equal(Date.parse(await fechaDe("previa")), ahora, "la fusión no pisa una fecha que la cuenta ya tenía");
  cerca(await fechaDe("practica"), hace(5));
  cerca(await fechaDe("error"), hace(2));
  assert.equal(await fechaDe("informe"), null);
  assert.equal(await fechaDe("cierre"), null);
  // Repetirla no cambia nada.
  const r2 = await leer(pedir("/progreso/fusionar", { body: { clases: [{ carrera, clase, version: v, completos: ["practica"], fechas: { practica: hace(1) } }] }, cookie }));
  assert.deepEqual(r2.agregados, { pasos: 0, fechas: 0, entregas: 0, autoevaluaciones: 0, intentos: 0, desafios: 0, respuestasVf: 0 });

  // La tira de actividad: las fechas conocidas, y cuántos pasos no tienen.
  const act = await leer(pedir("/progreso/actividad", { cookie }));
  assert.equal(act.fechas.length, 4, "previa, lectura, practica y error");
  assert.equal(act.sinFecha, 2, "informe y cierre");
  assert.ok(act.fechas.every((f: string) => Number.isFinite(Date.parse(f))));
  assert.deepEqual([...act.fechas].sort(), act.fechas, "en orden");
  assert.equal((await pedir("/progreso/actividad")).status, 401);
});

test("intentos de la lista: se guardan por intento, no se duplican, y Mi avance lee el verdadero o falso aprobado y los intentos", { skip }, async () => {
  const email = "intentos@ejemplo.com";
  const cookie = await entrar(email, armarApp({ ...ENV, ALLOWED_EMAILS: email }));
  const dia = 86_400_000;
  const anteayer = new Date(Date.now() - 2 * dia).toISOString();
  const ayer = new Date(Date.now() - dia).toISOString();
  const intento = {
    carrera: "base",
    materia: "pensamiento-critico",
    version: "0.3.0",
    id: "a1b2c3d4-0001",
    caso: "A",
    fecha: anteayer,
    casillas: { "0": "La conclusión es volver a la empresa anterior.", "3": "" },
    confianza: [4, 3, null, 5, 2],
  };
  assert.deepEqual(await leer(pedir("/intentos", { body: intento, cookie })), { ok: true, nuevo: true });
  assert.deepEqual(await leer(pedir("/intentos", { body: intento, cookie })), { ok: true, nuevo: false }, "el mismo id no se duplica");
  assert.equal((await pedir("/intentos", { body: { ...intento, id: "a1b2c3d4-0002", caso: "A2", fecha: ayer }, cookie })).status, 200);

  // Lo que no tiene forma no se guarda.
  const malos = [
    { ...intento, id: "corto" },
    { ...intento, caso: "A 2" },
    { ...intento, fecha: "ayer" },
    { ...intento, fecha: "2020-01-01T00:00:00Z" },
    { ...intento, casillas: { uno: "x" } },
    { ...intento, casillas: { "1": "x".repeat(2_001) } },
    { ...intento, confianza: [6] },
    { ...intento, materia: "../x" },
    { ...intento, version: "uno" },
  ];
  for (const b of malos) assert.equal((await pedir("/intentos", { body: b, cookie })).status, 400, JSON.stringify(b));
  assert.equal((await pedir("/intentos", { body: intento })).status, 401);

  // El verdadero o falso: aprobó una vez y después reprobó. El último aprobado queda.
  const clase = "pensamiento-critico/evaluacion";
  await pedir("/autoevaluaciones", { body: { carrera: "base", clase, pregunta: "verdadero-falso-aprobado", version: "0.3.0", respuesta: "{}", correcta: true }, cookie });
  await pedir("/autoevaluaciones", { body: { carrera: "base", clase, pregunta: "verdadero-falso", version: "0.3.0", respuesta: "{}", correcta: false }, cookie });
  await pedir("/autoevaluaciones", { body: { carrera: "base", clase: "logica/evaluacion", pregunta: "verdadero-falso", version: "0.3.0", respuesta: "{}", correcta: false }, cookie });

  const ev = await leer(pedir("/evaluaciones", { cookie }));
  assert.deepEqual(ev.verdaderoFalso, [{ carrera: "base", materia: "pensamiento-critico" }]);
  assert.deepEqual(
    ev.intentos.map((i: { caso: string; fecha: string }) => [i.caso, i.fecha]),
    [
      ["A", anteayer],
      ["A2", ayer],
    ],
  );
  assert.deepEqual(ev.intentos[0].casillas, intento.casillas);
  assert.deepEqual(ev.intentos[0].confianza, intento.confianza);
  assert.equal((await pedir("/evaluaciones")).status, 401);

  // Al entrar, los intentos y el verdadero o falso del navegador se suman sin pisar ni duplicar.
  const local = {
    clases: [
      { carrera: "base", clase: "logica/evaluacion", version: "0.3.0", completos: ["previa"], autoev: { "verdadero-falso-aprobado": { respuesta: "{}", correcta: true }, otra: { respuesta: "x", correcta: true } } },
    ],
    intentos: [intento, { ...intento, id: "b1b2c3d4-0003", caso: "B" }, { ...intento, id: "x" }],
  };
  const r = await leer(pedir("/progreso/fusionar", { body: local, cookie }));
  assert.deepEqual(r.agregados, { pasos: 0, fechas: 0, entregas: 0, autoevaluaciones: 1, intentos: 1, desafios: 0, respuestasVf: 0 });
  assert.equal(r.ignorados, 3, "el paso de la evaluación, la pregunta que no es del verdadero o falso y el intento sin forma");
  const ev2 = await leer(pedir("/evaluaciones", { cookie }));
  assert.deepEqual(ev2.verdaderoFalso.map((x: { materia: string }) => x.materia), ["logica", "pensamiento-critico"]);
  assert.equal(ev2.intentos.length, 3);
  assert.deepEqual((await leer(pedir("/progreso/fusionar", { body: local, cookie }))).agregados.intentos, 0);
  assert.equal((await pedir("/progreso/fusionar", { body: { clases: [], intentos: "no" }, cookie })).status, 400);

  // Se exportan, y al borrar la cuenta se borran.
  const datos = await leer(pedir("/exportar", { cookie }));
  assert.equal(datos.intentos.length, 3);
  assert.equal((await pedir("/cuenta", { metodo: "DELETE", cookie })).status, 200);
  const { rows } = await pool.query("select count(*)::int as n from intentos_lista where materia = 'pensamiento-critico' and id like 'a1b2c3d4-%'");
  assert.equal(rows[0].n, 0);
});

test("pruebas de los desafíos: marcar, volver a marcar, desmarcar, fusionar sin pisar, y Mi avance las lee", { skip }, async () => {
  const email = "desafios@ejemplo.com";
  const cookie = await entrar(email, armarApp({ ...ENV, ALLOWED_EMAILS: email }));
  const ayer = new Date(Date.now() - 86_400_000).toISOString();
  const hoy = new Date().toISOString();
  const prueba = { carrera: "ciberseguridad", materia: "intro-seguridad", version: "0.1.0", desafio: 1, fecha: ayer, salida: "ok 1 - cuenta\nok 2 - mayor" };
  assert.deepEqual(await leer(pedir("/desafios", { body: prueba, cookie })), { ok: true });
  // Marcarlo de nuevo cambia la fecha y la salida; la salida es opcional.
  assert.equal((await pedir("/desafios", { body: { ...prueba, fecha: hoy, salida: "otra salida" }, cookie })).status, 200);
  const { salida: _, ...sinSalida } = prueba;
  assert.equal((await pedir("/desafios", { body: { ...sinSalida, desafio: 2 }, cookie })).status, 200);

  const malos = [
    { ...prueba, desafio: 0 },
    { ...prueba, desafio: 100 },
    { ...prueba, desafio: "1" },
    { ...prueba, desafio: 1.5 },
    { ...prueba, fecha: "ayer" },
    { ...prueba, salida: 3 },
    { ...prueba, salida: "x".repeat(20_001) },
    { ...prueba, materia: "../x" },
    { ...prueba, carrera: "Otra Carrera" },
    { ...prueba, version: "uno" },
  ];
  for (const b of malos) assert.equal((await pedir("/desafios", { body: b, cookie })).status, 400, JSON.stringify(b));
  assert.equal((await pedir("/desafios", { body: prueba })).status, 401);

  let ev = await leer(pedir("/evaluaciones", { cookie }));
  assert.deepEqual(
    ev.desafios.map((d: { materia: string; desafio: number; fecha: string; salida: string }) => [d.materia, d.desafio, d.fecha, d.salida]),
    [
      ["intro-seguridad", 1, hoy, "otra salida"],
      ["intro-seguridad", 2, ev.desafios[1].fecha, ""],
    ],
  );

  // Desmarcar.
  assert.equal((await pedir("/desafios?carrera=ciberseguridad&materia=intro-seguridad&desafio=2", { metodo: "DELETE", cookie })).status, 200);
  assert.equal((await pedir("/desafios?carrera=ciberseguridad&materia=intro-seguridad&desafio=x", { metodo: "DELETE", cookie })).status, 400);
  assert.equal((await pedir("/desafios?carrera=ciberseguridad&materia=intro-seguridad&desafio=1", { metodo: "DELETE", origen: "http://otro.test", cookie })).status, 403);
  ev = await leer(pedir("/evaluaciones", { cookie }));
  assert.deepEqual(ev.desafios.map((d: { desafio: number }) => d.desafio), [1]);

  // Al entrar, lo del navegador se suma sin pisar lo que la cuenta ya tiene.
  const local = { clases: [], desafios: [{ ...prueba, salida: "del navegador" }, { ...prueba, desafio: 3 }, { ...prueba, desafio: 3 }, { ...prueba, desafio: -1 }] };
  const r = await leer(pedir("/progreso/fusionar", { body: local, cookie }));
  assert.equal(r.agregados.desafios, 1);
  assert.equal(r.ignorados, 1, "el desafío sin forma");
  ev = await leer(pedir("/evaluaciones", { cookie }));
  assert.deepEqual(ev.desafios.map((d: { desafio: number; salida: string }) => [d.desafio, d.salida]), [
    [1, "otra salida"],
    [3, prueba.salida],
  ]);
  assert.equal((await leer(pedir("/progreso/fusionar", { body: local, cookie }))).agregados.desafios, 0, "repetirlo no agrega nada");
  assert.equal((await pedir("/progreso/fusionar", { body: { clases: [], desafios: "no" }, cookie })).status, 400);

  // Se exportan, y al borrar la cuenta se borran.
  assert.equal((await leer(pedir("/exportar", { cookie }))).desafios.length, 2);
  assert.equal((await pedir("/cuenta", { metodo: "DELETE", cookie })).status, 200);
  const { rows } = await pool.query("select count(*)::int as n from pruebas_desafios where materia = 'intro-seguridad'");
  assert.equal(rows[0].n, 0);
});

test("respuestas del verdadero o falso: se guardan sin duplicar, fusionan, Mi avance las lee y se exportan", { skip }, async () => {
  const email = "repaso@ejemplo.com";
  const cookie = await entrar(email, armarApp({ ...ENV, ALLOWED_EMAILS: email }));
  const ayer = new Date(Date.now() - 86_400_000).toISOString();
  const intento = { carrera: "ejemplo", materia: "contar", version: "0.1.0", id: "r1b2c3d4-0001", fecha: ayer, respuestas: { "vf-a-01": "bien", "vf-a-02": "mal", "vf-b-01": "no-se" } };
  assert.deepEqual(await leer(pedir("/respuestas-vf", { body: intento, cookie })), { ok: true, nuevo: true });
  assert.deepEqual(await leer(pedir("/respuestas-vf", { body: intento, cookie })), { ok: true, nuevo: false }, "el mismo id no se duplica");
  const repaso = { ...intento, id: "r1b2c3d4-0002", fecha: new Date().toISOString(), repaso: true, respuestas: { "vf-a-03": "bien" } };
  assert.equal((await pedir("/respuestas-vf", { body: repaso, cookie })).status, 200);

  const malos = [
    { ...intento, id: "corto" },
    { ...intento, respuestas: {} },
    { ...intento, respuestas: { "vf-a-01": "quizás" } },
    { ...intento, respuestas: { "VF A": "bien" } },
    { ...intento, respuestas: ["bien"] },
    { ...intento, repaso: "sí" },
    { ...intento, fecha: "ayer" },
    { ...intento, materia: "../x" },
    { ...intento, respuestas: Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`vf-a-${i}`, "bien"])) },
  ];
  for (const b of malos) assert.equal((await pedir("/respuestas-vf", { body: b, cookie })).status, 400, JSON.stringify(b).slice(0, 80));
  assert.equal((await pedir("/respuestas-vf", { body: intento })).status, 401);

  const ev = await leer(pedir("/evaluaciones", { cookie }));
  assert.deepEqual(
    ev.respuestasVf.map((r: { id: string; repaso: boolean; respuestas: object }) => [r.id, r.repaso, r.respuestas]),
    [
      [intento.id, false, intento.respuestas],
      [repaso.id, true, repaso.respuestas],
    ],
  );
  assert.equal(ev.respuestasVf[0].fecha, ayer);

  // Las del navegador se suman al entrar, sin duplicar.
  const local = { clases: [], respuestasVf: [intento, { ...intento, id: "r1b2c3d4-0003" }, { ...intento, id: "x" }] };
  const r = await leer(pedir("/progreso/fusionar", { body: local, cookie }));
  assert.equal(r.agregados.respuestasVf, 1);
  assert.equal(r.ignorados, 1);
  assert.equal((await leer(pedir("/progreso/fusionar", { body: local, cookie }))).agregados.respuestasVf, 0, "repetirlo no agrega nada");
  assert.equal((await pedir("/progreso/fusionar", { body: { clases: [], respuestasVf: "no" }, cookie })).status, 400);

  assert.equal((await leer(pedir("/exportar", { cookie }))).respuestasVf.length, 3);
  assert.equal((await pedir("/cuenta", { metodo: "DELETE", cookie })).status, 200);
  const { rows } = await pool.query("select count(*)::int as n from respuestas_vf where id like 'r1b2c3d4-%'");
  assert.equal(rows[0].n, 0);
});

test("valida lo que recibe", { skip }, async () => {
  const cookie = await entrar("yo@ejemplo.com");
  const malos = [
    { carrera: "ciberseguridad", clase: "../etc", paso: "previa", version: "0.1.0" },
    { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "Paso Raro!", version: "0.1.0" },
    { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "previa", version: "uno" },
    { clase: "intro-seguridad/01", paso: "previa", version: "0.1.0" },
    { carrera: "Otra Carrera", clase: "intro-seguridad/01", paso: "previa", version: "0.1.0" },
  ];
  for (const b of malos) assert.equal((await pedir("/pasos", { body: b, cookie })).status, 400);
  const grande = "x".repeat(50_001);
  assert.equal(
    (await pedir("/entregas", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "entrega", version: "0.1.0", contenido: grande }, cookie })).status,
    413,
  );
  assert.equal((await pedirLink("no-es-un-mail")).status, 400);
});

test("exportar y borrar la cuenta", { skip }, async () => {
  const cookie = await entrar("otra@ejemplo.com");
  await pedir("/entregas", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "entrega", version: "0.1.0", contenido: "mi informe" }, cookie });
  const ex = await pedir("/exportar", { cookie });
  assert.equal(ex.status, 200);
  assert.match(ex.headers.get("content-disposition") ?? "", /attachment/);
  const datos = await leer(ex);
  assert.match(datos.alumno.nombre, RE_NOMBRE);
  assert.ok(!JSON.stringify(datos).includes("otra@ejemplo.com"), "el export no tiene el mail: la base no lo tiene");
  assert.ok(datos.entregas.some((e: { contenido: string }) => e.contenido === "mi informe"));

  assert.equal((await pedir("/cuenta", { metodo: "DELETE", cookie })).status, 200);
  assert.equal((await pedir("/yo", { cookie })).status, 401);
  const { rows } = await pool.query("select count(*)::int as n from entregas e join alumnos a on a.id = e.alumno_id where a.huella = $1", [await huella("otra@ejemplo.com")]);
  assert.equal(rows[0].n, 0);
  assert.equal((await pool.query("select 1 from alumnos where huella = $1", [await huella("otra@ejemplo.com")])).rowCount, 0);
});

test("salir cierra la sesión", { skip }, async () => {
  const cookie = await entrar("yo@ejemplo.com");
  assert.equal((await pedir("/auth/salir", { body: {}, cookie })).status, 200);
  assert.equal((await pedir("/yo", { cookie })).status, 401);
});

/** Cuántas filas de cada tabla de la base tienen el texto adentro, en cualquier columna. */
async function tablasCon(texto: string): Promise<Record<string, number>> {
  const { rows: tablas } = await pool.query<{ t: string }>(
    "select table_name as t from information_schema.tables where table_schema = current_schema() and table_type = 'BASE TABLE' order by 1",
  );
  assert.ok(tablas.some((x) => x.t === "alumnos") && tablas.some((x) => x.t === "tokens_login"), "mira las tablas de la API");
  const con: Record<string, number> = {};
  for (const { t } of tablas) {
    const { rows } = await pool.query(`select count(*)::int as n from "${t}" x where position(lower($1) in lower(x::text)) > 0`, [texto]);
    if (rows[0].n) con[t] = rows[0].n;
  }
  return con;
}

test("ninguna tabla tiene el mail en claro después de registrarse, entrar y usar la cuenta, y los logs tampoco", { skip }, async () => {
  const email = "Privada.Persona@Ejemplo.org";
  const log: string[] = [];
  const conLog = crearApp({
    db,
    // El mailer de desarrollo, que escribe el mail en el log: tampoco tiene que escribir la dirección.
    mailer: mailerLog((s) => {
      log.push(s);
      buzon.push({ para: "", asunto: "", texto: s, html: "" });
    }),
    config: leerConfig({ ...ENV, ALLOWED_EMAILS: "privada.persona@ejemplo.org" }),
    log: (s) => log.push(s),
    segundoPlano: (_c, tarea) => void pendientes.push(tarea),
  });
  // Primera vez (registrarse) y otra más (entrar), con el mail escrito distinto: es la misma cuenta.
  const cookie = await entrar(email, conLog);
  const { nombre } = await leer(pedir("/yo", { cookie, en: conLog }));
  await pedir("/pasos", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "previa", version: "0.1.0" }, cookie, en: conLog });
  await pedir("/entregas", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "previa", version: "0.1.0", contenido: "algo" }, cookie, en: conLog });
  const otra = await entrar("  privada.persona@ejemplo.ORG ", conLog);
  assert.equal((await leer(pedir("/yo", { cookie: otra, en: conLog }))).nombre, nombre, "mismo mail, misma cuenta");
  // Un pedido de link más, que queda pendiente en tokens_login y en los contadores.
  await pedirLink(email, {}, { en: conLog });
  assert.ok(log.some((l) => l.includes("/entrar/?token=")), "el log de desarrollo tiene el link");

  for (const texto of [email, "privada.persona", "persona@ejemplo"]) {
    assert.deepEqual(await tablasCon(texto), {}, `ninguna tabla tiene «${texto}»`);
    assert.ok(!log.some((l) => l.toLowerCase().includes(texto.toLowerCase())), `ningún log tiene «${texto}»`);
  }
  // Lo que sí queda: la huella, en la cuenta y en el link pendiente.
  const h = await huella(email);
  assert.equal((await pool.query("select 1 from alumnos where huella = $1", [h])).rowCount, 1);
  assert.ok((await pool.query("select 1 from tokens_login where huella = $1", [h])).rowCount! >= 1);
  assert.equal((await pool.query("select 1 from limites_login where clave = $1", [`mail:${h}`])).rowCount, 1);
});

test("el link va al mail que se escribió, y una cuenta nueva recibe un nombre generado y único", { skip }, async () => {
  const conTodos = armarApp({ ...ENV, ALLOWED_EMAILS: "" });
  buzon = [];
  await limpiarLimites();
  await pedirLink(" Nueva@Ejemplo.com", {}, { en: conTodos });
  assert.deepEqual(buzon.map((m) => m.para), ["nueva@ejemplo.com"]);
  const nombres = new Set<string>();
  for (const m of ["n1@ejemplo.com", "n2@ejemplo.com", "n3@ejemplo.com"]) {
    const n = (await leer(pedir("/yo", { cookie: await entrar(m, conTodos), en: conTodos }))).nombre;
    assert.match(n, RE_NOMBRE);
    nombres.add(n);
  }
  assert.equal(nombres.size, 3);
});

test("si el nombre al azar ya es de otra cuenta, la cuenta nueva recibe otro", { skip }, async () => {
  // Se ocupan todas las combinaciones sin número: la cuenta nueva tiene que salir con número.
  const { SERES, COSAS } = await import("../src/nombres.ts");
  await pool.query(
    `insert into alumnos (huella, nombre) select 'relleno-' || s || '-' || c, s || '-' || c from unnest($1::text[]) s, unnest($2::text[]) c on conflict do nothing`,
    [SERES, COSAS],
  );
  try {
    const conTodos = armarApp({ ...ENV, ALLOWED_EMAILS: "" });
    const n = (await leer(pedir("/yo", { cookie: await entrar("con-numero@ejemplo.com", conTodos), en: conTodos }))).nombre;
    assert.match(n, /^[a-z]+-[a-z]+-[0-9]{2,3}$/);
  } finally {
    await pool.query("delete from alumnos where huella like 'relleno-%'");
  }
});

test("otro nombre al azar: cambia el nombre, no la cuenta", { skip }, async () => {
  const cookie = await entrar("yo@ejemplo.com");
  const antes = (await leer(pedir("/yo", { cookie }))).nombre;
  const r = await pedir("/nombre", { body: {}, cookie });
  assert.equal(r.status, 200);
  const { nombre } = await leer(r);
  assert.match(nombre, RE_NOMBRE);
  assert.notEqual(nombre, antes);
  assert.equal((await leer(pedir("/yo", { cookie }))).nombre, nombre);
  assert.equal((await pedir("/nombre", { body: {} })).status, 401);
  assert.equal((await pedir("/nombre", { body: {}, cookie, origen: "https://malo.example" })).status, 403);
});

test("borrar la cuenta borra también sus links pendientes, y al volver a entrar es una cuenta nueva", { skip }, async () => {
  const cookie = await entrar("otra@ejemplo.com");
  await pedir("/pasos", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "previa", version: "0.1.0" }, cookie });
  await pedirLink("otra@ejemplo.com");
  const h = await huella("otra@ejemplo.com");
  assert.ok((await pool.query("select 1 from tokens_login where huella = $1", [h])).rowCount! > 0);
  assert.equal((await pedir("/cuenta", { metodo: "DELETE", cookie })).status, 200);
  assert.equal((await pool.query("select 1 from tokens_login where huella = $1", [h])).rowCount, 0);
  const nueva = await entrar("otra@ejemplo.com");
  assert.deepEqual((await leer(pedir("/progreso", { cookie: nueva }))).clases, [], "sin el progreso de antes");
});

test("sin EMAIL_HASH_SECRET la API no arranca", { skip }, () => {
  assert.throws(() => armarApp({ ...ENV, EMAIL_HASH_SECRET: "" }), /EMAIL_HASH_SECRET/);
});

// ── Foro por materia (docs/foro.md) ──────────────────────────────────────────────────────────────────────────────────

const ENV_FORO = { ...ENV, ALLOWED_EMAILS: "", MODERADORES: "Mod@Ejemplo.com" };
let foroApp: ReturnType<typeof crearApp>;
/**
 * Una cuenta del foro. vieja: con su alta de hace cuatro días, así puede poner links. activa: además con un paso hecho, así
 * sus reportes cuentan para ocultar solo.
 */
async function cuentaForo(email: string, { vieja = true, activa = false } = {}) {
  foroApp ??= armarApp(ENV_FORO);
  const cookie = await entrar(email, foroApp);
  if (vieja) await pool.query("update alumnos set alta = now() - interval '4 days' where huella = $1", [await huella(email)]);
  if (activa) {
    await pedir("/pasos", { en: foroApp, cookie, body: { carrera: "ciberseguridad", clase: "redes/01", paso: "previa", version: "0.1.0" } });
  }
  return cookie;
}
const enForo = (ruta: string, opts: Opciones = {}) => pedir(ruta, { en: foroApp, ...opts });
const formularioForo = () => firmarFormulario(SECRETO, Date.now() - 10_000);
async function abrirHilo(cookie: string, extra: Record<string, unknown> = {}) {
  return enForo("/foro/hilos", { cookie, body: { carrera: "ciberseguridad", materia: "redes", clase: 3, titulo: "¿Qué es un puerto?", texto: "No entiendo.", formulario: await formularioForo(), ...extra } });
}
async function responder(cookie: string, hilo: number, texto: string) {
  return enForo(`/foro/hilos/${hilo}/mensajes`, { cookie, body: { texto, formulario: await formularioForo() } });
}
async function limpiarForo() {
  await pool.query("delete from foro_hilos; delete from foro_moderacion; delete from limites_login where clave like 'foro-%'");
}

test("foro: leer sin sesión, escribir con sesión; hilos de la clase primero y el total de la materia; el texto vuelve tal cual", { skip }, async () => {
  const cookie = await cuentaForo("foro1@ejemplo.com");
  await limpiarForo();
  assert.equal((await abrirHilo("")).status, 401, "escribir pide sesión");
  const texto = 'Mirá <script>alert(1)</script> y **esto**\n```\nnc -l 80\n```';
  const r = await abrirHilo(cookie, { texto });
  assert.equal(r.status, 200);
  const { id } = await leer(r);
  assert.equal((await abrirHilo(cookie, { clase: undefined, titulo: "General", texto: "otra cosa" })).status, 200);

  const lista = await enForo("/foro?carrera=ciberseguridad&materia=redes&clase=3");
  assert.equal(lista.status, 200);
  assert.match(lista.headers.get("x-robots-tag") ?? "", /noindex/);
  const datos = await leer(lista);
  assert.equal(datos.total, 2);
  assert.equal(datos.hilos.length, 1);
  assert.equal(datos.hilos[0].titulo, "¿Qué es un puerto?");
  const nombre = (await leer(enForo("/yo", { cookie }))).nombre;
  assert.equal(datos.hilos[0].autor, nombre, "se muestra el nombre generado");
  assert.equal((await leer(enForo("/foro?carrera=ciberseguridad&materia=redes"))).hilos.length, 2);
  assert.equal((await leer(enForo("/foro?carrera=otra&materia=redes"))).total, 0, "cada ámbito tiene sus hilos");

  const otra = await cuentaForo("foro2@ejemplo.com");
  assert.equal((await responder(otra, id, "Es un número que identifica un servicio.")).status, 200);
  const hilo = await leer(enForo(`/foro/hilos/${id}`));
  assert.equal(hilo.mensajes.length, 2);
  assert.equal(hilo.mensajes[0].texto, texto, "la API guarda el texto tal cual: el sitio lo muestra como texto");
  assert.equal(hilo.mensajes[0].mio, false, "sin sesión nada es propio");
  assert.equal((await leer(enForo(`/foro/hilos/${id}`, { cookie }))).mensajes[0].mio, true);
  assert.equal((await leer(enForo("/foro?carrera=ciberseguridad&materia=redes&clase=3"))).hilos[0].respuestas, 1);
  assert.equal((await enForo("/foro/hilos/999999")).status, 404);
  assert.equal((await responder(otra, 999999, "hola")).status, 404);
});

test("foro: valida lo que recibe y pide el formulario firmado con unos segundos", { skip }, async () => {
  const cookie = await cuentaForo("foro1@ejemplo.com");
  await limpiarForo();
  assert.equal((await enForo("/foro?carrera=Mala&materia=redes")).status, 400);
  assert.equal((await enForo("/foro?carrera=ciberseguridad&materia=redes&clase=0")).status, 400);
  assert.equal((await leer(abrirHilo(cookie, { texto: "   " }))).codigo, "vacio");
  assert.equal((await leer(abrirHilo(cookie, { texto: "x".repeat(4001) }))).codigo, "largo");
  assert.equal((await leer(abrirHilo(cookie, { titulo: "x".repeat(121) }))).codigo, "largo");
  assert.equal((await leer(abrirHilo(cookie, { formulario: undefined }))).codigo, "formulario");
  assert.equal((await leer(abrirHilo(cookie, { formulario: await firmarFormulario(SECRETO) }))).codigo, "rapido");
  assert.equal((await abrirHilo(cookie, { clase: 100 })).status, 400);
  assert.equal((await abrirHilo(cookie, { texto: "x".repeat(4000) })).status, 200);
});

test("foro: límites por cuenta, links de cuentas nuevas y textos repetidos", { skip }, async () => {
  const cookie = await cuentaForo("foro1@ejemplo.com");
  await limpiarForo();
  for (let i = 0; i < 3; i++) assert.equal((await abrirHilo(cookie, { titulo: `Hilo ${i}`, texto: `texto ${i}` })).status, 200);
  const cuarto = await abrirHilo(cookie, { titulo: "Hilo 4", texto: "texto 4" });
  assert.equal(cuarto.status, 429);
  assert.equal((await leer(cuarto)).codigo, "limite");
  // Un intento rechazado por otra cosa no gasta el límite: otra cuenta, con texto repetido, después responde 20 veces.
  const otra = await cuentaForo("foro2@ejemplo.com");
  const [{ id }] = (await pool.query("select id::int from foro_hilos limit 1")).rows;
  assert.equal((await responder(otra, id, "lo mismo")).status, 200);
  assert.equal((await leer(responder(otra, id, "lo mismo"))).codigo, "repetido");
  for (let i = 1; i < 20; i++) assert.equal((await responder(otra, id, `respuesta ${i}`)).status, 200, `respuesta ${i}`);
  assert.equal((await responder(otra, id, "una más")).status, 429);
  // Las ventanas del foro son por día: pedir links de entrada (que limpia las ventanas viejas) no las borra.
  await pedirLink("yo@ejemplo.com");
  assert.ok((await pool.query("select 1 from limites_login where clave like 'foro-%'")).rowCount! > 0);

  await limpiarForo();
  const nueva = await cuentaForo("foro3@ejemplo.com", { vieja: false });
  assert.equal((await leer(abrirHilo(nueva, { texto: "mirá https://ejemplo.com" }))).codigo, "links-nueva");
  assert.equal((await leer(abrirHilo(nueva, { texto: "o www.ejemplo.com" }))).codigo, "links-nueva");
  assert.equal((await abrirHilo(nueva, { texto: "sin links" })).status, 200);
  assert.equal((await leer(abrirHilo(cookie, { texto: "https://a.com https://b.com https://c.com" }))).codigo, "links");
  assert.equal((await abrirHilo(cookie, { texto: "https://a.com y https://b.com" })).status, 200);
});

test("foro: tres reportes de cuentas con días y actividad ocultan el mensaje; quien lo escribió ve por qué, los demás solo el lugar", { skip }, async () => {
  const autor = await cuentaForo("foro1@ejemplo.com");
  await limpiarForo();
  const { id } = await leer(abrirHilo(autor, { titulo: "Compro seguidores", texto: "spam spam" }));
  const [m] = (await leer(enForo(`/foro/hilos/${id}`))).mensajes;
  const reportar = (cookie: string, motivo = "spam") => enForo(`/foro/mensajes/${m.id}/reportes`, { cookie, body: { motivo } });
  assert.equal((await reportar("")).status, 401);
  assert.equal((await leer(reportar(autor))).codigo, "propio");
  const r1 = await cuentaForo("foro2@ejemplo.com", { activa: true });
  assert.equal((await reportar(r1, "inventado")).status, 400);
  assert.deepEqual(await leer(reportar(r1)), { ok: true, nuevo: true, oculto: false });
  assert.equal((await leer(reportar(r1))).nuevo, false, "una vez por cuenta");
  assert.equal((await leer(reportar(await cuentaForo("foro3@ejemplo.com", { activa: true }), "agresion"))).oculto, false);
  assert.equal((await leer(reportar(await cuentaForo("foro4@ejemplo.com", { activa: true })))).oculto, true, "el tercero lo oculta");

  const ajeno = await leer(enForo(`/foro/hilos/${id}`, { cookie: r1 }));
  assert.equal(ajeno.mensajes[0].estado, "oculto");
  assert.equal(ajeno.mensajes[0].texto, "");
  assert.equal(ajeno.mensajes[0].autor, null);
  assert.equal(ajeno.hilo.titulo, "", "el título tampoco se ve");
  assert.equal((await leer(enForo("/foro?carrera=ciberseguridad&materia=redes"))).hilos[0].titulo, null);
  const propio = await leer(enForo(`/foro/hilos/${id}`, { cookie: autor }));
  assert.equal(propio.mensajes[0].texto, "spam spam");
  assert.equal(propio.mensajes[0].motivo, "reportes");
  const [registro] = (await pool.query("select * from foro_moderacion where mensaje_id = $1", [m.id])).rows;
  assert.equal(registro.accion, "ocultar");
  assert.ok(!JSON.stringify(registro).includes("spam spam"), "el registro no guarda el texto");

  // Lo que se ocultó solo va primero en la página de moderación, para revisar.
  const { id: otro } = await leer(abrirHilo(autor, { titulo: "Otra", texto: "algo reportado" }));
  const [m2] = (await leer(enForo(`/foro/hilos/${otro}`))).mensajes;
  await enForo(`/foro/mensajes/${m2.id}/reportes`, { cookie: r1, body: { motivo: "otro" } });
  const mod = await cuentaForo("mod@ejemplo.com");
  const lista = (await leer(enForo("/foro/moderacion", { cookie: mod }))).mensajes;
  assert.deepEqual(lista.map((x: { id: number; por_revisar: boolean }) => [x.id, x.por_revisar]), [[m.id, true], [m2.id, false]]);
  await enForo("/foro/moderacion", { cookie: mod, body: { mensaje: m.id, accion: "ocultar", motivo: "Spam" } });
  assert.equal((await leer(enForo("/foro/moderacion", { cookie: mod }))).mensajes.find((x: { id: number }) => x.id === m.id).por_revisar, false, "revisado");
});

test("foro: los reportes de cuentas nuevas o sin actividad no ocultan solos, pero llegan a quien modera", { skip }, async () => {
  const autor = await cuentaForo("foro1@ejemplo.com");
  await limpiarForo();
  const { id } = await leer(abrirHilo(autor, { titulo: "Una pregunta común", texto: "¿Qué es TCP?" }));
  const [m] = (await leer(enForo(`/foro/hilos/${id}`))).mensajes;
  const reportar = (cookie: string) => enForo(`/foro/mensajes/${m.id}/reportes`, { cookie, body: { motivo: "spam" } });
  for (const email of ["nueva1@ejemplo.com", "nueva2@ejemplo.com", "nueva3@ejemplo.com"]) {
    assert.equal((await leer(reportar(await cuentaForo(email, { vieja: false, activa: true })))).oculto, false, "recién creada");
  }
  for (const email of ["quieta1@ejemplo.com", "quieta2@ejemplo.com"]) {
    assert.equal((await leer(reportar(await cuentaForo(email)))).oculto, false, "sin ningún paso hecho");
  }
  assert.equal((await leer(enForo(`/foro/hilos/${id}`))).mensajes[0].estado, "visible", "cinco reportes que no cuentan no lo ocultan");
  const [enCola] = (await leer(enForo("/foro/moderacion", { cookie: await cuentaForo("mod@ejemplo.com") }))).mensajes;
  assert.equal(enCola.id, m.id);
  assert.equal(enCola.reportes, 5);
  assert.equal(enCola.reportes_que_ocultan, 0);
});

test("foro: moderación por MODERADORES: lista lo reportado, oculta, vuelve a mostrar, suspende y lo anota", { skip }, async () => {
  const autor = await cuentaForo("foro1@ejemplo.com");
  await limpiarForo();
  const { id } = await leer(abrirHilo(autor, { titulo: "Duda", texto: "un insulto" }));
  const [m] = (await leer(enForo(`/foro/hilos/${id}`))).mensajes;
  const r1 = await cuentaForo("foro2@ejemplo.com");
  await enForo(`/foro/mensajes/${m.id}/reportes`, { cookie: r1, body: { motivo: "agresion" } });

  assert.equal((await enForo("/foro/moderacion", { cookie: r1 })).status, 403);
  assert.equal((await leer(enForo("/yo", { cookie: r1 }))).moderador, undefined);
  const mod = await cuentaForo("mod@ejemplo.com");
  assert.equal((await leer(enForo("/yo", { cookie: mod }))).moderador, true);
  const lista = await leer(enForo("/foro/moderacion", { cookie: mod }));
  assert.equal(lista.mensajes.length, 1);
  assert.equal(lista.mensajes[0].texto, "un insulto");
  assert.equal(lista.mensajes[0].reportes, 1);
  assert.deepEqual(lista.mensajes[0].motivos, ["agresion"]);

  const moderar = (body: Record<string, unknown>) => enForo("/foro/moderacion", { cookie: mod, body });
  assert.equal((await moderar({ mensaje: m.id, accion: "borrar", motivo: "x" })).status, 400);
  assert.equal((await moderar({ mensaje: m.id, accion: "ocultar", motivo: "" })).status, 400);
  assert.equal((await moderar({ mensaje: m.id, accion: "ocultar", motivo: "Agresión" })).status, 200);
  assert.equal((await leer(enForo(`/foro/hilos/${id}`, { cookie: autor }))).mensajes[0].motivo, "Agresión");
  assert.equal((await moderar({ mensaje: m.id, accion: "mostrar", motivo: "Era una cita del texto" })).status, 200);
  assert.equal((await leer(enForo(`/foro/hilos/${id}`))).mensajes[0].texto, "un insulto");
  assert.equal((await leer(enForo("/foro/moderacion", { cookie: mod }))).mensajes.length, 0, "mostrar descarta los reportes que había");

  assert.equal((await moderar({ mensaje: m.id, accion: "suspender", motivo: "Insiste", dias: 0 })).status, 400);
  assert.equal((await moderar({ mensaje: m.id, accion: "suspender", motivo: "Insiste", dias: 7 })).status, 200);
  const r = await responder(autor, id, "otra vez");
  assert.equal(r.status, 403);
  const error = await leer(r);
  assert.equal(error.codigo, "suspendido");
  assert.ok(Date.parse(error.hasta) > Date.now() + 6 * 86_400_000);
  assert.equal((await responder(r1, id, "yo sí puedo")).status, 200);
  const [deR1] = (await leer(enForo(`/foro/hilos/${id}`))).mensajes.slice(-1);
  const reporte = await enForo(`/foro/mensajes/${deR1.id}/reportes`, { cookie: autor, body: { motivo: "otro" } });
  assert.equal(reporte.status, 403, "una cuenta suspendida tampoco reporta");
  assert.equal((await leer(reporte)).codigo, "suspendido");

  const { registro } = await leer(enForo("/foro/moderacion", { cookie: mod }));
  assert.deepEqual(registro.map((x: { accion: string }) => x.accion), ["suspender", "mostrar", "ocultar"]);
  assert.equal(registro[0].hecha_por, (await leer(enForo("/yo", { cookie: mod }))).nombre);
  assert.equal(registro[0].alumno, (await leer(enForo("/yo", { cookie: autor }))).nombre);
});

test("foro: «Me sirvió» solo lo marca quien abrió el hilo, y esa respuesta sube", { skip }, async () => {
  const autor = await cuentaForo("foro1@ejemplo.com");
  await limpiarForo();
  const { id } = await leer(abrirHilo(autor));
  const otra = await cuentaForo("foro2@ejemplo.com");
  const { id: r1 } = await leer(responder(otra, id, "primera"));
  const { id: r2 } = await leer(responder(otra, id, "segunda"));
  const marcar = (cookie: string, mensaje: number | null) => enForo(`/foro/hilos/${id}/resuelto`, { cookie, body: { mensaje } });
  assert.equal((await marcar(otra, r2)).status, 403);
  const [primero] = (await leer(enForo(`/foro/hilos/${id}`))).mensajes;
  assert.equal((await marcar(autor, primero.id)).status, 403, "el primer mensaje no es una respuesta");
  assert.equal((await marcar(autor, r2)).status, 200);
  const hilo = await leer(enForo(`/foro/hilos/${id}`));
  assert.equal(hilo.hilo.resuelto, r2);
  assert.deepEqual(hilo.mensajes.map((m: { id: number }) => m.id), [primero.id, r2, r1]);
  assert.equal((await leer(enForo("/foro?carrera=ciberseguridad&materia=redes"))).hilos[0].resuelto, true);
  assert.equal((await marcar(autor, null)).status, 200);
  assert.equal((await leer(enForo(`/foro/hilos/${id}`))).hilo.resuelto, null);
});

test("foro: exportar suma lo escrito; borrar la cuenta borra el texto, deja el lugar y borra entero un hilo sin respuestas", { skip }, async () => {
  const yo = await cuentaForo("foro1@ejemplo.com");
  await limpiarForo();
  const otra = await cuentaForo("foro2@ejemplo.com");
  const { id: conRespuestas } = await leer(abrirHilo(yo, { titulo: "Mi pregunta secreta", texto: "texto secreto uno" }));
  const { id: solo } = await leer(abrirHilo(yo, { titulo: "Nadie respondió", texto: "texto secreto dos" }));
  await responder(yo, solo, "texto secreto tres");
  await responder(otra, conRespuestas, "La respuesta de otra");
  const { id: ajeno } = await leer(abrirHilo(otra, { titulo: "Hilo de otra", texto: "pregunta de otra" }));
  await responder(yo, ajeno, "texto secreto cuatro");
  const [suyo] = (await leer(enForo(`/foro/hilos/${ajeno}`))).mensajes;
  await enForo(`/foro/mensajes/${suyo.id}/reportes`, { cookie: yo, body: { motivo: "otro" } });

  const ex = await leer(enForo("/exportar", { cookie: yo }));
  assert.deepEqual(ex.foro.hilos.map((h: { titulo: string }) => h.titulo), ["Mi pregunta secreta", "Nadie respondió"]);
  assert.equal(ex.foro.mensajes.length, 4);

  assert.equal((await enForo("/cuenta", { metodo: "DELETE", cookie: yo })).status, 200);
  assert.equal((await enForo(`/foro/hilos/${solo}`)).status, 404, "el hilo sin respuestas de nadie más se borra entero");
  const hilo = await leer(enForo(`/foro/hilos/${conRespuestas}`));
  assert.equal(hilo.hilo.titulo, "");
  assert.deepEqual(hilo.mensajes.map((m: { estado: string; texto: string; autor: string | null }) => [m.estado, m.texto, m.autor === null]), [
    ["borrado", "", true],
    ["visible", "La respuesta de otra", false],
  ]);
  const enAjeno = (await leer(enForo(`/foro/hilos/${ajeno}`))).mensajes;
  assert.equal(enAjeno.length, 2);
  assert.equal(enAjeno[1].estado, "borrado");
  const volcado = JSON.stringify((await pool.query("select * from foro_hilos h full join foro_mensajes m on m.hilo_id = h.id")).rows);
  assert.ok(!/secret/.test(volcado), "no queda copia del texto ni del título");
  assert.equal((await pool.query("select 1 from foro_reportes")).rowCount, 0, "sus reportes se van con la cuenta");
});
