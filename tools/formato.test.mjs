// Caminos y tramos (docs/formato.md): el formato nuevo (camino.json, tramos/, tramo.json, caminos.json) y el de antes
// (carrera.json, materias/, materia.json, carreras.json), que se sigue aceptando con avisos; y las tres preguntas de un
// tramo o de una clase (saber_antes, entender, construir).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validarContenido } from "./validar.mjs";
import {
  avisosDeFormato,
  carpetaTramos,
  dirTramo,
  normalizarConfig,
  normalizarPlan,
  planDeCamino,
  rutaPlan,
  rutaTramo,
  tieneTramo,
} from "./formato.mjs";

const tools = dirname(fileURLToPath(import.meta.url));
const ejemplo = join(tools, "ejemplo");
process.env.BASES = join(tools, "ejemplo-base");

const leer = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const escribir = (ruta, datos) => writeFileSync(ruta, JSON.stringify(datos, null, 2));
const esDeFormato = (a) => /formato de antes|el nombre nuevo es|carpeta de antes|se usa camino\.json/.test(a);

function copia() {
  const dir = mkdtempSync(join(tmpdir(), "gufa-formato-"));
  cpSync(ejemplo, dir, { recursive: true });
  return dir;
}

/** Pasa una copia del camino de ejemplo al formato de antes, entero: carrera.json, "materias", materias/ y materia.json. */
function aFormatoViejo(dir) {
  for (const [nuevo, viejo] of [["camino.json", "carrera.json"], ["camino.en.json", "carrera.en.json"]]) {
    const datos = leer(join(dir, nuevo));
    const { tramos, ...resto } = datos;
    escribir(join(dir, viejo), { ...resto, materias: tramos });
    rmSync(join(dir, nuevo));
  }
  renameSync(join(dir, "tramos"), join(dir, "materias"));
  for (const id of readdirSync(join(dir, "materias"))) {
    for (const [nuevo, viejo] of [["tramo.json", "materia.json"], ["tramo.en.json", "materia.en.json"]]) {
      const ruta = join(dir, "materias", id, nuevo);
      if (existsSync(ruta)) renameSync(ruta, join(dir, "materias", id, viejo));
    }
  }
}

test("el camino de ejemplo está en el formato nuevo y no tiene avisos de formato", () => {
  assert.equal(planDeCamino(ejemplo), "camino.json");
  assert.equal(carpetaTramos(ejemplo), "tramos");
  assert.equal(rutaTramo(dirTramo(ejemplo, "contar")), join(ejemplo, "tramos", "contar", "tramo.json"));
  const { errores, avisos } = validarContenido(ejemplo);
  assert.deepEqual(errores, []);
  assert.deepEqual(avisos.filter(esDeFormato), []);
});

test("el formato de antes es válido, con un aviso por cosa que renombrar, y los mismos avisos de siempre", () => {
  const dir = copia();
  try {
    aFormatoViejo(dir);
    assert.equal(planDeCamino(dir), "carrera.json");
    assert.equal(carpetaTramos(dir), "materias");
    assert.equal(rutaTramo(dirTramo(dir, "contar")), join(dir, "materias", "contar", "materia.json"));
    assert.ok(tieneTramo(dirTramo(dir, "contar")));
    const viejo = validarContenido(dir);
    assert.deepEqual(viejo.errores, []);
    const formato = viejo.avisos.filter(esDeFormato);
    assert.ok(formato.some((a) => /carrera\.json: formato de antes, renombralo a camino\.json/.test(a)), formato.join("\n"));
    assert.ok(formato.some((a) => /usa "materias"; el nombre nuevo es "tramos"/.test(a)), formato.join("\n"));
    assert.ok(formato.some((a) => /materias: carpeta de antes, renombrala a tramos\//.test(a)), formato.join("\n"));
    assert.ok(formato.some((a) => /contar, medir con materia\.json; el nombre nuevo es tramo\.json/.test(a)), formato.join("\n"));
    assert.equal(formato.length, 4, "un aviso por cosa, no uno por tramo");
    // Renombrar no deja traducciones viejas ni cambia ningún otro aviso: la huella se toma del plan ya normalizado.
    const nuevo = validarContenido(ejemplo);
    assert.equal(viejo.avisos.length - formato.length, nuevo.avisos.length, viejo.avisos.filter((a) => !esDeFormato(a)).join("\n"));
    assert.equal(viejo.traducciones.length, nuevo.traducciones.length);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("un camino a medias (camino.json con materias/ y un tramo con materia.json) es válido y avisa lo que falta", () => {
  const dir = copia();
  try {
    renameSync(join(dir, "tramos"), join(dir, "materias"));
    renameSync(join(dir, "materias/contar/tramo.json"), join(dir, "materias/contar/materia.json"));
    renameSync(join(dir, "materias/contar/tramo.en.json"), join(dir, "materias/contar/materia.en.json"));
    const { errores, avisos } = validarContenido(dir);
    assert.deepEqual(errores, []);
    const formato = avisos.filter(esDeFormato);
    assert.ok(formato.some((a) => /carpeta de antes/.test(a)));
    assert.ok(formato.some((a) => /: contar con materia\.json/.test(a)), formato.join("\n"));
    assert.ok(!formato.some((a) => /formato de antes, renombralo a camino\.json/.test(a)));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("con camino.json y carrera.json vale el nuevo y se avisa", () => {
  const dir = copia();
  try {
    const plan = leer(join(dir, "camino.json"));
    escribir(join(dir, "carrera.json"), { ...plan, titulo: "El de antes" });
    assert.equal(planDeCamino(dir), "camino.json");
    assert.equal(rutaPlan(dir), join(dir, "camino.json"));
    assert.ok(avisosDeFormato(dir, plan).some((a) => /tiene camino\.json y carrera\.json; se usa camino\.json/.test(a)));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("normalizarPlan y normalizarConfig pasan los nombres nuevos a los de adentro sin tocar el original", () => {
  const plan = { id: "x", tramos: [{ id: "a" }] };
  assert.deepEqual(normalizarPlan(plan), { id: "x", materias: [{ id: "a" }] });
  assert.deepEqual(plan, { id: "x", tramos: [{ id: "a" }] });
  assert.deepEqual(normalizarPlan({ id: "x", materias: [{ id: "b" }] }), { id: "x", materias: [{ id: "b" }] });
  assert.deepEqual(normalizarPlan({ tramos: [1], materias: [2] }), { materias: [1] }, "con los dos gana tramos");
  assert.deepEqual(normalizarConfig({ caminos: [{ repo: "a/b" }], bases: [] }), { carreras: [{ repo: "a/b" }], bases: [] });
  assert.deepEqual(normalizarConfig({ carreras: [{ repo: "a/b" }] }), { carreras: [{ repo: "a/b" }] });
  assert.equal(planDeCamino(join(tools, "no-existe")), null);
});

// --- Las tres preguntas

const enTramo = (dir, fn) => {
  const ruta = join(dir, "tramos/contar/tramo.json");
  const t = leer(ruta);
  fn(t);
  escribir(ruta, t);
};
const enClase = (dir, fn) => {
  const ruta = join(dir, "tramos/contar/clases/01-contar-renglones/clase.json");
  const c = leer(ruta);
  fn(c);
  escribir(ruta, c);
};

test("las tres preguntas del ejemplo están en el tramo y en la clase, y son opcionales", () => {
  const tramo = leer(join(ejemplo, "tramos/contar/tramo.json"));
  assert.ok(tramo.saber_antes.length && tramo.entender.length && tramo.construir.que && tramo.construir.comprobar);
  const clase = leer(join(ejemplo, "tramos/contar/clases/01-contar-renglones/clase.json"));
  assert.ok(clase.entender.length && clase.construir.que);
  const dir = copia();
  try {
    enTramo(dir, (t) => { delete t.saber_antes; delete t.entender; delete t.construir; });
    enClase(dir, (c) => { delete c.saber_antes; delete c.entender; delete c.construir; });
    assert.deepEqual(validarContenido(dir).errores, []);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

for (const [nombre, romper, esperado] of [
  ["construir sin cómo comprobarlo, en un tramo", (d) => enTramo(d, (t) => { t.construir = { que: "Un script" }; }), /tramo\.json.*comprobar/],
  ["construir sin qué, en una clase", (d) => enClase(d, (c) => { c.construir = { comprobar: "Con wc -l" }; }), /clase\.json.*que/],
  ["entender que no es una lista", (d) => enClase(d, (c) => { c.entender = "Todo"; }), /clase\.json.*entender/],
  ["saber_antes con un texto vacío", (d) => enTramo(d, (t) => { t.saber_antes = [""]; }), /tramo\.json.*saber_antes/],
  ["un campo de más en construir", (d) => enTramo(d, (t) => { t.construir.como = "x"; }), /tramo\.json.*construir/],
]) {
  test(`rechaza ${nombre}`, () => {
    const dir = copia();
    try {
      romper(dir);
      const { errores } = validarContenido(dir);
      assert.ok(errores.some((e) => esperado.test(e)), `esperaba ${esperado} y hubo:\n${errores.join("\n") || "(ningún error)"}`);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
}
