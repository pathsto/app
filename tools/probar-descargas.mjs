// Los archivos para bajar de un atajo con lecciones (docs/atajos.md), servidos como en Cloudflare: el motor de `wrangler dev`
// con el sitio armado y sus encabezados, sin el Worker ni la base.
// Uso: node tools/probar-descargas.mjs <carpeta del sitio armado> <carpeta del atajo>
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [DIST, ATAJO] = process.argv.slice(2).map((p) => resolve(p));
const plan = JSON.parse(readFileSync(join(ATAJO, "atajo.json"), "utf8"));
const inicio = `/atajos/${plan.id}/`;
// Lo declarado y el par en inglés de cada Markdown. Se calcula acá, y no con lecciones.mjs, para notar si se publica de más.
const pares = plan.archivos.filter((r) => r.endsWith(".md") && !r.endsWith(".en.md")).map((r) => r.replace(/\.md$/, ".en.md"));
const descargas = [...new Set([...plan.archivos, ...pares])].map((ruta) => ({ ruta, archivo: join(ATAJO, ruta) }));

const dir = mkdtempSync(join(tmpdir(), "descargas-"));
writeFileSync(join(dir, "wrangler.json"), JSON.stringify({ name: "descargas", compatibility_date: "2026-12-01", send_metrics: false, assets: { directory: DIST, html_handling: "auto-trailing-slash", not_found_handling: "404-page" } }));
const wrangler = spawn(process.execPath, [resolve(import.meta.dirname, "../node_modules/wrangler/bin/wrangler.js"), "dev", "--config", join(dir, "wrangler.json"), "--ip", "127.0.0.1", "--port", "0"], { cwd: dir, env: { ...process.env, CI: "1" } });
let salida = "";
const base = await new Promise((listo, falla) => {
  const mirar = (x) => {
    salida += x;
    const url = /Ready on (http:\/\/\S+)/.exec(salida)?.[1];
    if (url) listo(url);
  };
  wrangler.stdout.on("data", mirar);
  wrangler.stderr.on("data", mirar);
  wrangler.on("exit", () => falla(new Error(salida)));
  setTimeout(() => falla(new Error(`wrangler no arrancó: ${salida}`)), 60_000).unref();
});

/** Sin fetch, que normaliza los «..» antes de pedir. */
const pedir = (path) => new Promise((listo, falla) => {
  request(base, { path }, (r) => {
    const partes = [];
    r.on("data", (x) => partes.push(x)).on("end", () => listo({ status: r.statusCode, headers: r.headers, cuerpo: Buffer.concat(partes) }));
  }).on("error", falla).end();
});

try {
  assert.ok(descargas.length);
  for (const { ruta, archivo } of descargas) {
    const { status, headers, cuerpo } = await pedir(`${inicio}archivos/${ruta}`);
    assert.equal(status, 200, ruta);
    assert.deepEqual([headers["content-type"], headers["content-disposition"], headers["x-content-type-options"]], ["text/plain; charset=utf-8", "attachment", "nosniff"], ruta);
    assert.ok(cuerpo.equals(readFileSync(archivo)), `${ruta}: los mismos bytes`);
  }
  // Nada más que lo declarado, ni saliendo de la carpeta.
  const armados = readdirSync(join(DIST, inicio, "archivos"), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  assert.equal(armados.length, descargas.length);
  for (const ruta of ["atajo.json", plan.etapas[0].lecciones[0].lectura, "../atajo.json", "..%2f..%2f..%2f_headers", "%2e%2e/%2e%2e/%2e%2e/%2e%2e/package.json", "no-existe.py"])
    assert.notEqual((await pedir(`${inicio}archivos/${ruta}`)).status, 200, ruta);
  // Todos los enlaces de las páginas llevan a uno que existe. Las páginas siguen siendo HTML.
  const enlaces = new Set();
  for (const pagina of ["", ...plan.etapas.map((e) => `${e.id}/`)].flatMap((p) => [inicio + p, `/en${inicio}${p}`])) {
    const { headers, cuerpo } = await pedir(pagina);
    assert.match(headers["content-type"], /^text\/html/);
    assert.equal(headers["content-disposition"], undefined);
    for (const [, href] of cuerpo.toString().matchAll(/href="(\/atajos\/[^"]*\/archivos\/[^"]*)"/g)) enlaces.add(href);
  }
  assert.ok(enlaces.size);
  for (const href of enlaces) assert.ok(existsSync(join(DIST, href)), href);
  console.log(`ok ${plan.id}: ${descargas.length} descargas, ${enlaces.size} enlazadas`);
} finally {
  wrangler.removeAllListeners("exit");
  wrangler.kill();
  rmSync(dir, { recursive: true, force: true });
}
