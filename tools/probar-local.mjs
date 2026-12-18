// Prueba de punta a punta del Worker como corre en Cloudflare, pero en esta máquina y sin Docker: aplica las migraciones a
// una D1 local nueva, levanta `wrangler dev` con el sitio ya armado (site/dist) y prueba que las páginas respondan, que la
// API guarde, lea, reemplace y borre un bulto cifrado, y que lo de la API vieja ya no exista sin API_ORIGIN.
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
  ["dev", "--port", String(PUERTO), "--ip", "127.0.0.1", "--local-upstream", `127.0.0.1:${PUERTO}`, "--persist-to", dir, "--var", "API_ORIGIN:", "--var", `SITE_URL:${SITIO}`, "--show-interactive-dev-session=false"],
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

  // Las páginas: la portada y la de llevar el avance, en los dos idiomas.
  for (const ruta of ["/", "/avance/", "/en/avance/", "/mi-avance/"]) {
    const r = await fetch(`${SITIO}${ruta}`);
    assert.equal(r.status, 200, `GET ${ruta}`);
    assert.match(await r.text(), /<html/);
  }
  assert.match(await (await fetch(`${SITIO}/avance/`)).text(), /data-llevar/);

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

  // Lo de la API vieja ya no está: sin API_ORIGIN, /api/exportar y /api/yo dan 404.
  for (const ruta of ["/api/exportar", "/api/yo"]) assert.equal((await fetch(`${SITIO}${ruta}`)).status, 404, ruta);

  console.log("probar-local: el sitio y la API de avances andan en wrangler dev con D1 local.");
} catch (e) {
  console.error(salida);
  throw e;
} finally {
  dev.kill("SIGTERM");
  await new Promise((r) => (dev.exitCode !== null ? r() : dev.once("exit", r)));
  rmSync(dir, { recursive: true, force: true });
}
