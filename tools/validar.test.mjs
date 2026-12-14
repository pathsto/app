import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validarContenido } from "./validar.mjs";

const contenido = resolve(dirname(fileURLToPath(import.meta.url)), "..", "contenido");
const clase1 = "materia-intro-seguridad/clases/01-que-se-protege";

function copia() {
  const dir = mkdtempSync(join(tmpdir(), "gufa-"));
  cpSync(contenido, dir, { recursive: true });
  return dir;
}
function editar(dir, ruta, fn) {
  const p = join(dir, ruta);
  writeFileSync(p, JSON.stringify(fn(JSON.parse(readFileSync(p, "utf8")))));
}

test("el contenido del repo es válido", () => {
  assert.deepEqual(validarContenido(contenido).errores, []);
});

test("rechaza un tipo de paso desconocido", () => {
  const dir = copia();
  editar(dir, `${clase1}/clase.json`, (c) => ({ ...c, pasos: [...c.pasos, { id: "x", tipo: "video_propio" }] }));
  assert.ok(validarContenido(dir).errores.length > 0);
  rmSync(dir, { recursive: true });
});

test("rechaza un archivo que no existe", () => {
  const dir = copia();
  editar(dir, `${clase1}/clase.json`, (c) => { c.pasos[1].archivo = "no-existe.md"; return c; });
  assert.match(validarContenido(dir).errores.join("\n"), /no-existe\.md/);
  rmSync(dir, { recursive: true });
});

test("rechaza un recurso sin ficha", () => {
  const dir = copia();
  editar(dir, `${clase1}/clase.json`, (c) => { c.pasos[2].ref = "fantasma"; return c; });
  assert.match(validarContenido(dir).errores.join("\n"), /fantasma/);
  rmSync(dir, { recursive: true });
});

test("rechaza un ciclo de correlativas", () => {
  const dir = copia();
  editar(dir, "carrera-ciberseguridad/carrera.json", (c) => {
    c.materias.find((m) => m.id === "programacion").requiere = ["arquitectura-so"];
    return c;
  });
  assert.match(validarContenido(dir).errores.join("\n"), /ciclo/);
  rmSync(dir, { recursive: true });
});

test("rechaza una opción correcta fuera de rango", () => {
  const dir = copia();
  editar(dir, `${clase1}/autoevaluacion.json`, (a) => { a.preguntas[0].correcta = 9; return a; });
  assert.match(validarContenido(dir).errores.join("\n"), /no existe/);
  rmSync(dir, { recursive: true });
});
