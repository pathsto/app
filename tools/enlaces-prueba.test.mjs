import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { tratar } from "./enlaces-prueba.mjs";

test("los enlaces a archivos de main llevan a la copia local, y sin copia quedan sin enlace", () => {
  const dir = mkdtempSync(join(tmpdir(), "enlaces-"));
  try {
    const [dist, curso] = [join(dir, "dist"), join(dir, "curso")];
    mkdirSync(join(dist, "en"), { recursive: true });
    mkdirSync(join(curso, "suite"), { recursive: true });
    writeFileSync(join(curso, "curso.md"), "# Título\n\n## Una parte: ¿sí?\n\n[juez](suite/juez.py) [afuera](../otro.md) [parte](#una-parte-sí)\n");
    writeFileSync(join(curso, "suite/juez.py"), "a < b\n");
    const url = "https://github.com/x/curso";
    writeFileSync(join(dist, "index.html"), `<html lang="es"><a class="k" href="${url}/blob/main/curso.md#una-parte-sí">El <b>curso</b></a> <a href="${url}/blob/main/no-esta.md">Otro</a> <a href="${url}">Repo</a> <a href="https://github.com/z/curso/blob/main/curso.md">De otro</a>`);
    writeFileSync(join(dist, "en/index.html"), `<html lang="en"><a href="${url}/blob/main/no-esta.md">Other</a>`);
    const tratados = tratar(dist, curso, "x/curso");
    assert.equal(
      readFileSync(join(dist, "index.html"), "utf8"),
      `<html lang="es"><a class="k" href="/prueba/curso/curso.md/#una-parte-sí">El <b>curso</b></a> <span data-fuera-de-prueba>Otro (fuera de la prueba)</span> <a href="${url}">Repo</a> <a href="https://github.com/z/curso/blob/main/curso.md">De otro</a>`,
    );
    assert.match(readFileSync(join(dist, "en/index.html"), "utf8"), /Other \(not part of this trial\)/);
    const copia = readFileSync(join(dist, "prueba/curso/curso.md/index.html"), "utf8");
    assert.match(copia, /<h2 id="una-parte-sí">/);
    assert.match(copia, /href="\/prueba\/curso\/suite\/juez\.py\/"/);
    assert.match(copia, /afuera \(fuera de la prueba\)/);
    assert.match(readFileSync(join(dist, "prueba/curso/suite/juez.py/index.html"), "utf8"), /a &lt; b/);
    assert.deepEqual([...tratados].filter(([, t]) => !t.destino).map(([ruta]) => ruta).sort(), ["../otro.md", "no-esta.md"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
