import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { leerLecciones } from "./lecciones.mjs";
import { estadoTraducciones } from "./idiomas.mjs";
import { validarContenido } from "./validar.mjs";

const ejemplo = join(import.meta.dirname, "fixtures/atajo");
function copia(t) {
  const dir = mkdtempSync(join(tmpdir(), "lecciones-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(ejemplo, dir, { recursive: true });
  return dir;
}
const leer = (dir, individual) => leerLecciones({ ...JSON.parse(readFileSync(join(dir, "capsulas.json"))), dir }, individual);
const guardar = (dir, datos) => writeFileSync(join(dir, "lecciones.json"), JSON.stringify(datos));

test("solo unidades y NN escritos, lectura o práctica completa, sin duplicados", (t) => {
  const dir = copia(t);
  const lectura = { lectura: "caso.md" };
  const par = { practica: "hacer/reto.md", solucion: "hacer/comparar.md" };
  for (const datos of [null, [], {}, { otra: { "01": lectura } }, { contar: {} }, { contar: { 1: lectura } }, { contar: { "03": lectura } }]) {
    guardar(dir, datos);
    assert.throws(() => leer(dir));
  }
  for (const parte of [{}, [], { otra: "caso.md" }, { practica: par.practica }, { ...lectura, solucion: par.solucion }, { ...par, solucion: par.practica }]) {
    guardar(dir, { contar: { "01": parte } });
    assert.throws(() => leer(dir));
  }
  guardar(dir, { contar: { "02": { ...lectura, ...par } } });
  assert.deepEqual(validarContenido(dir).errores, []);
  guardar(dir, { contar: { "02": par } });
  assert.equal(leer(dir).documentos.size, 2);
  rmSync(join(dir, "lecciones.json"));
  assert.equal(leer(dir).documentos.size, 0);
});

test("rutas locales completas, sin regiones, protocolos ni enlaces simbólicos", (t) => {
  const dir = copia(t);
  for (const ruta of [null, 4, "/a.md", "../a.md", "https://a.md", "a\\b.md", "caso.md#parte", "caso.en.md", "capsulas.json", "falta.md"]) {
    guardar(dir, { contar: { "01": { lectura: ruta } } });
    assert.throws(() => leer(dir));
  }
  for (const nombre of ["lecciones.json", "hacer", "caso.md", "caso.en.md"]) {
    const otro = copia(t);
    rmSync(join(otro, nombre), { recursive: true });
    symlinkSync(join(ejemplo, nombre), join(otro, nombre));
    assert.match(validarContenido(otro).errores.join(), /simbólico/);
    assert.deepEqual(validarContenido(otro, undefined, [], false).errores, []);
    assert.ok(!estadoTraducciones(otro).some((u) => u.tipo === "lecciones"));
  }
});

test("el piloto exige el par EN y la huella, e informa cambios de original", (t) => {
  const dir = copia(t);
  const estado = () => estadoTraducciones(dir).find((u) => u.tipo === "lecciones");
  assert.equal(estado().alDia, 3);
  writeFileSync(join(dir, "caso.md"), "Otro ejemplo");
  assert.equal(estado().desactualizadas, 1);
  assert.match(validarContenido(dir).avisos.join(), /caso.md cambió/);
  writeFileSync(join(dir, "caso.en.md"), "Example");
  assert.match(validarContenido(dir).errores.join(), /original/);
  rmSync(join(dir, "caso.en.md"));
  assert.equal(estado().faltan, 1);
  assert.match(validarContenido(dir).errores.join(), /caso.en.md/);
});

test("Markdown sin HTML, medios, URL externas ni atajos a soluciones, con código intacto", (t) => {
  const dir = copia(t);
  for (const texto of ["<script>alert(1)</script>", "![foto](x.png)", "[x](javascript:alert(1))", "[x](//example.org)", "[x](hacer/comparar.en.md)", "[x](#c-09)", "[x](../a.md)", " "]) {
    writeFileSync(join(dir, "caso.md"), texto);
    assert.throws(() => leer(dir), /caso.md/);
  }
  writeFileSync(join(dir, "hacer/reto.md"), "[Caso](../caso.md) [Datos](../recursos.json) [Fin](#cap-fin)");
  writeFileSync(join(dir, "caso.md"), "`a == b == c`\n\n```js\nif (a == b && c == d) x = '<script>';\n```");
  const docs = leer(dir, false).documentos;
  assert.match(docs.get("caso.md").es, /a == b &amp;&amp; c == d.*&lt;script&gt;/);
  assert.match(docs.get("caso.md").es, /<code>a == b == c<\/code>/);
  assert.match(docs.get("hacer/reto.md").es, /href="#c-01".*blob\/main\/atajos\/taller-ficticio\/recursos.json.*href="#cap-fin"/);
  assert.match(leer(dir).documentos.get("hacer/reto.md").es, /blob\/main\/recursos.json/);
});
