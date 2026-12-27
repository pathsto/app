// Prueba de punta a punta del Worker como corre en Cloudflare, pero en esta máquina y sin Docker: aplica las migraciones a
// una D1 local nueva, levanta `wrangler dev` con el sitio ya armado (site/dist) y prueba que las páginas respondan, que la
// API guarde, lea, reemplace y borre un blob cifrado, que el foro de un tramo se lea sin nada y se escriba, reporte y
// borre con la llave (y con el token del dueño), y que lo de la API vieja ya no exista sin API_ORIGIN.
// Es lo que corre el job «Docker Compose» de CI (el nombre quedó por ser un check requerido; ver docs/cloudflare.md).
// Uso: node tools/probar-local.mjs   (antes, npm run build con algún contenido)
// Variables: PUERTO (8788 por defecto). Deja todo en una carpeta temporal que borra al terminar.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { raiz } from "./carrera.mjs";

const PUERTO = Number(process.env.PUERTO ?? 8788);
// El token del dueño del foro, solo para esta prueba (en Cloudflare es un secreto: npx wrangler secret put FORO_ADMIN_TOKEN).
const DUENO = "prueba-local-".padEnd(40, "x");
const SITIO = `http://127.0.0.1:${PUERTO}`;
const wrangler = join(raiz, "node_modules/.bin/wrangler");

if (!existsSync(join(raiz, "site/dist/index.html"))) {
  console.error("Falta el sitio armado: corré antes npm run build (con CONTENT_DIR=tools/ejemplo, por ejemplo).");
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "pathsto-local-"));
const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };
execFileSync(wrangler, ["d1", "migrations", "apply", "DB", "--local", "--persist-to", dir], { cwd: raiz, env, stdio: "inherit" });

const dev = spawn(
  wrangler,
  // --local-upstream: sin eso, wrangler dev le cambia el Origin a cada pedido por el de la ruta (pathsto.org).
  ["dev", "--port", String(PUERTO), "--ip", "127.0.0.1", "--local-upstream", `127.0.0.1:${PUERTO}`, "--persist-to", dir, "--var", "API_ORIGIN:", "--var", `SITE_URL:${SITIO}`, "--var", `FORO_ADMIN_TOKEN:${DUENO}`, "--show-interactive-dev-session=false"],
  { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] },
);
let salida = "";
dev.stdout.on("data", (d) => (salida += d));
dev.stderr.on("data", (d) => (salida += d));

try {
  // Espera a que el Worker responda.
  for (let fin = Date.now() + 60_000; ; await esperar(500)) {
    if (dev.exitCode !== null) throw new Error(`wrangler dev terminó antes de tiempo:\n${salida}`);
    try {
      if ((await fetch(`${SITIO}/api/salud`)).ok) break;
    } catch {
      // Todavía arrancando.
    }
    if (Date.now() > fin) throw new Error(`wrangler dev no respondió a tiempo:\n${salida}`);
  }

  // Las páginas: la portada y Mi avance (con la llave), en los dos idiomas.
  for (const ruta of ["/", "/mi-avance/", "/en/mi-avance/"]) {
    const r = await fetch(`${SITIO}${ruta}`);
    assert.equal(r.status, 200, `GET ${ruta}`);
    assert.match(await r.text(), /<html/);
  }
  assert.match(await (await fetch(`${SITIO}/mi-avance/`)).text(), /data-llevar/);

  // Las direcciones de antes: un solo 301 a la página de ahora, con y sin barra final y con la query. Unas las redirige el
  // Worker y otras _redirects. Una que nunca existió da 404.
  const ir = async (ruta) => ((r) => [r.status, r.headers.get("location")])(await fetch(`${SITIO}${ruta}`, { redirect: "manual" }));
  for (const [vieja, nueva] of [
    ["/ejemplo/materias/contar", "/ejemplo/tramos/contar/"], ["/ejemplo/materias/contar/01", "/ejemplo/tramos/contar/01/"],
    ["/en/ejemplo/materias/contar/01", "/en/ejemplo/tramos/contar/01/"], ["/ejemplo/materias/contar/desafios/01", "/ejemplo/tramos/contar/desafios/01/"],
    ["/materias/contar/01", "/ejemplo/tramos/contar/01/"], ["/en/cuenta", "/en/mi-avance/"],
  ]) {
    for (const barra of ["", "/"]) for (const query of ["", "?paso=2"]) assert.deepEqual(await ir(vieja + barra + query), [301, nueva + query], vieja + barra + query);
    assert.deepEqual(await ir(nueva), [200, null], `${nueva} no vuelve a redirigir`);
  }
  for (const ruta of ["/ejemplo/materias/contar/99/", "/ejemplo/materias/contar/01/solucion/error/", "/ejemplo/materias/no-esta/", "/ejemplo/materias/", "/en/materias/contar/01/"]) assert.equal((await ir(ruta))[0], 404, ruta);
  assert.deepEqual(await ir("/ejemplo/materias/contar/01/index"), [307, "/ejemplo/materias/contar/01/"], "primero, la dirección de siempre");

  // La API nueva.
  assert.deepEqual(await (await fetch(`${SITIO}/api/salud`)).json(), { ok: true });
  const config = await (await fetch(`${SITIO}/api/avance`)).json();
  assert.equal(typeof config.maxBytes, "number");

  const id = "AAAAAAAAAAAAAAAAAAAAAA";
  const token = "B".repeat(43);
  const url = `${SITIO}/api/avance/${id}`;
  const pedir = (metodo, cuerpo, extra = {}) =>
    fetch(url, {
      method: metodo,
      headers: { authorization: `Bearer ${token}`, origin: SITIO, ...(cuerpo ? { "content-type": "application/octet-stream" } : {}), ...extra },
      body: cuerpo,
    });

  let r = await pedir("POST", new Uint8Array([1, 0, 1, 2, 3]));
  assert.equal(r.status, 201, await r.clone().text());
  r = await pedir("GET");
  assert.equal(r.status, 200);
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [1, 0, 1, 2, 3]);
  assert.equal(r.headers.get("x-version"), "1");
  r = await pedir("PUT", new Uint8Array([1, 0, 9]), { "x-version": "1" });
  assert.equal(r.status, 200, await r.clone().text());
  r = await pedir("PUT", new Uint8Array([1, 0, 8]), { "x-version": "1" });
  assert.equal(r.status, 409, "una versión vieja no pisa");
  r = await fetch(url, { headers: { authorization: `Bearer ${"C".repeat(43)}` } });
  assert.equal(r.status, 403, "otro token no lee");
  r = await pedir("DELETE");
  assert.equal(r.status, 200);
  assert.equal((await pedir("GET")).status, 404);

  // El foro: la página del tramo lo trae cerrado; leer no pide nada; escribir, reportar y borrar piden la llave.
  const tramo = await (await fetch(`${SITIO}/ejemplo/tramos/contar/`)).text();
  assert.match(tramo, /data-foro data-hilo="es\/ejemplo\/contar"/, "el foro del tramo, al final");
  assert.match(await (await fetch(`${SITIO}/en/ejemplo/tramos/contar/01/`)).text(), /data-hilo="en\/ejemplo\/contar\/01"/, "el de la clase, en inglés");
  const hilo = "es/ejemplo/contar";
  const foro = (ruta = "", init = {}) => fetch(`${SITIO}/api/foro${ruta}`, init);
  const conLlave = (k, cuerpo, metodo = "POST") => ({
    method: metodo,
    headers: { authorization: `Bearer ${k.token}`, "x-avance": k.id, origin: SITIO, ...(cuerpo ? { "content-type": "application/json" } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const llaveNueva = async (letra) => {
    const k = { id: letra.repeat(22), token: letra.repeat(43) };
    const c = await fetch(`${SITIO}/api/avance/${k.id}`, { method: "POST", headers: { authorization: `Bearer ${k.token}`, origin: SITIO, "content-type": "application/octet-stream" }, body: new Uint8Array([1, 0, 1]) });
    assert.equal(c.status, 201, await c.clone().text());
    return k;
  };
  r = await foro(`?hilo=${hilo}`);
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).mensajes, []);
  assert.equal(r.headers.get("x-robots-tag"), "noindex");
  r = await foro("", { method: "POST", headers: { origin: SITIO, "content-type": "application/json" }, body: JSON.stringify({ hilo, texto: "hola" }) });
  assert.equal(r.status, 401, "sin llave no se escribe");
  const ana = await llaveNueva("D");
  const beto = await llaveNueva("E");
  r = await foro("", conLlave(ana, { hilo, texto: "¿Cómo se cuenta hasta tres?", alias: "Ana" }));
  assert.equal(r.status, 201, await r.clone().text());
  const { mensaje } = await r.json();
  assert.equal(mensaje.nombre, "Ana");
  r = await foro("", conLlave(ana, { hilo, texto: "x".repeat(2001) }));
  assert.equal(r.status, 400, "largo máximo");
  const lista = await (await foro(`?hilo=${hilo}`)).json();
  assert.deepEqual(lista.mensajes.map((m) => m.texto), ["¿Cómo se cuenta hasta tres?"]);
  r = await foro(`/${mensaje.id}/reportes`, conLlave(beto, { motivo: "spam" }));
  assert.deepEqual(await r.json(), { ok: true, plegado: false }, "una llave recién creada reporta, pero no pliega");
  r = await foro("/reportados", { headers: { authorization: `Bearer ${DUENO}` } });
  assert.equal((await r.json()).mensajes[0].id, mensaje.id, "el dueño ve lo reportado");
  r = await foro(`/${mensaje.id}`, conLlave(beto, null, "DELETE"));
  assert.equal(r.status, 404, "lo de otra persona no se borra");
  r = await foro(`/${mensaje.id}`, conLlave(ana, null, "DELETE"));
  assert.equal(r.status, 200, "quien lo escribió, sí");
  r = await foro("", conLlave(beto, { hilo, texto: "Publicidad" }));
  const otro = (await r.json()).mensaje;
  r = await foro(`/${otro.id}`, { method: "DELETE", headers: { authorization: `Bearer ${DUENO}` } });
  assert.equal(r.status, 200, "y el dueño, con su token");
  assert.deepEqual((await (await foro(`?hilo=${hilo}`)).json()).mensajes.map((m) => m.estado), ["borrado", "borrado"]);

  // Lo de la API vieja ya no está: sin API_ORIGIN, /api/exportar y /api/yo dan 404.
  for (const ruta of ["/api/exportar", "/api/yo"]) assert.equal((await fetch(`${SITIO}${ruta}`)).status, 404, ruta);

  console.log("probar-local: el sitio, la API de avances y el foro andan en wrangler dev con D1 local.");
} catch (e) {
  console.error(salida);
  throw e;
} finally {
  dev.kill("SIGTERM");
  await new Promise((r) => (dev.exitCode !== null ? r() : dev.once("exit", r)));
  rmSync(dir, { recursive: true, force: true });
}
