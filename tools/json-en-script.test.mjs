// El JSON que va dentro de un <script> (site/src/lib/json-en-script.ts). Cómo lo lee un navegador lo mira
// probar-navegador.mjs con los mismos textos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { jsonEnScript } from "../site/src/lib/json-en-script.ts";
import { HOSTILES } from "./hostiles.mjs";

test("ningún texto deja un «<» ni un separador de línea en el JSON, y se lee el mismo valor", () => {
  for (const texto of HOSTILES) {
    const valor = { [texto]: [texto, { enunciado: texto }] };
    const json = jsonEnScript(valor);
    assert.doesNotMatch(json, /[<\u2028\u2029]/, JSON.stringify(texto));
    assert.deepEqual(JSON.parse(json), valor);
  }
});
