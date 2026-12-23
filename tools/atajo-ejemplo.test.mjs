// El ejemplo de docs/atajos.md: válido, traducido entero y con los casos que usa el lector.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validarContenido } from "./validar.mjs";

const dir = join(import.meta.dirname, "fixtures/atajo-lecciones/atajos/entregas-a-tiempo");

test("el ejemplo de atajo con lecciones es válido y está al día en los dos idiomas", () => {
  const { errores, avisos, traducciones } = validarContenido(dir);
  assert.deepEqual(errores, []);
  assert.deepEqual(avisos.filter((a) => !a.includes("todavía no lo revisó una persona")), []);
  assert.ok(traducciones.every((u) => u.alDia === u.archivos.length));
  const lecciones = JSON.parse(readFileSync(join(dir, "atajo.json"), "utf8")).etapas.flatMap((e) => e.lecciones);
  assert.ok(lecciones.some((l) => !l.preguntas) && lecciones.some((l) => l.practica && !l.solucion), "tiene que haber una lección sin preguntas y una práctica sin solución");
});
