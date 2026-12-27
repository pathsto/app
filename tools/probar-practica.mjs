// La práctica con lo que ya se enseñó (docs/evaluacion.md, «Lo que todavía no se enseñó») se anuncia solo si existe. Se arma aparte
// el camino de ejemplo con dos tramos a los que les falta publicar una clase: en «leer» todos los criterios de la prueba ya
// tienen sus clases, así que hay una sola prueba; en «resumir» queda uno afuera, y hay una práctica y la completa.
// En Chromium, lo que dice la página de la evaluación tiene que ser lo que se encuentra al abrir cada prueba.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan. Uso: node tools/probar-practica.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { raiz } from "./carrera.mjs";
import { servidor } from "./servidor.mjs";

const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
try {
  const base = join(tmp, "base"), dist = join(tmp, "dist");
  cpSync(join(raiz, "tools/ejemplo-base"), base, { recursive: true });
  cpSync(join(base, "materias/leer"), join(base, "materias/resumir"), { recursive: true });
  for (const [id, claseDeVer] of [["leer", 1], ["resumir", 2]]) {
    const archivo = join(base, "materias", id, "materia.json"), plan = JSON.parse(readFileSync(archivo, "utf8"));
    plan.id = id;
    plan.clases.push({ numero: 2, titulo: "Una clase sin publicar", practica: "Nada todavía" });
    plan.evaluacion.verdadero_falso.criterios.find((c) => c.prefijo === "vf-ver").clases = [claseDeVer];
    // El desafío y el id de la clase son de «leer»: la copia va sin el primero y con el suyo.
    delete plan.desafios;
    rmSync(join(base, "materias", id, "desafios"), { recursive: true });
    const clase = join(base, "materias", id, "clases", plan.clases[0].carpeta, "clase.json");
    writeFileSync(clase, JSON.stringify({ ...JSON.parse(readFileSync(clase, "utf8")), id: `${id}/01` }));
    writeFileSync(archivo, JSON.stringify(plan));
  }
  const env = { ...process.env, CONTENT_DIR: "tools/ejemplo", BASES: base, CAPSULAS: "", ATAJOS: "" };
  for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
  execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", dist], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });

  const srv = await servidor(dist), navegador = await chromium.launch();
  try {
    const page = await navegador.newPage(), sitio = `http://127.0.0.1:${srv.address().port}`;
    // Cada criterio tiene 3 afirmaciones. La completa sortea 2 de cada uno; la práctica, las 3 de los que ya se enseñaron.
    for (const pre of ["", "/en"])
      for (const [id, pruebas] of [["leer", [["", 4, "3"]]], ["resumir", [["", 3, "2.25"], ["?completa", 4, "3"]]]]) {
        const caso = `${pre || "/es"} ${id}`, evaluacion = `${pre}/ejemplo/tramos/${id}/evaluacion/`;
        await page.goto(`${sitio}${pre}/ejemplo/tramos/${id}/evaluarte/`);
        const link = page.locator(".gufa-vf-link"), dice = await link.textContent();
        assert.deepEqual(await link.locator("a.gufa-boton").evaluateAll((as) => as.map((a) => a.getAttribute("href"))), pruebas.map(([q]) => evaluacion + q), `${caso}: anuncia una prueba que no existe, o le falta una`);
        assert.match(dice, new RegExp(`(^|\\D)${pruebas[0][1]} (afirmaciones|statements)`), `${caso}: cuántas afirmaciones dice`);
        // El aviso de lo que falta publicar no puede hablar de una práctica ni de «la completa» si la prueba es una sola.
        const aviso = await page.locator("#parcial").textContent();
        assert.match(aviso, pre ? /classes 1 and 2/ : /las clases 1 y 2/, `${caso}: ${aviso}`);
        assert.equal((pre ? /practice|full quiz/i : /práctica|prueba completa/i).test(aviso), pruebas.length > 1, `${caso}: ${aviso}`);
        for (const [q, n, aprueba] of pruebas) {
          await page.goto(sitio + evaluacion + q);
          await page.locator("#vf.listo").waitFor({ state: "attached" });
          assert.equal(await page.locator(".gufa-vf-afirmacion:visible").count(), n, `${caso}${q}: cuántas afirmaciones trae`);
          const requisito = await page.locator("#vf-requisito").textContent(), pide = pre ? aprueba : aprueba.replace(".", ",");
          assert.match(requisito, new RegExp(`\\D${pide.replace(".", "\\.")}\\D+${n}\\D`), `${caso}${q}: ${requisito}`);
          assert.equal(await page.locator("#vf-parcial").isVisible(), pruebas.length > 1, `${caso}${q}: el aviso de que hay dos pruebas`);
        }
      }
  } finally {
    await navegador.close();
    srv.close();
  }
  console.log("ok la práctica se anuncia solo si existe (es, en)");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
