// Prueba de punta a punta contra el compose ya levantado: el sitio responde, la API responde,
// y se puede entrar con el link que llega a Mailpit, guardar un paso y recuperarlo en otra sesión.
// Uso: node tools/probar-compose.mjs
// Variables: SITE_URL, MAILPIT_URL y EMAIL (tiene que estar en ALLOWED_EMAILS).
// Deja en esa cuenta un paso de la clase inexistente "prueba-compose/01".
import assert from "node:assert/strict";
import { setTimeout as esperar } from "node:timers/promises";

const SITIO = (process.env.SITE_URL ?? "http://localhost:8080").replace(/\/+$/, "");
const MAILPIT = (process.env.MAILPIT_URL ?? "http://localhost:8025").replace(/\/+$/, "");
const EMAIL = process.env.EMAIL ?? "tu@mail.com"; // el de .env.example

/** Repite fn hasta que devuelva algo, por si un servicio todavía está arrancando. */
async function hasta(que, fn, segundos = 20) {
  let error;
  for (const fin = Date.now() + segundos * 1000; Date.now() < fin; await esperar(500)) {
    try {
      const r = await fn();
      if (r) return r;
    } catch (e) {
      error = e;
    }
  }
  throw new Error(`no llegó a tiempo: ${que}`, { cause: error });
}

async function pagina(ruta) {
  const r = await fetch(new URL(ruta, SITIO));
  assert.equal(r.status, 200, `GET ${ruta}`);
  return r.text();
}

// Pide como el navegador: mismo origen, JSON y la cookie de sesión.
async function api(ruta, { body, cookie } = {}) {
  const r = await fetch(`${SITIO}/api${ruta}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body && { "content-type": "application/json", origin: new URL(SITIO).origin }),
      ...(cookie && { cookie }),
    },
    body: body && JSON.stringify(body),
  });
  const texto = await r.text();
  assert.equal(r.status, 200, `${ruta} respondió ${r.status}: ${texto}`);
  return { datos: JSON.parse(texto), cookie: r.headers.get("set-cookie")?.split(";")[0] };
}

async function mailpit(ruta) {
  const r = await fetch(`${MAILPIT}/api/v1${ruta}`);
  assert.equal(r.status, 200, `mailpit ${ruta}`);
  return r.json();
}

async function entrar() {
  const buscar = `/search?query=${encodeURIComponent(`to:"${EMAIL}"`)}`;
  const antes = new Set((await mailpit(buscar)).messages.map((m) => m.ID));
  // Como el formulario: pide uno a la API y espera los segundos mínimos antes de mandarlo.
  const { datos: f } = await api("/auth/formulario");
  assert.equal(f.turnstile, null, "con .env.example, Turnstile está apagado");
  await esperar(f.segundos * 1000 + 300);
  await api("/auth/link", { body: { email: EMAIL, web: "", formulario: f.formulario } });
  const nuevo = await hasta(`el mail para ${EMAIL}`, async () =>
    (await mailpit(buscar)).messages.find((m) => !antes.has(m.ID)),
  );
  const { Text } = await mailpit(`/message/${nuevo.ID}`);
  const link = Text.match(/https?:\/\/\S+\/entrar\/\?token=\S+/)?.[0];
  assert.ok(link?.startsWith(`${SITIO}/entrar/`), `el link del mail apunta a ${SITIO}: ${Text}`);
  assert.match(await pagina(link), /id="boton-entrar"/);
  const { cookie } = await api("/auth/verificar", { body: { token: new URL(link).searchParams.get("token") } });
  assert.ok(cookie, "verificar pone la cookie de sesión");
  return cookie;
}

const portada = await hasta("el sitio", () => pagina("/"));
const carrera = portada.match(/href="(\/[a-z0-9-]+\/)" data-carrera/)?.[1];
assert.ok(carrera, "la portada linkea al menos una carrera");
const materia = (await pagina(carrera)).match(/href="(\/[a-z0-9-]+\/materias\/[^"]+)"/)?.[1];
assert.ok(materia, "el inicio de la carrera linkea al menos una materia");
await pagina(materia);
console.log(`ok  el sitio responde (/, ${carrera}, ${materia})`);

assert.deepEqual((await api("/salud")).datos, { ok: true });
console.log("ok  la API responde y llega a la base");

const carreraPrueba = "prueba-compose";
const clase = "prueba-compose/01";
const primera = await entrar();
const yo = (await api("/yo", { cookie: primera })).datos;
assert.match(yo.nombre, /^[a-z]+-[a-z]+(-[0-9]{2,3})?$/, "la cuenta tiene un nombre generado");
assert.ok(!JSON.stringify(yo).includes(EMAIL), "la API no devuelve el mail");
console.log("ok  se entra con el link de Mailpit");

const paso = `paso-${Date.now()}`;
await api("/pasos", { cookie: primera, body: { carrera: carreraPrueba, clase, paso, version: "0.1.0" } });
const segunda = await entrar();
assert.notEqual(segunda, primera);
const { pasos } = (await api(`/progreso?carrera=${carreraPrueba}&clase=${clase}`, { cookie: segunda })).datos;
assert.ok(pasos.some((p) => p.paso === paso), "el paso guardado aparece en otra sesión");
console.log("ok  el paso guardado se recupera desde otra sesión");
