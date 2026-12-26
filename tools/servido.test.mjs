// Lo que puede leer un servidor local de las herramientas, con archivos ficticios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { archivoServido } from "./servido.mjs";

test("un servidor local lee su carpeta y ninguna otra", (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "servido-")));
  t.after(() => rmSync(base, { recursive: true }));
  const escribir = (ruta, texto) => (mkdirSync(join(base, ruta, ".."), { recursive: true }), writeFileSync(join(base, ruta), texto));
  escribir("dist/index.html", "portada");
  escribir("dist/explorar/index.html", "explorar");
  escribir("dist/con espacio/ñ.js", "script");
  mkdirSync(join(base, "dist/vacia"));
  escribir("dist-vecina/index.html", "vecina");
  escribir("dist-vecina/secreto.txt", "vecina");
  escribir("afuera.txt", "afuera");
  symlinkSync(join(base, "afuera.txt"), join(base, "dist/enlace.txt"));
  symlinkSync(join(base, "dist-vecina"), join(base, "dist/enlace"));
  symlinkSync(join(base, "dist"), join(base, "atajo"));

  const dist = join(base, "dist");
  const leer = (d, carpeta = dist) => ((a) => a && readFileSync(a, "utf8"))(archivoServido(carpeta, d));
  for (const [d, texto] of [["/", "portada"], ["/?x=1#y", "portada"], ["/index.html", "portada"], ["/explorar/", "explorar"], ["/explorar", "explorar"], ["/con%20espacio/%C3%B1.js", "script"], ["/explorar/..%2findex.html", "portada"]]) assert.equal(leer(d), texto, d);
  assert.equal(leer("/explorar/", join(base, "atajo")), "explorar", "la carpeta puede ser un enlace");
  assert.equal(leer("/explorar/", `${dist}/`), "explorar", "o terminar en barra");

  for (const d of [
    "/..%2fdist-vecina/index.html", "/..%2fdist-vecina/", "/..%2fdist-vecina%2fsecreto.txt", "/%2e%2e%2fdist-vecina/secreto.txt", "/explorar/..%2f..%2fdist-vecina/secreto.txt",
    "/..%2fafuera.txt", "/../afuera.txt", "/..%2f", "/..%2f..%2f..%2f..%2f..%2f..%2f..%2fetc%2fpasswd", "//etc/passwd", "/%2fetc%2fpasswd",
    "/enlace.txt", "/enlace/", "/enlace/secreto.txt", "/vacia/", "/no-esta.html", "/%", "/%00", "/index.html%00.js",
  ]) assert.equal(archivoServido(dist, d), undefined, d);
});
