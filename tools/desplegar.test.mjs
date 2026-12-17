// El despliegue en Cloudflare (tools/desplegar.mjs, docs/cloudflare.md): cuándo hay que volver a desplegar y si el sitio
// entra en los límites de los archivos estáticos de Workers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { caminosClonados, sinActualizar, cambios, decidir, leerDesplegada, revisarRedirects, revisarSitio, reposDeContenido, LIMITES } from "./desplegar.mjs";
import { raiz } from "./carrera.mjs";

const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);

test("cambios: nada si lo desplegado es lo de ahora; si no, qué cambió", () => {
  const ahora = { app: A, repos: { "x/camino": B, "x/base": C } };
  assert.deepEqual(cambios({ ...ahora, armado: "2026-12-16T00:00:00Z" }, ahora), []);
  assert.deepEqual(cambios({ app: A, repos: { "x/camino": C, "x/base": C } }, ahora), ["x/camino: ccccccc → bbbbbbb"]);
  assert.deepEqual(cambios({ app: B, repos: ahora.repos }, ahora), ["app: bbbbbbb → aaaaaaa"]);
  assert.deepEqual(cambios({ app: A, repos: { "x/camino": B } }, ahora), ["x/base: nada → ccccccc"], "un repo nuevo en caminos.json");
});

test("leerDesplegada: «no se pudo leer» es distinto de una version.json", async () => {
  const con = (respuesta) => async () => respuesta;
  const version = { app: A, repos: { "x/camino": B } };
  assert.deepEqual(await leerDesplegada("u", con(Response.json(version))), { ok: true, version });
  assert.deepEqual(await leerDesplegada("u", con(new Response("prohibido", { status: 403 }))), { ok: false, motivo: "u respondió 403" });
  assert.deepEqual(await leerDesplegada("u", con(new Response("no", { status: 404 }))), { ok: false, motivo: "u respondió 404" });
  assert.deepEqual(await leerDesplegada("u", con(new Response("<html>desafío</html>"))), { ok: false, motivo: "u no es JSON" });
  assert.deepEqual(await leerDesplegada("u", con(Response.json({ hola: 1 }))), { ok: false, motivo: "u no tiene la forma de version.json" });
  const sinRed = async () => {
    throw new Error("ENOTFOUND");
  };
  assert.deepEqual(await leerDesplegada("u", sinRed), { ok: false, motivo: "no pude leer u: ENOTFOUND" });
});

test("decidir: si no se pudo leer, el cron avisa y no despliega aunque los commits coincidan o no", () => {
  const ahora = { app: A, repos: { "x/camino": B } };
  const d = decidir({ ok: false, motivo: "u respondió 403" }, ahora);
  assert.equal(d.cambio, false);
  assert.match(d.aviso, /403.*no despliego/);
  assert.deepEqual(decidir({ ok: true, version: ahora }, ahora), { cambio: false, motivo: "nada cambió" });
  assert.deepEqual(decidir({ ok: true, version: { app: A, repos: { "x/camino": C } } }, ahora), { cambio: true, motivo: "x/camino: ccccccc → bbbbbbb" });
});

test("revisarRedirects: el formato y los límites de Workers", () => {
  assert.deepEqual(revisarRedirects("# comentario\n/materias/a /c/tramos/a/ 301\n/materias/a/ /c/tramos/a/ 301\n"), []);
  assert.match(revisarRedirects("/a /b 200\n").join(), /no entiende/);
  const muchas = Array.from({ length: LIMITES.redireccionesFijas + 1 }, (_, i) => `/v/${i} /n/${i}/ 301`).join("\n");
  assert.match(revisarRedirects(muchas).join(), /2001 redirecciones fijas/);
  assert.deepEqual(revisarRedirects("/blog/* /posts/:splat 301\n"), [], "las dinámicas cuentan aparte");
});

test("revisarSitio: un sitio chico pasa; el _redirects que arma astro.config.mjs tiene la forma que lee Workers", () => {
  const dir = mkdtempSync(join(tmpdir(), "desplegar-"));
  try {
    mkdirSync(join(dir, "a"));
    writeFileSync(join(dir, "a/index.html"), "<p>hola</p>");
    writeFileSync(join(dir, "_redirects"), "# Las direcciones de antes\n/materias/x /c/tramos/x/ 301\n/materias/x/ /c/tramos/x/ 301\n");
    assert.deepEqual(revisarSitio(dir), []);
    writeFileSync(join(dir, "_redirects"), "/materias/x\n");
    assert.equal(revisarSitio(dir).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("reposDeContenido: los caminos, las bases y los cursos de caminos.json, con su rama", () => {
  const config = JSON.parse(readFileSync(join(raiz, "caminos.json"), "utf8"));
  const esperados = [...config.caminos, ...config.bases, ...config.capsulas].map((x) => x.repo);
  const lista = reposDeContenido();
  assert.deepEqual(lista.map((x) => x.repo), esperados);
  for (const x of lista) assert.ok(x.rama, `${x.repo} tiene rama`);
});

test("desplegar: los repos van donde los clona traer-carreras, y --actualizar no se repite", () => {
  const config = { caminos: [{ repo: "x/camino", antes: ["y/viejo"] }], bases: [{ repo: "x/base", rama: "otra" }], capsulas: [] };
  const c = caminosClonados(config, "/tmp/repos");
  assert.deepEqual(c.caminos, [{ repo: "x/camino", antes: ["y/viejo"], dir: "/tmp/repos/camino" }]);
  assert.deepEqual(c.bases, [{ repo: "x/base", rama: "otra", dir: "/tmp/repos/base" }]);
  assert.deepEqual(caminosClonados({ carreras: [{ repo: "x/viejo" }] }, "/r").caminos, [{ repo: "x/viejo", dir: "/r/viejo" }], "el formato de antes");
  assert.deepEqual(sinActualizar(["--si-cambio", "--actualizar", "--dry-run"]), ["--si-cambio", "--dry-run"]);
});

test("package.json: npm run desplegar", () => {
  assert.equal(JSON.parse(readFileSync(join(raiz, "package.json"), "utf8")).scripts.desplegar, "node tools/desplegar.mjs desplegar");
});
