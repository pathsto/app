// Prueba en navegador de una parte de un atajo sin preguntas: se marca como leída a mano y no vuelve en los repasos.
// Los atajos de hoy tienen preguntas en todas sus partes, y capsula.json las exige. Por eso arma aparte, sin validar, una
// copia del atajo de ejemplo (tools/fixtures/atajo) con una parte sin preguntas.
// Uso: node tools/probar-sin-preguntas.mjs [carpeta para capturas]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { raiz } from "./carrera.mjs";

const CAPTURAS = process.argv[2] ? resolve(process.argv[2]) : null;
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const ID = "sin-preguntas";
const PARTE = "contar/02";
const DIA = 86_400_000;

const tmp = mkdtempSync(join(raiz, "site", "dist-prueba-"));
const DIST = join(tmp, "salida");
let srv, navegador;
try {
  const copia = join(tmp, "atajo");
  cpSync(join(raiz, "tools/fixtures/atajo"), copia, { recursive: true });
  for (const [ruta, cambio] of [["capsulas.json", { id: ID }], ["unidades/02-contar/02-paso/capsula.json", { preguntas: [] }]]) {
    const f = join(copia, ruta);
    writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), ...cambio }));
  }
  const env = { ...process.env, CONTENT_DIR: "tools/ejemplo", BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: copia };
  for (const v of ["CAMINOS", "CARRERAS"]) delete env[v];
  execFileSync(process.execPath, ["tools/pathsto.mjs", "armar", "--outDir", DIST], { cwd: raiz, env, stdio: ["ignore", "ignore", "inherit"] });

  srv = createServer((req, res) => {
    let ruta = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!ruta.startsWith(DIST)) return res.writeHead(403).end();
    if (existsSync(ruta) && statSync(ruta).isDirectory()) ruta = join(ruta, "index.html");
    if (!existsSync(ruta)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream" });
    createReadStream(ruta).pipe(res);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  navegador = await chromium.launch();
  if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
  for (const [idioma, otro, boton, aviso] of [["", "/en", "Marcar como leída", "Marcada como leída."], ["/en", "", "Mark as read", "Marked as read."]]) {
    const plan = `${idioma}/atajos/${ID}/`;
    probarHtml(plan);
    await probarSinJs(base + plan);
    for (const width of [1280, 320]) await probarMarcar({ base, plan, otro: `${otro}/atajos/${ID}/`, boton, aviso, width });
    console.log(`ok ${plan} (parte sin preguntas: con y sin JS, 1280 y 320 px)`);
  }
} finally {
  await navegador?.close();
  srv?.close();
  rmSync(tmp, { recursive: true, force: true });
}

/** Solo la parte sin preguntas lleva el botón y queda sin sección de memoria; el catálogo lo dice en las tres páginas. */
function probarHtml(plan) {
  const leer = (ruta) => readFileSync(join(DIST, plan, ruta, "index.html"), "utf8");
  const [con, sin] = leer("contar").split('<li class="cap-capsula').slice(1);
  assert.doesNotMatch(con, /data-marcar/);
  assert.match(sin, /data-marcar/);
  assert.doesNotMatch(leer("contar") + leer(""), /c-02-pregunta/);
  assert.match(sin, /class="seguir cap-siguiente" href="#cap-fin"/);
  assert.doesNotMatch(sin.split('data-marcar')[1].split("</div>")[0], /c[aá]psul/i);
  for (const [ruta, marca] of [["", "data-curso-datos"], ["contar", "data-capsulas-datos"], ["repaso", "data-capsulas-datos"]]) {
    const { catalogo } = JSON.parse(leer(ruta).split(`${marca}>`)[1].split("</script>")[0]);
    assert.deepEqual(catalogo.filter((c) => "sinPreguntas" in c).map((c) => c.id), [PARTE], plan + ruta);
  }
}

async function probarSinJs(plan) {
  const page = await navegador.newPage({ javaScriptEnabled: false });
  await page.goto(`${plan}contar/`);
  assert.equal(await page.locator("[data-marcar]").isVisible(), false, "sin JS no aparece el botón");
  assert.ok(await page.locator("#c-02 .cap-siguiente").isVisible(), "sin JS se puede seguir");
  await page.close();
}

async function probarMarcar({ base, plan, otro, boton, aviso, width }) {
  const contexto = await navegador.newContext({ viewport: { width, height: 800 }, colorScheme: width === 320 ? "dark" : "light" });
  const page = await contexto.newPage();
  page.setDefaultTimeout(6000);
  const errores = [];
  const pedidas = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("request", (r) => pedidas.push(new URL(r.url()).pathname));
  await contexto.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
  const parte = page.locator("#c-02");
  const marcar = parte.getByRole("button", { name: boton });
  const guardado = (id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), `gufa:${ID}:${id}`);
  const quedaMarcada = async (texto) => {
    await parte.locator("[data-leida]").waitFor({ state: "visible" });
    assert.equal(await parte.locator("[data-marcar] button").isVisible(), false);
    assert.equal(await parte.getByRole("status").innerText(), texto);
  };

  await page.goto(`${base}${plan}contar/`);
  await marcar.waitFor();
  assert.equal(await guardado(PARTE), null, "entrar no la marca");
  assert.ok((await marcar.boundingBox()).height >= 44);
  // Las respuestas de cuando la parte tenía preguntas no la dan por leída, y se conservan al marcarla.
  await page.evaluate((k) => localStorage.setItem(k, '{"autoev":{"vieja":{"respuesta":"1","correcta":true}}}'), `gufa:${ID}:${PARTE}`);
  await page.reload();
  await marcar.waitFor();
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "desborde al duplicar la letra");
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  if (CAPTURAS) {
    await marcar.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(CAPTURAS, `${plan.startsWith("/en") ? "en" : "es"}-${width}-antes.png`) });
  }
  await marcar.focus();
  await page.keyboard.press("Enter");
  await quedaMarcada(aviso);
  assert.ok(await parte.locator("[data-marcar] p").evaluate((p) => p === document.activeElement), "el foco queda en el aviso");
  if (CAPTURAS) await page.screenshot({ path: join(CAPTURAS, `${plan.startsWith("/en") ? "en" : "es"}-${width}-despues.png`) });
  const e = await guardado(PARTE);
  assert.deepEqual([e.completos, Object.keys(e.fechas), e.autoev], [["leida"], ["leida"], { vieja: { respuesta: "1", correcta: true } }]);
  assert.equal(await guardado("contar/01"), null, "no toca las otras partes");
  await page.reload();
  await quedaMarcada(aviso);
  await page.goto(`${base}${otro}contar/`);
  await quedaMarcada(aviso === "Marked as read." ? "Marcada como leída." : "Marked as read.");

  // Al otro día y a los tres: ni el plan ni la unidad anuncian un repaso, y la página de repaso dice que no hay.
  const leidaHace = (id, dias) =>
    page.evaluate(([k, fecha]) => localStorage.setItem(k, JSON.stringify({ completos: ["leida"], fechas: { leida: fecha }, entregas: {}, autoev: {}, repasos: {} })), [`gufa:${ID}:${id}`, new Date(Date.now() - dias * DIA).toISOString()]);
  for (const dias of [1, 3]) {
    await leidaHace(PARTE, dias);
    pedidas.length = 0;
    await page.goto(base + plan);
    await page.locator('.fila[data-id="contar/02"] .num.ok').waitFor();
    assert.equal(await page.locator("[data-repasar]").isVisible(), false, "el plan anuncia un repaso vacío");
    await page.goto(`${base}${plan}repaso/`);
    await page.locator("[data-sin-repasos]").waitFor({ state: "visible" });
    await page.goto(`${base}${plan}contar/`);
    await quedaMarcada(aviso);
    assert.ok(!pedidas.some((p) => p.endsWith("preguntas.json")), "no baja las preguntas si no toca repasar");
  }
  // Con otra parte leída ayer, que sí tiene preguntas, el plan cuenta una sola.
  await leidaHace("contar/01", 1);
  await page.goto(base + plan);
  await page.locator("[data-repasar]").waitFor({ state: "visible" });
  assert.match(await page.locator("[data-repasar]").innerText(), /\b1\b/);
  assert.deepEqual(errores, []);
  await contexto.close();
}
