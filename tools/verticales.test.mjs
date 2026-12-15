// Verticales: cómo se agrupan las carreras en la portada y qué valida el esquema.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { agruparPorVertical, avisosDeVerticales } from "./verticales.mjs";
import { validarContenido } from "./validar.mjs";
import { aplicar, huellaJson } from "./idiomas.mjs";

const ejemplo = join(dirname(fileURLToPath(import.meta.url)), "ejemplo");
// La carrera de ejemplo usa materias comunes de la base de ejemplo: el validador las busca en BASES.
process.env.BASES = join(dirname(fileURLToPath(import.meta.url)), "ejemplo-base");
const tec = { id: "tecnologia", nombre: "Tecnología" };
const salud = { id: "salud", nombre: "Salud" };
const ids = (grupos) => grupos.map((g) => [g.id, g.carreras.map((c) => c.id)]);

test("agrupa por vertical en el orden en que aparece cada una", () => {
  const grupos = agruparPorVertical([
    { id: "ciber", vertical: tec },
    { id: "enfermeria", vertical: salud },
    { id: "datos", vertical: tec },
  ]);
  assert.deepEqual(ids(grupos), [["tecnologia", ["ciber", "datos"]], ["salud", ["enfermeria"]]]);
  assert.deepEqual(grupos.map((g) => g.nombre), ["Tecnología", "Salud"]);
});

test("las carreras sin vertical van a un último grupo sin id ni nombre", () => {
  const grupos = agruparPorVertical([{ id: "suelta" }, { id: "ciber", vertical: tec }, { id: "otra" }]);
  assert.deepEqual(ids(grupos), [["tecnologia", ["ciber"]], [null, ["suelta", "otra"]]]);
  assert.equal(grupos.at(-1).nombre, null);
});

test("si ninguna carrera dice su vertical, queda un solo grupo con todas", () => {
  assert.deepEqual(ids(agruparPorVertical([{ id: "a" }, { id: "b" }])), [[null, ["a", "b"]]]);
  assert.deepEqual(agruparPorVertical([]), []);
});

test("el id agrupa: con otro nombre va al mismo grupo, con el nombre de la primera, y el validador avisa", () => {
  const otra = { id: "tecnologia", nombre: "Tecnologia" };
  const grupos = agruparPorVertical([{ id: "a", vertical: tec }, { id: "b", vertical: otra }]);
  assert.deepEqual(ids(grupos), [["tecnologia", ["a", "b"]]]);
  assert.equal(grupos[0].nombre, "Tecnología");
  const avisos = avisosDeVerticales([{ dir: "/a", vertical: tec }, { dir: "/b", vertical: otra }, { dir: "/c" }]);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /\/b: la vertical tecnologia se llama "Tecnologia", y en \/a "Tecnología"/);
  assert.deepEqual(avisosDeVerticales([{ dir: "/a", vertical: tec }, { dir: "/b", vertical: tec }]), []);
});

function conVertical(vertical) {
  const dir = mkdtempSync(join(tmpdir(), "gufa-vertical-"));
  cpSync(ejemplo, dir, { recursive: true });
  const ruta = join(dir, "carrera.json");
  const c = JSON.parse(readFileSync(ruta, "utf8"));
  if (vertical === undefined) delete c.vertical;
  else c.vertical = vertical;
  writeFileSync(ruta, JSON.stringify(c));
  return dir;
}

test("el esquema acepta una vertical con id y nombre, y una carrera sin vertical", () => {
  for (const v of [tec, undefined]) {
    const dir = conVertical(v);
    assert.deepEqual(validarContenido(dir).errores, []);
    rmSync(dir, { recursive: true });
  }
});

test("el esquema rechaza una vertical como texto, sin nombre o con un id que no sirve de dirección", () => {
  for (const v of ["Tecnología", { id: "tecnologia" }, { id: "Tecnología", nombre: "Tecnología" }, { id: "x", nombre: "" }, { ...tec, color: "azul" }]) {
    const dir = conVertical(v);
    assert.match(validarContenido(dir).errores.join("\n"), /carrera\.json\/vertical/, JSON.stringify(v));
    rmSync(dir, { recursive: true });
  }
});

test("el nombre de la vertical se traduce como los demás textos de carrera.json, y el id no", () => {
  const c = JSON.parse(readFileSync(join(ejemplo, "carrera.json"), "utf8"));
  const en = JSON.parse(readFileSync(join(ejemplo, "carrera.en.json"), "utf8"));
  assert.deepEqual(aplicar("carrera", c, en).vertical, { id: "pruebas", nombre: "Testing" });
  // cambiar el nombre deja vieja la traducción; cambiar el id no
  assert.notEqual(huellaJson("carrera", c), huellaJson("carrera", { ...c, vertical: { ...c.vertical, nombre: "Otra" } }));
  assert.equal(huellaJson("carrera", c), huellaJson("carrera", { ...c, vertical: { ...c.vertical, id: "otra" } }));
});
