// Los documentos del repo: que los links entre ellos lleven a archivos que existen, y que los de diseño digan qué se
// recomienda y de dónde salen sus datos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const docs = readdirSync(join(raiz, "docs")).filter((f) => f.endsWith(".md")).map((f) => join("docs", f));
const leer = (archivo) => readFileSync(join(raiz, archivo), "utf8");

/** Los links relativos de un Markdown, sin los que están dentro de bloques de código. */
function linksRelativos(texto) {
  const sinCodigo = texto.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  return [...sinCodigo.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((m) => m[1])
    .filter((l) => !/^[a-z]+:/i.test(l) && !l.startsWith("#"))
    .map((l) => l.split("#")[0]);
}

test("los links relativos del README y de docs/ llevan a archivos que existen", () => {
  for (const archivo of ["README.md", ...docs]) {
    for (const link of linksRelativos(leer(archivo))) {
      assert.ok(existsSync(join(raiz, dirname(archivo), link)), `${archivo}: el link ${link} no lleva a nada`);
    }
  }
});

test("los documentos de diseño tienen recomendación y fuentes con fecha de consulta", () => {
  for (const archivo of ["docs/foro.md", "docs/metricas.md", "docs/cloudflare.md"]) {
    const texto = leer(archivo);
    assert.match(texto, /^## Recomendación$/m, `${archivo}: falta la recomendación`);
    const fuentes = texto.split(/^## Fuentes$/m)[1];
    assert.ok(fuentes, `${archivo}: falta la sección Fuentes`);
    assert.match(fuentes, /Consultadas el \d{1,2} de [a-z]+ de \d{4}/, `${archivo}: las fuentes no dicen cuándo se consultaron`);
    assert.match(fuentes, /<https:\/\//, `${archivo}: las fuentes no tienen links`);
  }
});
