// El servidor de las pruebas de navegador, con pedidos de verdad y archivos ficticios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { servidor } from "./servidor.mjs";

test("el servidor de las pruebas da su carpeta y ninguna otra", async (t) => {
  const base = mkdtempSync(join(tmpdir(), "servidor-"));
  t.after(() => rmSync(base, { recursive: true }));
  for (const c of ["dist/clase", "dist-vecina"]) mkdirSync(join(base, c), { recursive: true });
  writeFileSync(join(base, "dist/index.html"), "portada");
  writeFileSync(join(base, "dist/clase/index.html"), "clase");
  writeFileSync(join(base, "dist/a.js"), "script");
  writeFileSync(join(base, "dist-vecina/secreto.txt"), "vecina");
  symlinkSync(join(base, "dist-vecina"), join(base, "dist/enlace"));

  const srv = await servidor(join(base, "dist"));
  t.after(() => srv.close());
  // http.request manda la dirección tal cual; fetch le sacaría los «..» antes de pedirla.
  const pedir = (path) => new Promise((ok, mal) => {
    request({ host: "127.0.0.1", port: srv.address().port, path, agent: false }, async (res) => {
      let cuerpo = "";
      for await (const c of res) cuerpo += c;
      ok([res.statusCode, res.headers["content-type"], cuerpo]);
    }).on("error", mal).end();
  });

  for (const d of ["/..%2fdist-vecina/secreto.txt", "/../dist-vecina/secreto.txt", "/%2e%2e%2fdist-vecina%2fsecreto.txt", "/enlace/secreto.txt", "/no-esta/", "/a.js/", "/a.js/?x=1", "/index.html/", "/%", "/%00"]) {
    assert.deepEqual(await pedir(d), [404, undefined, ""], d);
  }
  // Después de todo eso, sigue dando el sitio.
  assert.deepEqual(await pedir("/?x=1"), [200, "text/html; charset=utf-8", "portada"]);
  for (const d of ["/clase/", "/clase", "/clase/?volver=/a/", "/clase/index.html"]) assert.deepEqual(await pedir(d), [200, "text/html; charset=utf-8", "clase"], d);
  assert.deepEqual(await pedir("/a.js"), [200, "text/javascript", "script"]);
});
