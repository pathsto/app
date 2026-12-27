// Prueba en navegador del caso en cuatro pasos (comparacion.json, docs/capsulas.md): con teclado, el cambio de resultado, la
// variación, sin JS y con menos movimiento, en Chromium y WebKit, en los dos idiomas, a 390 y 1280 px. Arma aparte una copia
// del atajo de ejemplo con el caso de tools/fixtures/comparacion en una tarjeta y en una lectura continua.
// Uso: node tools/probar-comparacion.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { servidor } from "./servidor.mjs";

const TEXTOS = {
  "": { paso: "Paso", pasa: "Veredicto: pasa la prueba.", noPasa: "Veredicto: no pasa la prueba.", dice: "«Listo, cancelé tu pedido»." },
  "/en": { paso: "Step", pasa: "Verdict: it passes the test.", noPasa: "Verdict: it fails the test.", dice: "“Done, I’ve cancelled your order.”" },
};
const PARTES = [["entrada", "#c-01"], ["contar", "#c-01"]];
const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
let srv;
try {
  const copia = join(tmp, "atajo");
  cpSync(join(raiz, "tools/fixtures/atajo"), copia, { recursive: true });
  for (const parte of ["01-entrada/01-paso", "02-contar/01-paso"]) cpSync(join(raiz, "tools/fixtures/comparacion"), join(copia, "unidades", parte), { recursive: true });
  const editar = (f, fn) => writeFileSync(f, JSON.stringify(fn(JSON.parse(readFileSync(f, "utf8")))));
  const entrada = join(copia, "unidades/01-entrada/01-paso");
  const estado = { estado: "en camino" };
  editar(join(entrada, "comparacion.json"), (c) => ({ ...c, titulo: "Un registro", variacion: { pregunta: "otra", responde: "«No puedo».", esperado: estado, real: estado } }));
  editar(join(entrada, "capsula.json"), (c) => ({ ...c, preguntas: [{ id: "otra", tipo: "abierta", enunciado: "¿Pasa la prueba?", respuesta_modelo: "Sí.", explicacion: "- **Si elegiste «sí»:** bien.\n- **Si elegiste «no»:** releé la regla." }] }));
  // En castellano el caso se llama como la segunda tarjeta y toma su lugar; en inglés no hay ninguna así, y se suma.
  const env = { ...process.env, CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: copia };
  for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
  execFileSync("npx", ["astro", "build", "--outDir", join(tmp, "salida")], { cwd: join(raiz, "site"), env, stdio: ["ignore", "ignore", "inherit"] });
  srv = await servidor(join(tmp, "salida"));
  const tarjetas = (idioma) => readFileSync(join(tmp, "salida", idioma, "atajos/taller-ficticio/entrada/index.html"), "utf8").match(/<section class="cap-tarjeta cap-parte/g).length;
  assert.deepEqual([tarjetas(""), tarjetas("en")], [2, 3]);
  const base = `http://127.0.0.1:${srv.address().port}`;
  await Promise.all([chromium, webkit].map(async (motor) => {
    const navegador = await motor.launch();
    try {
      for (const [idioma, t] of Object.entries(TEXTOS))
        for (const width of [390, 1280])
          for (const [unidad, parte] of PARTES) {
            const url = `${base}${idioma}/atajos/taller-ficticio/${unidad}/`;
            await probarPasos(navegador, url, parte, t, width);
            await probarQuieto(navegador, url, parte, width);
            await probarSinJs(navegador, url, parte, t, width);
            if (unidad === "entrada") await probarVariacion(navegador, url, parte, width);
          }
      console.log(`ok ${motor.name()} (caso en cuatro pasos: con y sin JS, con teclado y con menos movimiento)`);
    } finally {
      await navegador.close();
    }
  }));
} finally {
  srv?.close();
  rmSync(tmp, { recursive: true, force: true });
}

async function abrir(navegador, url, opciones) {
  const contexto = await navegador.newContext({ ...opciones, viewport: { width: opciones.width, height: 844 } });
  const page = await contexto.newPage();
  const fallas = [];
  page.on("pageerror", (e) => fallas.push(String(e)));
  await page.goto(url);
  return { page, cerrar: async () => (assert.deepEqual(fallas, []), contexto.close()) };
}

async function probarPasos(navegador, url, parte, t, width) {
  const { page, cerrar } = await abrir(navegador, url, { width });
  const caso = page.locator(`${parte} [data-comparacion]`);
  const siguiente = caso.locator("[data-ir='1']");
  const lugar = () => siguiente.evaluate((x) => Math.round(x.getBoundingClientRect().y - x.closest("[data-comparacion]").getBoundingClientRect().y));
  const y = await lugar();
  const control = caso.locator(".comp-control");
  assert.equal(await control.isVisible(), false, "el control espera a que se vea el estado real");
  await siguiente.focus();
  for (const n of [2, 3, 4]) {
    await page.keyboard.press("Enter");
    assert.match(await caso.locator(".comp-paso[aria-live]").innerText(), new RegExp(`^${t.paso} ${n} `));
    assert.equal(await caso.locator(".comp-vista:visible").count(), 1);
  }
  assert.equal(await siguiente.getAttribute("aria-disabled"), "true");
  assert.ok(await siguiente.evaluate((x) => x === document.activeElement), "en la punta, el botón conserva el foco");
  const vista = caso.locator(".comp-vista").nth(3);
  assert.ok((await vista.innerText()).includes(t.noPasa));
  await control.locator("input").first().focus();
  await page.keyboard.press("ArrowDown");
  const texto = await vista.innerText();
  assert.ok(texto.includes(t.pasa) && !texto.includes(t.noPasa), "cambia el veredicto");
  assert.ok(texto.includes(t.dice), "la respuesta del agente queda igual");
  assert.ok((await caso.locator("[data-anuncia]").textContent()).includes(t.pasa), "se anuncia");
  assert.equal(await control.locator("label").nth(1).evaluate((x) => getComputedStyle(x).outlineStyle), "solid", "el foco se ve");
  assert.equal(await lugar(), y, "los botones no se corren");
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `desborda a ${width}`);
  await cerrar();
}

async function probarQuieto(navegador, url, parte, width) {
  const { page, cerrar } = await abrir(navegador, url, { width, reducedMotion: "reduce" });
  const caso = page.locator(`${parte} [data-comparacion]`);
  for (let i = 0; i < 3; i++) await caso.locator("[data-ir='1']").click();
  await caso.locator("input").nth(1).check();
  assert.equal(await caso.evaluate((x) => x.getAnimations({ subtree: true }).length), 0);
  await cerrar();
}

async function probarSinJs(navegador, url, parte, t, width) {
  const { page, cerrar } = await abrir(navegador, url, { width, javaScriptEnabled: false });
  const caso = page.locator(`${parte} [data-comparacion]`);
  assert.equal(await caso.locator(".comp-pasos").isVisible(), false);
  const tabla = caso.locator("table");
  assert.equal(await tabla.locator(".comp-grupo:visible").count(), 4);
  const texto = await tabla.innerText();
  for (const x of [t.pasa, t.noPasa, t.dice]) assert.ok(texto.includes(x), x);
  await cerrar();
}

async function probarVariacion(navegador, url, parte, width) {
  const { page, cerrar } = await abrir(navegador, url, { width });
  const variacion = page.locator(`${parte} [data-devoluciones]`);
  await page.locator(`${parte} [data-preguntame]`).click();
  assert.equal(await variacion.isVisible(), false, "no adelanta la respuesta");
  await page.locator(`${parte} textarea`).fill("Sí");
  await page.locator(`${parte} form [type=submit]`).click();
  for (const i of [0, 1]) {
    await variacion.locator("input").nth(i).check();
    assert.deepEqual(await variacion.locator("[data-devuelve]:visible").evaluateAll((xs) => xs.map((x) => x.dataset.devuelve)), [String(i)]);
  }
  await cerrar();
}
