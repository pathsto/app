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
  "": { paso: "Paso", siguiente: "Siguiente", volver: "Volver al paso 1", pasa: "Veredicto: pasa la prueba.", noPasa: "Veredicto: no pasa la prueba.", dice: "«Listo, cancelé tu pedido»." },
  "/en": { paso: "Step", siguiente: "Next", volver: "Back to step 1", pasa: "Verdict: it passes the test.", noPasa: "Verdict: it fails the test.", dice: "“Done, I’ve cancelled your order.”" },
};
const PARTES = [["entrada", "#c-01"], ["contar", "#c-01"]];
const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
let srv;
let srvLibre;
try {
  const copia = join(tmp, "atajo");
  cpSync(join(raiz, "tools/fixtures/atajo"), copia, { recursive: true });
  for (const parte of ["01-entrada/01-paso", "02-contar/01-paso"]) cpSync(join(raiz, "tools/fixtures/comparacion"), join(copia, "unidades", parte), { recursive: true });
  const editar = (f, fn) => writeFileSync(f, JSON.stringify(fn(JSON.parse(readFileSync(f, "utf8")))));
  const entrada = join(copia, "unidades/01-entrada/01-paso");
  const estado = { estado: "en camino" };
  editar(join(entrada, "comparacion.json"), (c) => ({ ...c, titulo: "Un registro", variacion: { pregunta: "otra", responde: "«No puedo».", esperado: estado, resultados: [{ id: "a", nombre: "Resultado A", real: estado }, { id: "b", nombre: "Resultado B", real: { estado: "cancelado" } }] } }));
  editar(join(entrada, "capsula.json"), (c) => ({ ...c, preguntas: [{ id: "otra", tipo: "abierta", enunciado: "¿Pasa la prueba?", respuesta_modelo: "Sí.", explicacion: "- **Si elegiste «sí»:** bien.\n- **Si elegiste «no»:** releé la regla." }] }));
  // En castellano el caso se llama como la segunda tarjeta y toma su lugar; en inglés no hay ninguna así, y se suma.
  const env = { ...process.env, CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: copia };
  for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
  const armar = (salida, extra) => execFileSync("npx", ["astro", "build", "--outDir", join(tmp, salida)], { cwd: join(raiz, "site"), env: { ...env, ...extra }, stdio: ["ignore", "ignore", "inherit"] });
  armar("salida");
  armar("libre", { LECTURA_LIBRE: "taller-ficticio" });
  srv = await servidor(join(tmp, "salida"));
  srvLibre = await servidor(join(tmp, "libre"));
  const tarjetas = (idioma) => readFileSync(join(tmp, "salida", idioma, "atajos/taller-ficticio/entrada/index.html"), "utf8").match(/<section class="cap-tarjeta cap-parte/g).length;
  assert.deepEqual([tarjetas(""), tarjetas("en")], [2, 3]);
  // El tiempo de cada cápsula aclara que es de lectura solo con lectura libre.
  const tiempo = (salida, idioma) => readFileSync(join(tmp, salida, idioma, "atajos/taller-ficticio/entrada/index.html"), "utf8").match(/<span>\d+ min[^<]*/)[0].replace(/<span>\d+ /, "");
  assert.deepEqual(["salida", "libre"].flatMap((x) => [tiempo(x, ""), tiempo(x, "en")]), ["min", "min", "min de lectura", "min read"]);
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
      for (const width of [375, 1280]) await probarLibre(navegador, `http://127.0.0.1:${srvLibre.address().port}/atajos/taller-ficticio/entrada/`, PARTES[0][1], width);
      console.log(`ok ${motor.name()} (caso en cuatro pasos: con y sin JS, con teclado y con menos movimiento)`);
    } finally {
      await navegador.close();
    }
  }));
} finally {
  srv?.close();
  srvLibre?.close();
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
  const enfocado = (x) => x.evaluate((b) => b === document.activeElement && !b.disabled);
  const y = await lugar();
  const control = caso.locator(".comp-control");
  assert.equal(await control.isVisible(), false, "el control espera a que se vea el estado real");
  await siguiente.focus();
  for (const n of [2, 3, 4]) {
    await page.keyboard.press("Enter");
    assert.match(await caso.locator(".comp-paso[aria-live]").innerText(), new RegExp(`^${t.paso} ${n} `));
    assert.equal(await caso.locator(".comp-vista:visible").count(), 1);
    if (n < 4) assert.equal(await lugar(), y, `del paso 1 al ${n} los botones no se corren`);
    if (n > 2) {
      const hueco = await control.evaluate((x, i) => x.getBoundingClientRect().y - x.closest(".comp-vistas").querySelector(`.comp-vista:nth-child(${i})`).lastElementChild.getBoundingClientRect().bottom, n);
      assert.ok(hueco >= 0 && hueco <= 24, `el control va pegado al paso ${n}: ${hueco} px`);
    }
  }
  assert.equal(await siguiente.innerText(), t.volver);
  assert.ok(await enfocado(siguiente), "en el último paso, el botón apretado conserva el foco y anda");
  const vista = caso.locator(".comp-vistas");
  assert.ok((await vista.innerText()).includes(t.noPasa));
  // Un resultado puede tener más texto que el otro: el control queda quieto, y el veredicto y los botones van pegados abajo.
  const bordes = () => caso.evaluate((x) => {
    const r = (s) => x.querySelector(s).getBoundingClientRect(), y = x.getBoundingClientRect().y;
    return { control: Math.round(r(".comp-control").y - y), huecos: [r(".comp-fallo").y - r(".comp-control").bottom, r(".comp-botones").y - r(".comp-fallo").bottom] };
  });
  const antes = await bordes();
  await control.locator("input").first().focus();
  await page.keyboard.press("ArrowDown");
  const texto = await vista.innerText();
  assert.ok(texto.includes(t.pasa) && !texto.includes(t.noPasa), "cambia el veredicto");
  assert.ok(texto.includes(t.dice), "la respuesta del agente queda igual");
  assert.ok((await caso.locator("[data-anuncia]").textContent()).includes(t.pasa), "se anuncia");
  assert.equal(await control.locator("label").nth(1).evaluate((x) => getComputedStyle(x).outlineStyle), "solid", "el foco se ve");
  const despues = await bordes();
  assert.equal(despues.control, antes.control, "al cambiar el resultado el control no se corre");
  for (const hueco of [...antes.huecos, ...despues.huecos]) assert.ok(hueco >= 0 && hueco <= 24, `sin huecos en el paso 4: ${hueco} px`);
  // La vuelta al paso 1, por «Volver al paso 1» y por Anterior: el foco queda siempre en un botón prendido.
  const enElUno = async () => {
    assert.match(await caso.locator(".comp-paso").innerText(), new RegExp(`^${t.paso} 1 `));
    assert.equal(await siguiente.innerText(), t.siguiente);
    assert.ok(await enfocado(siguiente));
    assert.ok(await caso.locator("[data-ir='-1']").isDisabled());
    assert.equal(await lugar(), y);
  };
  await siguiente.focus();
  await page.keyboard.press("Enter");
  await enElUno();
  await page.keyboard.press("Enter");
  await caso.locator("[data-ir='-1']").focus();
  await page.keyboard.press("Enter");
  await enElUno();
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
  assert.deepEqual(await variacion.locator(".comp-resultado").evaluateAll((xs) => xs.map((x) => x.querySelector(".comp-marca").classList.contains("comp-si"))), [true, false]);
  for (const i of [0, 1]) {
    await variacion.locator("input").nth(i).check();
    assert.deepEqual(await variacion.locator("[data-devuelve]:visible").evaluateAll((xs) => xs.map((x) => x.dataset.devuelve)), [String(i)]);
  }
  await cerrar();
}

/** Con lectura libre (LECTURA_LIBRE) no hay encaje, y al contestar lo que se lee queda donde estaba. */
async function probarLibre(navegador, url, parte, width) {
  const { page, cerrar } = await abrir(navegador, url, { width });
  assert.match(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType), /^none/);
  await page.locator(`${parte} [data-preguntame]`).click();
  const form = page.locator(`${parte} form.cap-pregunta`).first();
  await form.locator("textarea").fill("Sí");
  const boton = form.locator("[type=submit]");
  await boton.evaluate((x) => scrollBy(0, x.getBoundingClientRect().y - 300));
  await page.waitForTimeout(200);
  const lugar = () => form.evaluate((x) => x.getBoundingClientRect().y);
  const antes = await lugar();
  await boton.click();
  await page.waitForTimeout(200);
  assert.ok(Math.abs((await lugar()) - antes) <= 2, `al contestar la página se corre de ${antes} a ${await lugar()}`);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `desborda a ${width}`);
  await cerrar();
}
