import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { raiz } from "./carrera.mjs";
import { TRABAJOS, huella, problemasDeCobertura, problemasDeTrabajos, repartir } from "./partes.mjs";

const pruebas = Array.from({ length: 20 }, (_, i) => `clase /camino/tramos/uno/${i}/`);
const plan = { clases: 20, pruebas };
const registros = (de = 6) =>
  Array.from({ length: de }, (_, i) => ({ parte: i + 1, de, huella: huella(pruebas), segundos: 1, hechas: repartir(pruebas, i + 1, de), fallas: [] }));

test("el reparto es siempre el mismo y entre todas las partes está todo, una vez, para cualquier cantidad", () => {
  for (const de of [1, 2, 5, 6, 10, 19, 25]) {
    const partes = registros(de).map((r) => r.hechas);
    assert.deepEqual(partes, registros(de).map((r) => r.hechas));
    assert.deepEqual(partes.flat().sort(), [...pruebas].sort());
    assert.ok(Math.max(...partes.map((p) => p.length)) - Math.min(...partes.map((p) => p.length)) <= 1);
    assert.deepEqual(problemasDeCobertura(plan, registros(de)), []);
  }
  for (const [parte, de] of [[0, 6], [7, 6], [NaN, 6], [1, 0], [1.5, 6]]) assert.throws(() => repartir(pruebas, parte, de));
});

test("la cobertura falla si falta una parte, una prueba, sobra, se repite, falla o sale de otra lista", () => {
  const casos = [
    [(r) => r.pop(), /falta la parte 6 de 6/],
    [(r) => r.splice(2, 1), /falta la parte 3 de 6/],
    [(r) => r[1].hechas.pop(), /no se hizo/],
    [(r) => r[1].hechas.push("otra /cosa/"), /no está en el plan/],
    [(r) => r[1].hechas.push(r[0].hechas[0]), /se hizo más de una vez/],
    [(r) => r.push(structuredClone(r[0])), /la parte 1 está más de una vez/],
    [(r) => r[3].fallas.push("/x/"), /la parte 4 tiene 1 falla/],
    [(r) => (r[3].huella = huella([...pruebas].reverse())), /otra lista/],
    [(r) => (r[3].de = 5), /es de 5 y no de 6/],
    [(r) => r.forEach((x) => (x.de = 5)), /hay 6 partes y tendría que haber 5/],
    [(r) => r.forEach((x) => delete x.de), /tendría que haber undefined/],
    [(r) => r.splice(0), /no hay ninguna parte/],
  ];
  for (const [romper, esperado] of casos) {
    const r = registros();
    romper(r);
    assert.match(problemasDeCobertura(plan, r).join("\n"), esperado);
  }
  assert.notDeepEqual(problemasDeCobertura({ pruebas: [] }, registros()), []);
});

test("los trabajos: solo vale success, y no puede faltar ninguno", () => {
  const bien = Object.fromEntries(TRABAJOS.map((t) => [t, { result: "success" }]));
  assert.deepEqual(problemasDeTrabajos(bien), []);
  for (const t of TRABAJOS) {
    for (const result of ["failure", "cancelled", "skipped", undefined]) assert.equal(problemasDeTrabajos({ ...bien, [t]: { result } }).length, 1);
    const { [t]: _, ...sin } = bien;
    assert.equal(problemasDeTrabajos(sin).length, 1);
  }
});

test("las órdenes que usa el CI salen con error", () => {
  const dir = mkdtempSync(join(tmpdir(), "partes-"));
  const correr = (args, env = {}) => spawnSync(process.execPath, [join(raiz, "tools/partes.mjs"), ...args], { env: { ...process.env, ...env } }).status;
  try {
    const archivo = join(dir, "..", `${dir.split("/").at(-1)}-plan.json`);
    writeFileSync(archivo, JSON.stringify(plan));
    for (const r of registros()) writeFileSync(join(dir, `parte-${r.parte}.json`), JSON.stringify(r));
    assert.equal(correr(["completo", archivo, dir]), 0);
    rmSync(join(dir, "parte-4.json"));
    assert.equal(correr(["completo", archivo, dir]), 1);
    rmSync(archivo);
    assert.notEqual(correr(["completo", archivo, dir]), 0);
    const bien = Object.fromEntries(TRABAJOS.map((t) => [t, { result: "success" }]));
    assert.equal(correr(["trabajos"], { NEEDS: JSON.stringify(bien) }), 0);
    assert.equal(correr(["trabajos"], { NEEDS: JSON.stringify({ ...bien, recorrido: { result: "cancelled" } }) }), 1);
    assert.equal(correr(["trabajos"], { NEEDS: "{}" }), 1);
    assert.notEqual(correr([]), 0);
    // Llamado por un enlace simbólico también controla.
    symlinkSync(join(raiz, "tools"), join(dir, "enlace"));
    assert.equal(spawnSync(process.execPath, [join(dir, "enlace/partes.mjs"), "trabajos"], { env: { ...process.env, NEEDS: "{}" } }).status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("en ci.yml, «Tests y sitio» espera a todos y corre siempre", () => {
  const ci = readFileSync(join(raiz, ".github/workflows/ci.yml"), "utf8");
  const trabajo = /^  app:\n([\s\S]*?)(?=^  \S)/m.exec(ci)[1];
  assert.match(trabajo, /^    name: Tests y sitio$/m);
  assert.match(trabajo, /^    if: always\(\)$/m);
  assert.deepEqual(/^    needs: \[(.*)\]$/m.exec(trabajo)[1].split(", "), TRABAJOS);
  // Las partes van de 1 al total, sin huecos.
  const partes = /^        parte: \[(.*?)\]/m.exec(ci)[1].split(", ").map(Number);
  assert.deepEqual(partes, partes.map((_, i) => i + 1));
});

test("ci.yml corre cada prueba de navegador, una sola vez", () => {
  const ci = readFileSync(join(raiz, ".github/workflows/ci.yml"), "utf8");
  const pruebas = readdirSync(join(raiz, "tools")).filter((f) => /^probar-.*\.mjs$/.test(f) && !f.endsWith(".test.mjs"));
  // La del contenido real va dos veces más: la lista del plan y las partes.
  const veces = (f) => [...ci.matchAll(new RegExp(`^ +(- )?(run: )?node tools/${f.replaceAll(".", "\\.")}(?= |$)(.*)$`, "gm"))].filter((m) => !/ --(listar|plan) /.test(m[3])).length;
  assert.deepEqual(pruebas.filter((f) => veces(f) !== 1).map((f) => [f, veces(f)]), []);
});

test("en ci.yml, cada grupo del sitio de ejemplo tiene sus pruebas y las corre", () => {
  const ci = readFileSync(join(raiz, ".github/workflows/ci.yml"), "utf8");
  const [matriz, pasos] = /^  ejemplo:\n([\s\S]*?)(?=^  \S)/m.exec(ci)[1].split(/^    steps:$/m);
  const grupos = matriz.split(/^          - grupo: /m).slice(1).map((g) => g.split("\n"));
  assert.ok(grupos.length > 1);
  assert.equal(new Set(grupos.map(([nombre]) => nombre)).size, grupos.length);
  for (const [nombre, clave, ...lineas] of grupos) {
    assert.equal(clave, "            pruebas: |", nombre);
    const suyas = lineas.filter((l) => l.trim());
    assert.ok(suyas.length, nombre);
    // Solo pruebas, sin nada que tape una falla (|| true, ; o un &).
    for (const l of suyas) assert.match(l.replace(/ +#.*$/, ""), /^              node tools\/probar-[\w-]+\.mjs( [\w./-]+)*$/, nombre);
  }
  // El paso las corre siempre, en todos los grupos, y si una falla, falla.
  assert.match(pasos, /^ {8}run: \$\{\{ matrix\.pruebas \}\}$/m);
  assert.doesNotMatch(matriz + pasos, /^ *(- )?(if|continue-on-error|shell|exclude|max-parallel):/m);
});
