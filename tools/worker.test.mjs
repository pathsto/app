// El Worker de pathsto.org (deploy/worker.mjs y deploy/sitio.mjs, wrangler.toml, docs/cloudflare.md): www, la API de
// avances en el Worker, el proxy a la API vieja hasta el corte y las cookies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import worker from "../deploy/worker.mjs";
import { aLaApi, cookieParaElSitio, redireccionHttps, redireccionWww, tramoDeAntes, ENCABEZADO_IP, ENCABEZADO_SECRETO } from "../deploy/sitio.mjs";
import { raiz } from "./carrera.mjs";

const ENV = { SITE_URL: "https://pathsto.org", API_ORIGIN: "https://gufa.msenatori.com" };

test("www.pathsto.org → https://pathsto.org con un 301, con la ruta y la query", async () => {
  const r = await worker.fetch(new Request("https://www.pathsto.org/ciberseguridad/tramos/?x=1"), ENV);
  assert.equal(r.status, 301);
  assert.equal(r.headers.get("location"), "https://pathsto.org/ciberseguridad/tramos/?x=1");
  assert.equal(redireccionWww(new Request("https://pathsto.org/"), ENV), null);
  assert.equal(redireccionWww(new Request("https://www.otro.org/"), ENV), null);
});

test("http://pathsto.org → https://pathsto.org con un 301, también para /api; wrangler dev (127.0.0.1) no", async () => {
  for (const ruta of ["/", "/ciberseguridad/tramos/?x=1", "/api/yo"]) {
    const r = await worker.fetch(new Request(`http://pathsto.org${ruta}`), ENV);
    assert.equal(r.status, 301, ruta);
    assert.equal(r.headers.get("location"), `https://pathsto.org${ruta}`);
  }
  assert.equal(redireccionHttps(new Request("https://pathsto.org/"), ENV), null);
  assert.equal(redireccionHttps(new Request("http://127.0.0.1:8787/"), ENV), null);
  assert.equal(redireccionHttps(new Request("http://localhost:8080/"), { SITE_URL: "http://localhost:8080" }), null);
  const www = await worker.fetch(new Request("http://www.pathsto.org/a"), ENV);
  assert.equal(www.headers.get("location"), "https://pathsto.org/a", "www por http va directo a https://pathsto.org");
});

test("lo que no es /api va a los archivos estáticos", async () => {
  const pedidos = [];
  const ASSETS = { fetch: (req) => (pedidos.push(new URL(req.url).pathname), new Response("sitio")) };
  assert.equal(await (await worker.fetch(new Request("https://pathsto.org/apis/"), { ...ENV, ASSETS })).text(), "sitio");
  assert.deepEqual(pedidos, ["/apis/"]);
});

test("/api/*: el mismo pedido a API_ORIGIN, sin el host ni IPs que mande el cliente", async () => {
  let visto;
  const buscar = async (url, init) => ((visto = { url, ...init }), new Response('{"ok":true}', { status: 201, headers: { "content-type": "application/json" } }));
  const req = new Request("https://pathsto.org/api/auth/link?a=b", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://pathsto.org", cookie: "gufa_sesion=t", "cf-connecting-ip": "5.6.7.8", [ENCABEZADO_IP]: "9.9.9.9", [ENCABEZADO_SECRETO]: "inventado" },
    body: '{"email":"x@y.z"}',
  });
  const r = await aLaApi(req, ENV, buscar);
  assert.equal(r.status, 201);
  assert.equal(visto.url, "https://gufa.msenatori.com/api/auth/link?a=b");
  assert.equal(visto.method, "POST");
  assert.equal(visto.redirect, "manual");
  assert.equal(visto.headers.get("origin"), "https://pathsto.org", "el Origin del sitio llega tal cual (la API lo compara con su SITE_URL)");
  assert.equal(visto.headers.get("cookie"), "gufa_sesion=t");
  assert.equal(visto.headers.get("x-forwarded-host"), "pathsto.org");
  assert.equal(visto.headers.get("host"), null);
  assert.equal(visto.headers.get(ENCABEZADO_IP), null, "sin API_PROXY_SECRET no se pasa la IP");
  assert.equal(visto.headers.get(ENCABEZADO_SECRETO), null, "y lo que inventa el cliente se borra");
  assert.equal(await new Response(visto.body).text(), '{"email":"x@y.z"}');
});

test("/api/*: con API_PROXY_SECRET, la IP de quien pide firmada", async () => {
  let visto;
  const buscar = async (url, init) => ((visto = init), new Response("{}"));
  await aLaApi(new Request("https://pathsto.org/api/sesion", { headers: { "cf-connecting-ip": "5.6.7.8" } }), { ...ENV, API_PROXY_SECRET: "s" }, buscar);
  assert.equal(visto.headers.get(ENCABEZADO_IP), "5.6.7.8");
  assert.equal(visto.headers.get(ENCABEZADO_SECRETO), "s");
  assert.equal(visto.body, undefined, "un GET va sin cuerpo");
  assert.equal(visto.headers.get("cf-access-client-id"), null, "sin token de Access, nada de Access");
});

test("/api/*: con un token de servicio de Cloudflare Access, sus dos encabezados", async () => {
  let visto;
  const buscar = async (url, init) => ((visto = init), new Response("{}"));
  const env = { ...ENV, CF_ACCESS_CLIENT_ID: "id.access", CF_ACCESS_CLIENT_SECRET: "secreto" };
  await aLaApi(new Request("https://pathsto.org/api/yo", { headers: { "cf-access-client-id": "otro" } }), env, buscar);
  assert.equal(visto.headers.get("cf-access-client-id"), "id.access");
  assert.equal(visto.headers.get("cf-access-client-secret"), "secreto");
  await aLaApi(new Request("https://pathsto.org/api/yo", { headers: { "cf-access-client-id": "otro" } }), ENV, buscar);
  assert.equal(visto.headers.get("cf-access-client-id"), null, "el cliente no los puede mandar");
});

test("deploy/worker.mjs exporta solo su handler (el runtime de Workers no acepta otra cosa)", async () => {
  assert.deepEqual(Object.keys(await import("../deploy/worker.mjs")), ["default"]);
});

test("/api/*: la cookie de sesión queda de pathsto.org, Secure, y las redirecciones vuelven al sitio", async () => {
  const h = new Headers({ location: "https://gufa.msenatori.com/api/otra" });
  h.append("set-cookie", "gufa_sesion=abc; Max-Age=2592000; Domain=gufa.msenatori.com; Path=/; HttpOnly; SameSite=Lax");
  h.append("set-cookie", "otra=1; Path=/; Secure");
  const r = await aLaApi(new Request("https://pathsto.org/api/auth/entrar"), ENV, async () => new Response(null, { status: 302, headers: h }));
  assert.deepEqual(r.headers.getSetCookie(), ["gufa_sesion=abc; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax; Secure", "otra=1; Path=/; Secure"]);
  assert.equal(r.headers.get("location"), "https://pathsto.org/api/otra");
  assert.equal(cookieParaElSitio("a=1; Path=/", false), "a=1; Path=/", "por http (wrangler dev) no se fuerza Secure");
});

test("/api/*: sin API_ORIGIN, 503; si la API no responde, 502", async () => {
  assert.equal((await aLaApi(new Request("https://pathsto.org/api/salud"), { SITE_URL: ENV.SITE_URL })).status, 503);
  const caida = async () => {
    throw new Error("ECONNREFUSED");
  };
  const r = await aLaApi(new Request("https://pathsto.org/api/salud"), ENV, caida);
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { error: "la API no responde" });
});

test("/api/avance, /api/foro y /api/salud van a la API del Worker; el resto de /api, a momo solo mientras haya API_ORIGIN", async () => {
  const sinBase = await worker.fetch(new Request("https://pathsto.org/api/salud"), ENV);
  assert.equal(sinBase.status, 503, "sin la D1 (binding DB) la API dice que no está, no va a momo");
  assert.equal((await sinBase.json()).error.length > 0, true);
  assert.equal((await worker.fetch(new Request("https://pathsto.org/api/avance/AAAAAAAAAAAAAAAAAAAAAA"), ENV)).status, 503);
  for (const ruta of ["/api/foro?hilo=es/base/logica", "/api/foro/1/reportes"]) assert.equal((await worker.fetch(new Request(`https://pathsto.org${ruta}`), ENV)).status, 503, ruta);
  // Después del corte (sin API_ORIGIN), lo de la API vieja no existe.
  const despues = { SITE_URL: ENV.SITE_URL };
  for (const ruta of ["/api/exportar", "/api/yo", "/api/auth/entrar"]) assert.equal((await worker.fetch(new Request(`https://pathsto.org${ruta}`), despues)).status, 404, ruta);
});

test("wrangler.toml: sitio en pathsto.org, el Worker primero, la D1 de los avances y sin la API vieja (corte hecho)", () => {
  const toml = readFileSync(join(raiz, "wrangler.toml"), "utf8");
  assert.match(toml, /^directory = "site\/dist"$/m);
  // El Worker corre primero para las páginas (para redirigir http a https) y la API; los archivos que piden las páginas no.
  const primero = JSON.parse(toml.match(/^run_worker_first = (\[.*\])$/m)[1]);
  assert.deepEqual(primero, ["/*", "!/_astro/*", "!/medios/*", "!/ilustraciones/*", "!/favicon.svg", "!/favicon.ico", "!/apple-touch-icon.png", "!/og.png"]);
  assert.match(toml, /^routes = \[\{ pattern = "pathsto\.org", custom_domain = true \}\]$/m, "dominio propio: Cloudflare crea el DNS y el certificado");
  assert.match(toml, /^SITE_URL = "https:\/\/pathsto\.org"$/m);
  assert.doesNotMatch(toml, /^API_ORIGIN\s*=/m);
  assert.match(toml, /^workers_dev = false$/m);
  assert.match(toml, /^binding = "DB"$/m);
  assert.match(toml, /^migrations_dir = "api\/migrations"$/m);
  assert.match(toml, /^\[triggers\]\ncrons = \[\]$/m, "sin cron; la lista vacía hace que wrangler saque el que estaba");
  assert.equal(worker.scheduled, undefined, "el Worker no atiende tareas programadas");
  for (const nombre of ["LIMITE", "LIMITE_CREAR", "LIMITE_FORO", "LIMITE_FORO_IP"]) assert.match(toml, new RegExp(`^name = "${nombre}"$`, "m"), `el límite ${nombre}`);
  assert.doesNotMatch(toml, /^FORO_ADMIN_TOKEN\s*=/m, "el token del dueño del foro es un secreto, no una variable");
  assert.doesNotMatch(toml, /^database_id/m, "sin database_id: wrangler busca la base por nombre");
  const www = readFileSync(join(raiz, "deploy/www/wrangler.toml"), "utf8");
  assert.match(www, /^routes = \[\{ pattern = "www\.pathsto\.org", custom_domain = true \}\]$/m);
  assert.doesNotMatch(www, /\[assets\]/, "www no sirve archivos: redirige todo");
});

test("tramoDeAntes: la dirección con tramos/ de una con materias/, y nada para las demás", () => {
  for (const [vieja, nueva] of [
    ["/c/materias/x", "/c/tramos/x/"], ["/c/materias/x/01/", "/c/tramos/x/01/"], ["/en/c/materias/x/desafios/01", "/en/c/tramos/x/desafios/01/"],
    ["/c/materias/materias/01/", "/c/tramos/materias/01/"], // un tramo que se llame así
  ]) assert.equal(tramoDeAntes(vieja), nueva, vieja);
  for (const otra of ["/", "/materias/x/", "/materias/x/01", "/c/materias", "/c/materias/", "/c/tramos/x/", "/c/materias-x/01/", "/c/xmaterias/01/", "/a/b/c/materias/x/"]) assert.equal(tramoDeAntes(otra), null, otra);
});

test("las direcciones con materias/ llevan a tramos/ con un solo 301, y solo si esa página existía", async () => {
  const paginas = new Set(["/c/materias/x/", "/c/tramos/x/", "/en/c/materias/x/01/", "/en/c/tramos/x/01/", "/atajos/materias/sin-par/", "/c/tramos/x/solucion/practica/"]);
  const pedidos = [];
  const ASSETS = {
    fetch: async (r) => {
      pedidos.push(`${r.method} ${new URL(r.url).pathname}`);
      if (r.method === "HEAD") assert.equal(r.redirect, "manual", "mira la página pedida, no adonde lleve");
      return new Response(r.method === "HEAD" ? null : "archivo", { status: paginas.has(new URL(r.url).pathname) ? 200 : 404, headers: { "content-type": "text/html", etag: "x", "x-frame-options": "DENY" } });
    },
  };
  const pedir = (ruta, method = "GET") => worker.fetch(new Request(`https://pathsto.org${ruta}`, { method }), { ...ENV, ASSETS });

  for (const [vieja, nueva] of [
    ["/c/materias/x", "/c/tramos/x/"], ["/c/materias/x/", "/c/tramos/x/"], ["/en/c/materias/x/01", "/en/c/tramos/x/01/"],
    ["/en/c/materias/x/01/?paso=2&a=b%20c", "/en/c/tramos/x/01/?paso=2&a=b%20c"], ["/c/materias/x?volver=/c/materias/", "/c/tramos/x/?volver=/c/materias/"],
  ]) {
    for (const metodo of ["GET", "HEAD"]) {
      const r = await pedir(vieja, metodo);
      assert.deepEqual([r.status, r.headers.get("location"), await r.text()], [301, nueva, ""], `${metodo} ${vieja}`);
      assert.deepEqual([r.headers.get("x-frame-options"), r.headers.get("content-type"), r.headers.get("etag")], ["DENY", null, null]);
    }
    assert.equal(tramoDeAntes(nueva.split("?")[0]), null, "el destino no vuelve a redirigir");
  }
  // Lo que no existía, o no tiene su página en tramos/, sigue como cualquier otra dirección.
  for (const ruta of ["/c/materias/no-esta/", "/c/materias/x/99", "/c/materias/x/solucion/practica/", "/c/materias/x/index.html", "/c/materias/", "/atajos/materias/sin-par/"]) assert.notEqual((await pedir(ruta)).status, 301, ruta);
  // Las demás páginas no hacen pedidos de más.
  pedidos.length = 0;
  await pedir("/c/tramos/x/");
  assert.deepEqual(pedidos, ["GET /c/tramos/x/"]);
});
