// Prueba en navegador del caso en cuatro pasos (comparacion.json, docs/capsulas.md): con teclado y con el dedo, el cambio de
// resultado, la cuenta de tarjetas, el avance guardado de antes, los enlaces a otra cápsula, con menos movimiento, sin JS, sin
// estilos y con el caso roto. En Chromium y WebKit, en los dos idiomas y a cuatro tamaños. Arma aparte, como un atajo, una copia del curso en
// cápsulas de ejemplo con el caso de tools/fixtures/comparacion en su primera cápsula.
// Uso: node tools/probar-comparacion.mjs [--dejar <carpeta>]   deja ahí el sitio armado, para mirarlo a mano
//      node tools/probar-comparacion.mjs --sitio <carpeta>     prueba uno ya armado, sin armar nada
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { alturaDe, desplazar } from "./desplazamiento.mjs";
import { servidor } from "./servidor.mjs";

const TEXTOS = {
  "": { paso: "Paso", siguiente: "Siguiente", volver: "Volver al paso 1", pasa: "Pasa la prueba.", noPasa: "No pasa la prueba.", dice: "«Listo, las anoté».", tarjeta: (n, de) => `Tarjeta ${n} de ${de}`,
    pasos: ["Paso 1 de 4: Lo que se pide", "Paso 2 de 4: Lo que hace el agente", "Paso 3 de 4: Esperado y real", "Paso 4 de 4: El veredicto"],
    uno: ["Marta", "Estado inicial", "Esperado"], dos: ["Lo que dice el agente", "Lo que hizo"], tres: ["Esperado", "Real", "≠ No coinciden", "Probá cada resultado"], tresCoincide: ["Esperado", "Real", "= Coinciden", "Probá cada resultado"], cuatro: ["Lo que dice el agente", "Esperado", "Real", "≠ No coinciden", "Probá cada resultado"], anterior: "Anterior" },
  "/en": { paso: "Step", siguiente: "Next", volver: "Back to step 1", pasa: "It passes the test.", noPasa: "It fails the test.", dice: "“Done, I’ve entered them.”", tarjeta: (n, de) => `Card ${n} of ${de}`,
    pasos: ["Step 1 of 4: The request", "Step 2 of 4: What the agent does", "Step 3 of 4: Expected and actual", "Step 4 of 4: The verdict"],
    uno: ["Marta", "Initial state", "Expected"], dos: ["What the agent says", "What it did"], tres: ["Expected", "Actual", "≠ They don’t match", "Try each outcome"], tresCoincide: ["Expected", "Actual", "= They match", "Try each outcome"], cuatro: ["What the agent says", "Expected", "Actual", "≠ They don’t match", "Try each outcome"], anterior: "Previous" },
};
const TAMANOS = [[360, 684], [375, 667], [390, 844], [1280, 800]];
const RUTA = "/atajos/capsulas-ficticias/mirar/";
const CLAVE = "gufa:capsulas-ficticias:mirar/01";
// La primera cápsula: cuatro tarjetas de texto y una pregunta. El caso va después de la segunda.
const SIN_CASO = [1, 2, 3, 4, 5].map((n) => [n, 5]);
const CON_CASO = [1, 2, 3, 4, 5, 6].map((n) => [n, 6]);

const opcion = (nombre) => (process.argv.includes(nombre) ? resolve(process.argv[process.argv.indexOf(nombre) + 1]) : null);
const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
let srv;
try {
  const sitio = opcion("--sitio") ?? armar();
  if (opcion("--dejar")) cpSync(sitio, opcion("--dejar"), { recursive: true });
  srv = await servidor(sitio);
  const base = `http://127.0.0.1:${srv.address().port}`;
  probarHtml(sitio);
  await Promise.all([chromium, webkit].map(async (motor) => {
    const navegador = await motor.launch();
    try {
      for (const [idioma, t] of Object.entries(TEXTOS)) {
        const url = `${base}${idioma}${RUTA}`;
        for (const [width, height] of TAMANOS) await probarPasos(navegador, url, t, { width, height });
        await probarDedo(navegador, url, t);
        await probarPlegado(navegador, url);
        await probarAvance(navegador, url);
        await probarEnlace(navegador, url);
        await probarQuieto(navegador, url);
        await probarSinJs(navegador, url, t);
        await probarSinEstilos(navegador, url, t);
        await probarRoto(navegador, url, t);
      }
      console.log(`ok ${motor.name()} (caso en cuatro pasos: teclado, dedo, avance, enlaces, sin JS, sin estilos y roto)`);
    } finally {
      await navegador.close();
    }
  }));
} finally {
  srv?.close();
  rmSync(tmp, { recursive: true, force: true });
}

function armar() {
  const copia = join(tmp, "curso");
  cpSync(join(raiz, "tools/ejemplo-capsulas"), copia, { recursive: true });
  cpSync(join(raiz, "tools/fixtures/comparacion"), join(copia, "unidades/01-mirar/01-una-sola-idea"), { recursive: true });
  // El curso de ejemplo suma también el atajo de siempre, que no trae ningún caso.
  const env = { ...process.env, CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: `${copia},tools/fixtures/atajo` };
  for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
  execFileSync(process.execPath, ["tools/pathsto.mjs", "armar", "--outDir", join(tmp, "salida")], { cwd: raiz, env, stdio: ["ignore", "ignore", "inherit"] });
  return join(tmp, "salida");
}

/** Un curso sin casos no los nombra ni pide sus archivos. */
function probarHtml(sitio) {
  for (const idioma of Object.keys(TEXTOS)) {
    const leer = (ruta) => readFileSync(join(sitio, idioma, ruta, "index.html"), "utf8");
    assert.equal(leer(RUTA).match(/<link rel="stylesheet" href="[^"]*comparacion[^"]*"/g).length, 1);
    assert.doesNotMatch(leer("atajos/taller-ficticio/entrada"), /comparacion|data-con=/i);
  }
}

/** Los botones se aprietan con el teclado: el mouse de WebKit no siempre cae en su lugar mientras la página encaja. */
async function abrir(navegador, url, { width = 390, height = 844, antes, ...opciones } = {}) {
  const contexto = await navegador.newContext({ ...opciones, viewport: { width, height } });
  const page = await contexto.newPage();
  page.setDefaultTimeout(10_000);
  const fallas = [];
  page.on("pageerror", (e) => fallas.push(String(e)));
  await antes?.(page);
  await page.goto(url);
  if (opciones.javaScriptEnabled !== false) await page.evaluate(() => document.fonts.ready); // la letra de reserva mide otra cosa
  const tarjeta = page.locator("#c-01 [data-comparacion]");
  return { page, tarjeta, siguiente: tarjeta.locator("[data-ir='1']"), cerrar: async (esperadas = 0) => (assert.equal(fallas.length, esperadas, fallas.join("\n")), contexto.close()) };
}
/** Lo que dice cada tarjeta que se ve: la cuenta dibujada (--i y --n) y la del lector de pantalla. */
function cuenta(page) {
  return page.locator("#c-01 .cap-pasos").evaluateAll((xs) => xs.filter((x) => !x.closest("[hidden]")).map((x) => [Number(x.style.getPropertyValue("--i")), Number(x.style.getPropertyValue("--n")), x.textContent.trim()]));
}
function comoSeLee(lista, t) {
  return lista.map(([n, de]) => [n, de, t.tarjeta(n, de)]);
}
function guardado(page) {
  return page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
}

/** Los textos de la interfaz que se ven en el paso, en orden: el rótulo del paso, los de cada caja, si coinciden y el del control. */
function rotulos(tarjeta) {
  return tarjeta.evaluate((x) =>
    [...x.querySelectorAll("[data-titulo], .comp-vistas .comp-k, dt, .comp-coincide, .comp-chica, legend")].filter((y) => y.checkVisibility({ visibilityProperty: true })).map((y) => y.textContent.replace(/\s+/g, " ").trim()),
  );
}

async function probarPasos(navegador, url, t, { width, height }) {
  const { page, tarjeta, siguiente, cerrar } = await abrir(navegador, url, { width, height });
  const donde = `${width}x${height}`;
  assert.deepEqual(await cuenta(page), comoSeLee(CON_CASO, t));
  assert.ok(await tarjeta.evaluate((x) => x.previousElementSibling.querySelector("h3").textContent.length > 0 && !x.previousElementSibling.hidden), "la tarjeta de texto de antes sigue estando");
  // Dentro del caso: la tarjeta entra con una animación que corre lo que tiene adentro.
  const lugar = () => siguiente.evaluate((x) => Math.round(x.getBoundingClientRect().y - x.closest(".comparacion").getBoundingClientRect().y));
  const enfocado = (x) => x.evaluate((b) => b === document.activeElement && !b.disabled);
  const y = await lugar();
  assert.deepEqual(await rotulos(tarjeta), [t.pasos[0], ...t.uno]);
  assert.equal(await tarjeta.locator("[data-ir='-1']").innerText(), t.anterior);
  const control = tarjeta.locator(".comp-control");
  assert.equal(await control.isVisible(), false, "el control espera a que se vea el estado real");
  await siguiente.focus();
  for (const n of [2, 3, 4]) {
    // Enter y Espacio valen lo mismo.
    await page.keyboard.press(n === 3 ? "Space" : "Enter");
    assert.match(await tarjeta.locator(".comp-paso[aria-live]").innerText(), new RegExp(`^${t.paso} ${n} `));
    assert.equal(await tarjeta.locator(".comp-vista:visible").count(), 1);
    assert.deepEqual(await rotulos(tarjeta), [t.pasos[n - 1], ...[t.dos, t.tres, t.cuatro][n - 2]]);
    if (n < 4) assert.equal(await lugar(), y, `${donde}: del paso 1 al ${n} los botones no se corren`);
  }
  assert.equal(await siguiente.innerText(), t.volver);
  assert.ok(await enfocado(siguiente), "en el último paso, el botón apretado conserva el foco");
  assert.notEqual(await siguiente.evaluate((x) => getComputedStyle(x).outlineStyle), "none", "el foco del botón se ve");
  const vistas = tarjeta.locator(".comp-vistas");
  assert.ok((await vistas.innerText()).includes(t.noPasa));
  // Un resultado puede tener más texto que el otro: el control queda quieto.
  const alControl = () => control.evaluate((x) => Math.round(x.getBoundingClientRect().y - x.closest(".comparacion").getBoundingClientRect().y));
  const antes = await alControl();
  await control.locator("input").first().focus();
  await page.keyboard.press("ArrowDown");
  const texto = await vistas.innerText();
  assert.ok(texto.includes(t.pasa) && !texto.includes(t.noPasa), "cambia el veredicto");
  assert.ok(texto.includes(t.dice), "la respuesta del agente queda igual");
  assert.ok((await tarjeta.locator("[data-anuncia]").textContent()).includes(t.pasa), "se anuncia");
  assert.equal(await control.locator("label").nth(1).evaluate((x) => getComputedStyle(x).outlineStyle), "solid", "el foco de la opción se ve");
  assert.equal(await alControl(), antes, `${donde}: al cambiar el resultado el control no se corre`);
  // Lo que se toca mide 44 px o más, y nada se va de costado.
  for (const caja of await tarjeta.locator("label, button").evaluateAll((xs) => xs.map((x) => x.getBoundingClientRect()).map(({ width: w, height: h }) => ({ w, h })))) assert.ok(caja.w >= 44 && caja.h >= 44, `${donde}: una zona de ${caja.w} × ${caja.h}`);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${donde}: desborda de costado`);
  assert.ok(await tarjeta.evaluate((x) => [...x.querySelectorAll("*")].every((y) => y.closest(".sr-only") || y.getBoundingClientRect().right <= innerWidth + 0.5)), `${donde}: algo del caso se sale`);
  // La vuelta al paso 1, por «Volver al paso 1» y por Anterior: el foco queda siempre en un botón prendido.
  const enElUno = async () => {
    assert.match(await tarjeta.locator(".comp-paso").innerText(), new RegExp(`^${t.paso} 1 `));
    assert.equal(await siguiente.innerText(), t.siguiente);
    assert.ok(await enfocado(siguiente));
    assert.ok(await tarjeta.locator("[data-ir='-1']").isDisabled());
    assert.equal(await lugar(), y);
  };
  await siguiente.focus();
  await page.keyboard.press("Enter");
  await enElUno();
  await page.keyboard.press("Enter");
  await tarjeta.locator("[data-ir='-1']").focus();
  await page.keyboard.press("Enter");
  await enElUno();
  await cerrar();
}

/** Con el dedo, la tarjeta queda donde estaba en cada paso. */
async function probarDedo(navegador, url, t) {
  const { page, tarjeta, siguiente, cerrar } = await abrir(navegador, url, { width: 375, height: 667, hasTouch: true });
  await tarjeta.evaluate((x) => (x.id = "caso"));
  await desplazar(page, () => page.evaluate(() => document.getElementById("caso").scrollIntoView({ block: "start", behavior: "instant" })));
  const antes = await alturaDe(page, "caso");
  for (let i = 0; i < 3; i++) await siguiente.tap();
  await tarjeta.locator(".comp-control label").nth(1).tap();
  assert.ok((await tarjeta.locator(".comp-vistas").innerText()).includes(t.pasa));
  const despues = await alturaDe(page, "caso");
  assert.ok(Math.abs(despues - antes) <= 2, `al tocar, la página se corre de ${antes} a ${despues}`);
  await cerrar();
}

/** «Ya leí, preguntame» pliega también el caso, y al contestar vuelve con lo demás. */
async function probarPlegado(navegador, url) {
  const { page, tarjeta, cerrar } = await abrir(navegador, url);
  await page.locator("#c-01 [data-preguntame]").press("Enter");
  assert.equal(await tarjeta.isVisible(), false, "de memoria, sin el caso a la vista");
  await page.locator("#c-01 .cap-opciones input").first().press("Space");
  await page.locator("#c-01 form [type=submit]").press("Enter");
  assert.ok(await tarjeta.isVisible());
  await cerrar();
}

/** Lo guardado antes de que la cápsula tuviera el caso sigue igual, se ve, y usar el caso no lo cambia. */
async function probarAvance(navegador, url) {
  const avance = { completos: ["leida"], fechas: { leida: new Date().toISOString() }, entregas: {}, autoev: { cuantas: { respuesta: "0", correcta: true } }, repasos: {} };
  const { page, tarjeta, siguiente, cerrar } = await abrir(navegador, url, {
    antes: (page) => page.addInitScript(([clave, valor]) => localStorage.getItem(clave) ?? localStorage.setItem(clave, valor), [CLAVE, JSON.stringify(avance)]),
  });
  const ver = async () => {
    assert.deepEqual(JSON.parse(await page.evaluate((clave) => localStorage.getItem(clave), CLAVE)), avance);
    assert.ok(await page.locator("#c-01 [data-leida]").isVisible(), "sigue leída");
    assert.ok(await page.locator("#c-01 .cap-opciones input").first().isChecked(), "sigue contestada");
  };
  await ver();
  const antes = await guardado(page);
  for (let i = 0; i < 3; i++) await siguiente.press("Enter");
  await tarjeta.locator("input").nth(1).press("Space");
  assert.equal(await guardado(page), antes, "el caso no guarda nada");
  await page.reload();
  await ver();
  await cerrar();
}

/** Un enlace a otra cápsula llega a esa cápsula, aunque arriba haya aparecido el caso. */
async function probarEnlace(navegador, url) {
  const { page, tarjeta, cerrar } = await abrir(navegador, `${url}#c-02`);
  assert.ok(await tarjeta.isVisible());
  await page.waitForFunction(() => Math.abs(document.querySelector("#c-02 .cap-tarjeta").getBoundingClientRect().top - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)) <= 8, null, { timeout: 10_000 });
  await cerrar();
}

async function probarQuieto(navegador, url) {
  const { tarjeta, siguiente, cerrar } = await abrir(navegador, url, { reducedMotion: "reduce" });
  for (let i = 0; i < 3; i++) await siguiente.press("Enter");
  await tarjeta.locator("input").nth(1).press("Space");
  assert.equal(await tarjeta.evaluate((x) => x.getAnimations({ subtree: true }).length), 0);
  await cerrar();
}

/** Sin JS se leen las tarjetas de texto, todas, y el caso no aparece ni cuenta. */
async function probarSinJs(navegador, url, t) {
  const { page, tarjeta, cerrar } = await abrir(navegador, url, { javaScriptEnabled: false });
  await sinCaso(page, t);
  assert.equal(await tarjeta.isVisible(), false);
  await cerrar();
}

/** Sin su hoja se ve un paso por vez y un solo resultado, aunque sin dibujar. */
async function probarSinEstilos(navegador, url, t) {
  const { tarjeta, siguiente, cerrar } = await abrir(navegador, url, { antes: (page) => page.route(/comparacion[^/]*\.css/, (ruta) => ruta.abort()) });
  assert.deepEqual(await rotulos(tarjeta), [t.pasos[0], ...t.uno]);
  const vistas = tarjeta.locator(".comp-vistas");
  const veredictos = () => tarjeta.locator(".comp-fallo strong:visible").count();
  for (const [i, espera] of [t.dos, t.tres, t.cuatro].entries()) {
    assert.equal(await veredictos(), 0, "el veredicto espera al último paso");
    await siguiente.press("Enter");
    assert.deepEqual(await rotulos(tarjeta), [t.pasos[i + 1], ...espera]);
  }
  assert.ok((await vistas.innerText()).includes(t.noPasa) && !(await vistas.innerText()).includes(t.pasa), "un solo veredicto");
  await tarjeta.locator("input").nth(1).press("Space");
  assert.ok((await vistas.innerText()).includes(t.pasa) && !(await vistas.innerText()).includes(t.noPasa), "un solo veredicto");
  await tarjeta.locator("[data-ir='-1']").press("Enter");
  assert.deepEqual(await rotulos(tarjeta), [t.pasos[2], ...t.tresCoincide]);
  await cerrar();
}

/** Si el caso no arranca, su tarjeta se va y la página queda como sin él. */
async function probarRoto(navegador, url, t) {
  const { page, tarjeta, cerrar } = await abrir(navegador, url, {
    antes: (page) => page.route(url, async (ruta) => {
      const respuesta = await ruta.fetch();
      const html = await respuesta.text();
      await ruta.fulfill({ response: respuesta, body: html.replace(/ data-ir="-1"/, "") });
    }),
  });
  await tarjeta.waitFor({ state: "detached" });
  await sinCaso(page, t);
  await page.locator("#c-01 [data-preguntame]").press("Enter");
  assert.ok(await page.locator("#c-01 form").isVisible(), "lo demás anda");
  await cerrar(1);
}
async function sinCaso(page, t) {
  assert.deepEqual(await cuenta(page), comoSeLee(SIN_CASO, t));
  assert.equal(await page.locator("#c-01 .cap-parte:visible").count(), 4);
}
