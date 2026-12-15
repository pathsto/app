// Tests de la API contra un Postgres real. Necesitan TEST_DATABASE_URL
// (la base se vacía en cada corrida). Sin esa variable se saltean.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { crearApp, COOKIE } from "../src/app.ts";
import { migrar } from "../src/migrar.ts";
import { leerConfig } from "../src/tipos.ts";
import type { Db, Mail } from "../src/tipos.ts";

const url = process.env.TEST_DATABASE_URL;
const SITIO = "http://gufa.test";
const skip = !url && "falta TEST_DATABASE_URL";

let pool: pg.Pool;
let buzon: Mail[] = [];
let app: ReturnType<typeof crearApp>;

before(async () => {
  if (!url) return;
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query("drop schema public cascade; create schema public;");
  await c.end();
  await migrar(url, () => {});
  pool = new pg.Pool({ connectionString: url });
  const db: Db = { query: async (sql, params) => (await pool.query(sql, params)).rows };
  const config = leerConfig({ SITE_URL: SITIO, ALLOWED_EMAILS: "yo@ejemplo.com,otra@ejemplo.com" });
  app = crearApp({ db, mailer: { enviar: async (m) => void buzon.push(m) }, config, log: () => {} });
});

after(async () => {
  await pool?.end();
});

function pedir(ruta: string, opts: { metodo?: string; body?: unknown; cookie?: string; origen?: string | null } = {}) {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.cookie) headers.cookie = `${COOKIE}=${opts.cookie}`;
  if (opts.origen !== null) headers.origin = opts.origen ?? SITIO;
  return app.request(`/api${ruta}`, {
    method: opts.metodo ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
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

async function entrar(email: string): Promise<string> {
  buzon = [];
  await pool.query("delete from tokens_login"); // que el límite de links no frene a los tests
  const r = await pedir("/auth/link", { body: { email } });
  assert.equal(r.status, 200);
  const r2 = await pedir("/auth/verificar", { body: { token: tokenDelMail(buzon.at(-1)!) } });
  assert.equal(r2.status, 200);
  return cookieDe(r2);
}

test("salud", { skip }, async () => {
  assert.equal((await pedir("/salud")).status, 200);
});

test("login por link: el mail trae un link al sitio, sirve una vez y deja una cookie segura", { skip }, async () => {
  buzon = [];
  const r = await pedir("/auth/link", { body: { email: "  Yo@Ejemplo.com " } });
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
  assert.equal((await leer(yo)).email, "yo@ejemplo.com");

  // Segundo uso del mismo link: no.
  assert.equal((await pedir("/auth/verificar", { body: { token } })).status, 400);
});

test("un link vencido no sirve", { skip }, async () => {
  buzon = [];
  await pedir("/auth/link", { body: { email: "otra@ejemplo.com" } });
  const token = tokenDelMail(buzon[0]);
  await pool.query("update tokens_login set expira = now() - interval '1 minute' where email = 'otra@ejemplo.com'");
  assert.equal((await pedir("/auth/verificar", { body: { token } })).status, 400);
});

test("un mail no habilitado recibe la misma respuesta pero no le llega nada", { skip }, async () => {
  buzon = [];
  const r = await pedir("/auth/link", { body: { email: "extrano@ejemplo.com" } });
  assert.equal(r.status, 200);
  assert.equal(buzon.length, 0);
});

test("límite de links por mail", { skip }, async () => {
  await pool.query("delete from tokens_login");
  for (let i = 0; i < 3; i++) assert.equal((await pedir("/auth/link", { body: { email: "otra@ejemplo.com" } })).status, 200);
  assert.equal((await pedir("/auth/link", { body: { email: "otra@ejemplo.com" } })).status, 429);
  await pool.query("delete from tokens_login");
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
  assert.equal((await pedir("/auth/link", { body: { email: "no-es-un-mail" } })).status, 400);
});

test("exportar y borrar la cuenta", { skip }, async () => {
  const cookie = await entrar("otra@ejemplo.com");
  await pedir("/entregas", { body: { carrera: "ciberseguridad", clase: "intro-seguridad/01", paso: "entrega", version: "0.1.0", contenido: "mi informe" }, cookie });
  const ex = await pedir("/exportar", { cookie });
  assert.equal(ex.status, 200);
  assert.match(ex.headers.get("content-disposition") ?? "", /attachment/);
  const datos = await leer(ex);
  assert.equal(datos.alumno.email, "otra@ejemplo.com");
  assert.ok(datos.entregas.some((e: { contenido: string }) => e.contenido === "mi informe"));

  assert.equal((await pedir("/cuenta", { metodo: "DELETE", cookie })).status, 200);
  assert.equal((await pedir("/yo", { cookie })).status, 401);
  const { rows } = await pool.query("select count(*)::int as n from entregas e join alumnos a on a.id = e.alumno_id where a.email = 'otra@ejemplo.com'");
  assert.equal(rows[0].n, 0);
  assert.equal((await pool.query("select 1 from alumnos where email = 'otra@ejemplo.com'")).rowCount, 0);
});

test("salir cierra la sesión", { skip }, async () => {
  const cookie = await entrar("yo@ejemplo.com");
  assert.equal((await pedir("/auth/salir", { body: {}, cookie })).status, 200);
  assert.equal((await pedir("/yo", { cookie })).status, 401);
});
