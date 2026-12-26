// El nivel de una clase (docs/formato.md): una que se ve siempre no puede requerir una de profundizar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { huellaJson, aplicar, extraer, revisar } from "./idiomas.mjs";
import { erroresDeNivel } from "./niveles.mjs";
import { validarContenido } from "./validar.mjs";
import { generarIndice } from "./indice.mjs";
import { horasSinProfundizar } from "../site/src/lib/niveles.ts";

const tools = import.meta.dirname;
const TRAMO = "tramos/contar/tramo.json";
const CLASE1 = "tramos/contar/clases/01-contar-renglones/clase.json";
const CLASE3 = "tramos/contar/clases/03-figuras-y-formulas/clase.json";
const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));

/** Copias del camino y de la base de ejemplo, con estos niveles por número de clase de «contar» y estos requisitos. */
function validar(t, { niveles = {}, requiere = {}, enBase = {} }) {
  const tmp = mkdtempSync(join(tmpdir(), "niveles-"));
  t.after(() => rmSync(tmp, { recursive: true }));
  const [camino, base] = ["ejemplo", "ejemplo-base"].map((x) => { cpSync(join(tools, x), join(tmp, x), { recursive: true }); return join(tmp, x); });
  const editar = (ruta, fn) => { const x = leer(ruta); fn(x); writeFileSync(ruta, JSON.stringify(x)); };
  editar(join(camino, TRAMO), (m) => { for (const c of m.clases) if (niveles[c.numero]) c.nivel = niveles[c.numero]; });
  for (const [ruta, r] of Object.entries(requiere)) editar(join(camino, ruta), (c) => { c.requiere = r; });
  if (enBase.nivel) editar(join(base, "materias/leer/materia.json"), (m) => { m.clases[0].nivel = enBase.nivel; });
  if (enBase.tramo) editar(join(base, "materias/leer/materia.json"), enBase.tramo);
  if ("requiere" in enBase) editar(join(base, "materias/leer/clases/01-leer-un-aviso/clase.json"), (c) => { c.requiere = enBase.requiere; });
  const plan = leer(join(base, "base.json"));
  const bases = [{ dir: base, repo: plan.repo, base: { ...plan, materias: plan.tramos ?? plan.materias } }];
  return { ...validarContenido(camino, undefined, bases), deBase: () => validarContenido(base, undefined, bases) };
}
const deNivel = ({ errores }) => errores.filter((e) => /profundizar/.test(e));

test("sin niveles, todo sigue como antes; esencial y profundizar valen, y otro valor no", (t) => {
  assert.deepEqual(validar(t, {}).errores, []);
  assert.deepEqual(validar(t, { niveles: { 1: "esencial", 3: "profundizar" } }).errores, []);
  assert.match(validar(t, { niveles: { 1: "avanzada" } }).errores.join("\n"), /tramo\.json\/clases\/0\/nivel: el nivel de una clase tiene que ser "esencial" o "profundizar", y es "avanzada"/);
});

test("rechaza una clase visible que requiere una de profundizar, y dice cuáles", (t) => {
  for (const [nivel, dice] of [["esencial", /contar\/03 es esencial y requiere contar\/01, que es para profundizar/], [undefined, /contar\/03 no tiene nivel, así que se ve siempre, y requiere contar\/01, que es para profundizar/]]) {
    const errores = deNivel(validar(t, { niveles: { 1: "profundizar", 3: nivel }, requiere: { [CLASE3]: ["contar/01"] } }));
    assert.equal(errores.length, 1, errores.join("\n"));
    assert.match(errores[0], dice);
  }
  // Una planificada también tiene nivel.
  assert.equal(deNivel(validar(t, { niveles: { 2: "profundizar" }, requiere: { [CLASE3]: ["contar/02"] } })).length, 1);
});

test("una de profundizar puede requerir cualquiera", (t) => {
  assert.deepEqual(validar(t, { niveles: { 1: "profundizar", 3: "profundizar" }, requiere: { [CLASE3]: ["contar/01"] } }).errores, []);
  assert.deepEqual(validar(t, { niveles: { 1: "esencial", 3: "profundizar" }, requiere: { [CLASE3]: ["contar/01"] } }).errores, []);
});

test("sigue la cadena por un tramo común de la base", (t) => {
  // Directo a una clase de la base.
  assert.match(deNivel(validar(t, { requiere: { [CLASE1]: ["leer/01"] }, enBase: { nivel: "profundizar" } })).join("\n"), /contar\/01 .*requiere leer\/01, que es para profundizar/);
  // La de la base, visible, está en el medio: el camino dice los dos errores, porque la base sola no conoce contar/03.
  const r = validar(t, { niveles: { 3: "profundizar" }, requiere: { [CLASE1]: ["leer/01"] }, enBase: { requiere: ["contar/03"] } });
  const errores = deNivel(r);
  assert.equal(errores.length, 2, errores.join("\n"));
  assert.match(errores.join("\n"), /contar\/01 .*a través de otras \(contar\/01 → leer\/01 → contar\/03\).*cambiá el nivel de contar\/03 o sacá uno de los requisitos/);
  assert.match(errores.join("\n"), /materia\.json: leer\/01 .*requiere contar\/03, que es para profundizar/);
  assert.deepEqual(deNivel(r.deBase()), []);
});

test("un error que queda dentro de la base lo dice la base, una sola vez", (t) => {
  const r = validar(t, { enBase: { requiere: ["leer/02"], tramo: (m) => m.clases.push({ numero: 2, titulo: "Otra", nivel: "profundizar" }) } });
  assert.match(deNivel(r.deBase()).join("\n"), /leer\/01 .*requiere leer\/02, que es para profundizar/);
  assert.deepEqual(deNivel(r), []);
  // Y no tapa otro que sale de la base, en cualquier orden.
  for (const requiere of [["leer/02", "contar/03"], ["contar/03", "leer/02"]]) {
    const errores = deNivel(validar(t, { niveles: { 3: "profundizar" }, enBase: { requiere, tramo: (m) => m.clases.push({ numero: 2, titulo: "Otra", nivel: "profundizar" }) } }));
    assert.equal(errores.length, 1, errores.join("\n"));
    assert.match(errores[0], /leer\/01 .*requiere contar\/03, que es para profundizar/);
  }
});

test("un JSON de la base con otra forma no hace caer la validación del camino", (t) => {
  for (const requiere of [5, true, { a: 1 }, "contar/03", null]) assert.deepEqual(deNivel(validar(t, { requiere: { [CLASE1]: ["leer/01"] }, enBase: { requiere } })), []);
  for (const clases of [5, [null, 5, "x"]]) assert.deepEqual(deNivel(validar(t, { enBase: { tramo: (m) => { m.clases = clases; } } })), []);
});

test("la cadena puede ser larga, tener ciclos y nombrar clases que no están", () => {
  const clases = (xs) => new Map(Object.entries(xs).map(([id, [nivel, ...requiere]]) => [id, { nivel, requiere, ruta: "tramo.json" }]));
  const errores = erroresDeNivel(clases({ "a/01": [undefined, "a/02"], "a/02": ["esencial", "a/03", "a/01"], "a/03": [undefined, "a/04", "x/99"], "a/04": ["profundizar", "a/05"], "a/05": ["esencial"] }));
  assert.equal(errores.length, 3);
  assert.match(errores[0], /a\/01 → a\/02 → a\/03 → a\/04/);
  assert.match(errores[2], /a\/03 .* y requiere a\/04, que/);
  assert.deepEqual(erroresDeNivel(clases({ "a/01": [undefined, "a/02"], "a/02": [undefined, "a/01", "x/99"] })), []);
  // Un ciclo que no pasa por la primera.
  assert.deepEqual(erroresDeNivel(clases({ "a/01": [undefined, "a/02"], "a/02": [undefined, "a/03"], "a/03": [undefined, "a/02"] })), []);
});

test("el nivel no se traduce: no cambia la huella, no sale en la plantilla y en la traducción se ignora con un aviso", () => {
  const original = leer(join(tools, "ejemplo", TRAMO));
  const conNivel = { ...original, clases: original.clases.map((c) => ({ ...c, nivel: "profundizar" })) };
  assert.equal(huellaJson("materia", conNivel), huellaJson("materia", original));
  assert.doesNotMatch(JSON.stringify(extraer("materia", conNivel)), /nivel|profundizar/);
  const traduccion = { clases: { 1: { titulo: "Counting lines", nivel: "esencial" } } };
  const { errores, avisos } = revisar("materia", conNivel, traduccion);
  assert.deepEqual(errores, []);
  assert.match(avisos.join("\n"), /clases\.1\.nivel no es un texto que se traduzca, y se ignora/);
  assert.deepEqual(aplicar("materia", conNivel, traduccion).clases.map((c) => c.nivel), ["profundizar", "profundizar", "profundizar"]);
});

test("las horas del tramo sin las de profundizar: resta lo que llevan, y de una sin escribir, su parte", () => {
  assert.equal(horasSinProfundizar(10, [{ minutos: 60 }, { minutos: 120, nivel: "profundizar" }]), 8);
  assert.equal(horasSinProfundizar(10, [{}, { nivel: "profundizar" }]), 5);
  assert.equal(horasSinProfundizar(2, [{ minutos: 5 }, { minutos: 300, nivel: "profundizar" }]), 1, "nunca menos de una");
  assert.equal(horasSinProfundizar(undefined, [{ minutos: 60 }]), undefined);
  assert.equal(horasSinProfundizar(10, [{ minutos: 60, nivel: "profundizar" }]), undefined, "sin clases a la vista no hay tiempo");
});

test("el índice lleva el nivel si la clase lo dice", (t) => {
  const tmp = mkdtempSync(join(tmpdir(), "niveles-"));
  t.after(() => rmSync(tmp, { recursive: true }));
  cpSync(join(tools, "ejemplo"), tmp, { recursive: true });
  const m = leer(join(tmp, TRAMO));
  m.clases[2].nivel = "profundizar";
  writeFileSync(join(tmp, TRAMO), JSON.stringify(m));
  assert.deepEqual(generarIndice(tmp).materias.find((x) => x.id === "contar").clases.map((c) => c.nivel), [undefined, undefined, "profundizar"]);
  assert.deepEqual(validarContenido(tmp, undefined, []).errores.filter((e) => !/base-ficticia/.test(e)), []);
});
