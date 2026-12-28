// El índice de cada repo de contenido (tools/indice.mjs, docs/indice.md): qué trae, que cumple su esquema, que la huella
// de una clase cambia con cualquier archivo suyo y que el validador avisa si el indice.json de un repo quedó viejo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import Ajv2020 from "ajv/dist/2020.js";
import { generarIndice, revisarIndice, huellaCarpeta, comoTexto } from "./indice.mjs";
import { validarContenido } from "./validar.mjs";

const tools = dirname(fileURLToPath(import.meta.url));
const ejemplo = join(tools, "ejemplo");
const ejemploBase = join(tools, "ejemplo-base");
const esquema = new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(readFileSync(join(tools, "../schemas/indice.schema.json"), "utf8")));
const basesDeEjemplo = [{ dir: ejemploBase, repo: "ejemplo/base-ficticia", base: JSON.parse(readFileSync(join(ejemploBase, "base.json"), "utf8")) }];

const copia = (dir) => {
  const destino = mkdtempSync(join(tmpdir(), "gufa-indice-"));
  cpSync(dir, destino, { recursive: true });
  return destino;
};

test("el índice de una carrera: el plan con títulos por idioma, las clases de sus materias y las comunes sin sus clases", () => {
  const i = generarIndice(ejemplo);
  assert.equal(esquema(i), true, JSON.stringify(esquema.errors));
  assert.equal(i.formato, 1);
  assert.equal(i.tipo, "carrera");
  assert.equal(i.id, "ejemplo");
  assert.equal(i.repo, "ejemplo/carrera-ficticia");
  assert.match(i.commit, /^[0-9a-f]{40}$/, "el último commit que tocó la carpeta");
  assert.deepEqual(i.idiomas, ["es", "en"]);
  assert.equal(i.titulos.es, "Camino de ejemplo (ficticio)");
  assert.equal(i.vertical.id, "pruebas");
  assert.deepEqual(i.materias.map((m) => m.id), ["leer", "contar", "medir", "comparar", "resumir"], "en el orden del plan");

  const contar = i.materias.find((m) => m.id === "contar");
  assert.equal(contar.paso, 1);
  assert.equal(contar.material, true);
  assert.equal(contar.titulos.es, "Contar cosas (ficticia)");
  const publicadas = contar.clases.filter((c) => c.carpeta);
  assert.ok(publicadas.length >= 2);
  for (const c of publicadas) {
    assert.match(c.huella, /^[0-9a-f]{16}$/);
    assert.ok(c.pasos > 0);
    assert.ok(c.titulos.es && c.titulos.en);
  }
  assert.ok(contar.clases.some((c) => !c.carpeta && !c.huella), "una clase del programa sin escribir va sin carpeta ni huella");

  const leer = i.materias.find((m) => m.id === "leer");
  assert.equal(leer.desde, "ejemplo/base-ficticia");
  assert.equal(leer.clases, undefined, "las clases de una materia común están en el índice de su base");
  assert.equal(leer.material, undefined);
  const comparar = i.materias.find((m) => m.id === "comparar");
  assert.deepEqual(Object.keys(comparar).sort(), ["id", "paso", "requiere", "titulos"], "una materia solo en el plan");
});

test("el índice lleva lo que el plan dice para los niveles, tal cual: cada camino decide si lo mira", () => {
  const dir = copia(ejemplo), ruta = join(dir, "camino.json"), plan = JSON.parse(readFileSync(ruta, "utf8"));
  Object.assign(plan.tramos.find((m) => m.id === "leer"), { con_niveles: "recomendado" });
  writeFileSync(ruta, JSON.stringify(plan));
  const i = generarIndice(dir);
  assert.equal(esquema(i), true, JSON.stringify(esquema.errors));
  assert.deepEqual(i.materias.filter((m) => m.con_niveles).map((m) => [m.id, m.con_niveles]), [["leer", "recomendado"]]);
  rmSync(dir, { recursive: true });
});

test("el índice de una base: sus materias con sus clases y sin paso", () => {
  const i = generarIndice(ejemploBase);
  assert.equal(esquema(i), true, JSON.stringify(esquema.errors));
  assert.equal(i.tipo, "base");
  assert.equal(i.id, "comunes-ficticias");
  const leer = i.materias.find((m) => m.id === "leer");
  assert.equal(leer.paso, undefined);
  assert.equal(leer.evaluacion, true);
  assert.ok(leer.clases.some((c) => c.carpeta));
  assert.equal(i.materias.find((m) => m.id === "leer").titulos.en, "Reading carefully (fictional, common)");
});

test("el esquema rechaza un índice mal formado", () => {
  const i = generarIndice(ejemplo);
  const mal = (cambio) => {
    const x = structuredClone(i);
    cambio(x);
    return esquema(x);
  };
  assert.equal(mal((x) => delete x.materias[1].paso), false, "una materia de carrera sin paso");
  assert.equal(mal((x) => (x.materias[0].clases = [])), false, "una común con clases");
  assert.equal(mal((x) => delete x.materias[1].clases.find((c) => c.carpeta).huella), false, "una clase publicada sin huella");
  assert.equal(mal((x) => (x.formato = 2)), false, "otro formato");
  assert.equal(mal((x) => (x.tipo = "base")), false, "una base con paso y desde");
});

test("la huella de una clase cambia con cualquiera de sus archivos, también una traducción", () => {
  const dir = copia(ejemplo);
  try {
    const clase = join(dir, "tramos/contar/clases/01-contar-renglones");
    const antes = huellaCarpeta(clase);
    assert.equal(huellaCarpeta(clase), antes, "la misma carpeta, la misma huella");
    appendFileSync(join(clase, "lectura.en.md"), "\nUna línea más.\n");
    assert.notEqual(huellaCarpeta(clase), antes);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("sin git, commit va en null; si el indice.json de un repo quedó viejo, el validador avisa sin fallar", () => {
  const dir = copia(ejemplo);
  try {
    // Fuera de cualquier repo de git (la copia está en la carpeta temporal).
    const generado = generarIndice(dir);
    assert.equal(generado.commit, null);
    assert.equal(revisarIndice(dir), null, "sin indice.json no hay nada que revisar");
    // El que commitearía el repo: con otro commit sigue al día (el commit no cuenta).
    writeFileSync(join(dir, "indice.json"), comoTexto({ ...generado, commit: "a".repeat(40) }));
    assert.equal(revisarIndice(dir), null);
    assert.deepEqual(validarContenido(dir, undefined, basesDeEjemplo).errores, []);
    // Cambia una clase: el índice queda viejo.
    appendFileSync(join(dir, "tramos/contar/clases/01-contar-renglones/lectura.md"), "\nOtra línea.\n");
    assert.match(revisarIndice(dir), /no está al día/);
    const { errores, avisos } = validarContenido(dir, undefined, basesDeEjemplo);
    assert.deepEqual(errores, [], "el sitio arma su propio índice: uno viejo no rompe el armado");
    assert.ok(avisos.some((a) => /indice\.json: no está al día/.test(a)));
    // La herramienta lo vuelve a generar y queda al día.
    execFileSync(process.execPath, [join(tools, "indice.mjs"), dir], { stdio: "ignore" });
    assert.equal(revisarIndice(dir), null);
    execFileSync(process.execPath, [join(tools, "indice.mjs"), "--revisar", dir], { stdio: "ignore" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
