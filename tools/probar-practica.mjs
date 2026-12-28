// La práctica con lo que ya se enseñó (docs/evaluacion.md, «Lo que todavía no se enseñó») se anuncia solo si existe. Se arma aparte
// el camino de ejemplo con tres tramos a los que les falta publicar una clase. En «leer», todos los criterios de la prueba ya
// tienen sus clases: hay una sola prueba. En «resumir» queda uno afuera: hay una práctica y la completa. En «revisar» quedan
// afuera todos: hay solo la completa. En Chromium, lo que dice la página de la evaluación tiene que ser lo que se encuentra
// al abrir cada prueba, con la regla para aprobar de esa prueba, y el resultado de la práctica es solo de lo que ya se enseñó. No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan. Uso: node tools/probar-practica.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { raiz } from "./carrera.mjs";
import { servidor } from "./servidor.mjs";
import { crearTraductor } from "../site/src/lib/traductor.ts";
import { textoRegla } from "../site/src/lib/verdadero-falso.ts";

const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
try {
  const base = join(tmp, "base"), camino = join(tmp, "camino"), dist = join(tmp, "dist");
  const editar = (archivo, cambiar) => { const x = JSON.parse(readFileSync(archivo, "utf8")); cambiar(x); writeFileSync(archivo, JSON.stringify(x)); };
  cpSync(join(raiz, "tools/ejemplo-base"), base, { recursive: true });
  cpSync(join(raiz, "tools/ejemplo"), camino, { recursive: true });
  const nuevo = { id: "revisar", titulo: "Revisar (ficticia, común)", requiere: [] };
  editar(join(base, "base.json"), (b) => b.materias.push(nuevo));
  editar(join(camino, "camino.json"), (c) => c.tramos.push({ ...nuevo, paso: 1, desde: "ejemplo/base-ficticia" }));
  for (const id of ["resumir", "revisar"]) cpSync(join(base, "materias/leer"), join(base, "materias", id), { recursive: true });
  // Las clases de cada criterio de la prueba. La 2 no está publicada.
  for (const [id, ...delCriterio] of [["leer", 1, 1], ["resumir", 1, 2], ["revisar", 2, 2]]) {
    const dir = join(base, "materias", id);
    editar(join(dir, "materia.json"), (m) => {
      m.id = id;
      m.clases.push({ numero: 2, titulo: "Una clase sin publicar", practica: "Nada todavía" });
      m.evaluacion.clases = [1, 2]; // para el tramo entero
      m.evaluacion.verdadero_falso.criterios.forEach((c, i) => { c.clases = [delCriterio[i]]; });
      delete m.desafios; // el desafío es de «leer»
    });
    rmSync(join(dir, "desafios"), { recursive: true });
    editar(join(dir, "clases/01-leer-un-aviso/clase.json"), (c) => { c.id = `${id}/01`; });
    // Un criterio de la lista que no se llama como ninguno de la prueba: queda afuera de los casos, y el aviso no lo lleva a la prueba.
    for (const lista of ["lista.md", "lista.en.md"]) {
      const ruta = join(dir, "evaluacion", lista), texto = readFileSync(ruta, "utf8");
      const otro = texto.replace(/^(## 2\. ).*?( · .*)?$/m, "$1Zeta$2");
      assert.notEqual(otro, texto);
      writeFileSync(ruta, otro);
    }
  }
  const env = { ...process.env, CONTENT_DIR: camino, BASES: base, CAPSULAS: "", ATAJOS: "" };
  for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
  execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", dist], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });

  const textos = Object.fromEntries(["es", "en"].map((i) => [i, crearTraductor(i, JSON.parse(readFileSync(join(raiz, `site/src/textos/${i}.json`), "utf8")))]));
  const srv = await servidor(dist), navegador = await chromium.launch();
  try {
    const page = await navegador.newPage(), sitio = `http://127.0.0.1:${srv.address().port}`;
    // Cada criterio tiene 3 afirmaciones. La completa sortea 2 de cada uno; la práctica, las 3 de los que ya se enseñaron.
    for (const pre of ["", "/en"])
      for (const [id, pruebas] of [["leer", [["", 4, "3"]]], ["resumir", [["", 3, "2.25"], ["?completa", 4, "3"]]], ["revisar", [["?completa", 4, "3"]]]]) {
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
          assert.equal(await page.locator("#vf-parcial").isVisible(), id !== "leer", `${caso}${q}: el aviso de los criterios sin clases`);
          // La regla para aprobar lleva los números de esta prueba: en la práctica, los de la práctica.
          const practica = id === "resumir" && !q, t = textos[pre ? "en" : "es"];
          assert.equal(requisito, textoRegla(t, practica ? "vf.reglas.alcanza" : "vf.reglas.aprueba", { aprueba: Number(aprueba), total: n, minimoPorCriterio: 1 }), `${caso}${q}: la regla`);
          if (!practica) continue;
          // El resultado de la práctica, en sus tres casos: dice los puntos y la cuenta, y su tabla no muestra el criterio que no preguntó, que
          // no sacó 0. Con un solo criterio, llegar al total y que quede flojo pide bajar el total: se cambia en la página.
          const vale = pre ? "To pass the stage, the full quiz is what counts." : "Para aprobar el tramo vale la prueba completa.";
          const de = (a, b) => (pre ? b : a);
          for (const [mal, pideAhora, dice] of [
            [0, null, [de("Alcanza: 3 puntos de 3 en lo que ya se enseñó.", "Enough: 3 out of 3 points on what has been taught."), vale, de("Aciertos: 3 · Errores: 0 · «No sé»: 0", "Right: 3 · Wrong: 0 · “I don't know”: 0"), "", de("3 puntos", "3 points")]],
            [2, null, [de("Todavía no: −1 punto en lo que ya se enseñó.", "Not yet: −1 point on what has been taught."), `${de("Hacen falta al menos 2,25, y al menos 1 en cada criterio.", "You need at least 2.25, and at least 1 in each criterion.")} ${vale}`, de("Aciertos: 1 · Errores: 2 · «No sé»: 0", "Right: 1 · Wrong: 2 · “I don't know”: 0"), de("Cada error resta 1 punto: 1 − 2 = −1.", "Each wrong answer takes away 1 point: 1 − 2 = −1."), de("−1 punto", "−1 point")]],
            [2, "-1", [de("Todavía no: −1 punto en lo que ya se enseñó.", "Not yet: −1 point on what has been taught."), `${de("El total alcanza, pero hace falta al menos 1 punto en cada criterio.", "The total is enough, but you need at least 1 point in each criterion.")} ${vale}`, de("Aciertos: 1 · Errores: 2 · «No sé»: 0", "Right: 1 · Wrong: 2 · “I don't know”: 0"), de("Cada error resta 1 punto: 1 − 2 = −1.", "Each wrong answer takes away 1 point: 1 − 2 = −1."), de("−1 punto", "−1 point")]],
          ]) {
            if (pideAhora) await page.route(sitio + evaluacion, async (r) => {
              const res = await r.fetch();
              await r.fulfill({ response: res, body: (await res.text()).replace(/ data-aprueba-parcial="[^"]*"/, ` data-aprueba-parcial="${pideAhora}"`) });
            });
            await page.goto(sitio + evaluacion);
            await page.unroute(sitio + evaluacion);
            await page.locator("#vf.listo").waitFor({ state: "attached" });
            await page.evaluate((mal) => { for (const [i, li] of document.querySelectorAll(".gufa-vf-afirmacion:not([hidden])").entries()) li.querySelector(`input[value="${i < mal ? 1 - li.dataset.correcta : li.dataset.correcta}"]`).click(); }, mal);
            await page.locator("#vf-corregir").click();
            await page.locator("#vf-resultado").waitFor();
            const [titulo, sigue, cuenta, resta, puntos] = dice;
            assert.deepEqual(
              await page.locator("#vf-puntaje, #vf-puntaje-sigue, #vf-detalle, #vf-resta, #vf-ultimo").evaluateAll((ps) => Object.fromEntries(ps.map((p) => [p.id, p.textContent.replace(/(el|on) [^:]+:/, "$1 X:")]))),
              { "vf-ultimo": de(`Tu último intento, el X: ${puntos} en lo que ya se enseñó.`, `Your last attempt, on X: ${puntos} on what has been taught.`), "vf-puntaje": titulo, "vf-puntaje-sigue": sigue, "vf-detalle": cuenta, "vf-resta": resta },
              `${caso}: el resultado de la práctica`,
            );
            assert.equal(await page.locator("#vf-criterios tr").count(), 1, `${caso}: la práctica muestra un criterio que no preguntó`);
          }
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
