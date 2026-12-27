// Los archivos para bajar de un atajo con lecciones (docs/atajos.md), servidos como en Cloudflare: el motor de `wrangler dev`
// con el sitio armado y sus encabezados, sin el Worker ni la base.
// Uso: node tools/probar-descargas.mjs <carpeta del sitio armado> <carpeta del atajo>
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { comoCloudflare } from "./fixtures/como-cloudflare.mjs";

const [DIST, ATAJO] = process.argv.slice(2).map((p) => resolve(p));
const plan = JSON.parse(readFileSync(join(ATAJO, "atajo.json"), "utf8"));
const inicio = `/atajos/${plan.id}/`;
// Lo declarado y el par en inglés de cada Markdown. Se calcula acá, y no con lecciones.mjs, para notar si se publica de más.
const pares = plan.archivos.filter((r) => r.endsWith(".md") && !r.endsWith(".en.md")).map((r) => r.replace(/\.md$/, ".en.md"));
const descargas = [...new Set([...plan.archivos, ...pares])].map((ruta) => ({ ruta, archivo: join(ATAJO, ruta) }));

const { pedir, cerrar } = await comoCloudflare(DIST);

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
  cerrar();
}
