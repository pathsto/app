// Prueba en Chromium y WebKit de los cierres de un atajo (docs/atajos.md): cada uno en su página, con los enlaces de antes,
// el botón atrás, el avance y el repaso como cuando estaban en la de su etapa, y con un enlace que anda sin JavaScript.
// Uso: node tools/probar-cierres.mjs <carpeta del sitio armado> <carpeta del atajo>
import assert from "node:assert/strict";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { partesDelPlan } from "../site/src/lib/plan-atajo.ts";

const [DIST, ATAJO] = process.argv.slice(2).map((p) => resolve(p));
const plan = JSON.parse(readFileSync(join(ATAJO, "atajo.json"), "utf8"));
const lecciones = new Map(plan.etapas.flatMap((e) => e.lecciones.map((l) => [`${e.id}/${String(l.numero).padStart(2, "0")}`, l])));
const { lecciones: textos } = JSON.parse(readFileSync(new URL("../site/src/textos/es.json", import.meta.url), "utf8"));
const { grupo } = partesDelPlan(plan).find((p) => p.grupo);
const cierres = partesDelPlan(plan).filter((p) => p.grupo).map((p) => p.id);
assert.ok(cierres.length > 1, "el atajo tiene cierres a elección");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const srv = createServer((req, res) => {
  let ruta = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (ruta.startsWith(DIST) && existsSync(ruta) && statSync(ruta).isDirectory()) ruta = join(ruta, "index.html");
  if (!ruta.startsWith(DIST) || !existsSync(ruta)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream" });
  createReadStream(ruta).pipe(res);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${srv.address().port}`;
try {
  await Promise.all([chromium, webkit].map(async (motor) => {
    const navegador = await motor.launch();
    try {
      await Promise.all(["", "/en"].flatMap((idioma) => [390, 1440].map((width) => probar(navegador, motor.name(), idioma, width))));
    } finally {
      await navegador.close();
    }
  }));
} finally {
  srv.close();
}

async function probar(navegador, motor, idioma, width) {
  const inicio = `${idioma}/atajos/${plan.id}/`;
  // En macOS WebKit puede enviar el ratón fuera de la ventana tras volver atrás.
  // El toque sigue comprobando que el control recibe el evento en su posición.
  const tactil = motor === "webkit" && process.platform === "darwin";
  const pulsar = (control) => tactil ? control.tap() : control.click();
  const marcar = async (control) => {
    if (!tactil) return control.check();
    await control.tap();
    assert.ok(await control.isChecked());
  };
  const contexto = await navegador.newContext({ hasTouch: tactil, viewport: { width, height: 800 } });
  const page = await contexto.newPage();
  page.setDefaultTimeout(6000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const guardado = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:")).sort()));
  for (const id of cierres) {
    const [etapa, nn] = id.split("/");
    const suya = `${inicio}${id}/`;
    const caso = `${motor} ${width} ${suya}`;
    // Un enlace de antes, a la lección o a una sección, lleva a lo mismo en la página nueva. Atrás vuelve a donde estaba.
    const { practica, solucion, preguntas } = lecciones.get(id);
    for (const seccion of ["", practica && "-practica", solucion && "-solucion", preguntas && "-pregunta-1"].filter((x) => x !== undefined)) {
      await page.goto(base + inicio);
      await page.goto(`${base}${inicio}${etapa}/#c-${nn}${seccion}`).catch(() => {}); // el cambio de página interrumpe a la primera
      await page.waitForURL(base + suya + (seccion && `#c-${nn}${seccion}`));
      if (seccion) await page.waitForFunction((id) => { const top = document.getElementById(id)?.getBoundingClientRect().top; return top >= 0 && top < innerHeight / 2; }, `c-${nn}${seccion}`);
      await page.goBack();
      await page.waitForURL(base + inicio);
    }
    // También un enlace de antes dentro de la misma etapa.
    await page.goto(`${base}${inicio}${etapa}/`);
    await page.evaluate((ancla) => (location.hash = ancla), `c-${nn}`);
    await page.waitForURL(base + suya);
    await page.goBack();
    await page.waitForURL(`${base}${inicio}${etapa}/`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: desborde en la etapa`);
    if (!idioma) assert.ok((await page.locator(`#c-${nn}`).innerText()).includes(lecciones.get(id).ficha?.elegilo_si ?? ""), `${caso}: «Elegilo si»`);
    // Desde la tarjeta de la etapa, con el teclado.
    await page.evaluate(() => localStorage.clear());
    await page.locator(`#c-${nn} a.btn`).press("Enter");
    await page.waitForURL(base + suya);
    assert.equal(await page.locator("h1").count(), 1);
    assert.ok(await page.locator("h1").innerText());
    assert.equal(await page.locator("li[data-id]").count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: desborde`);
    // Arriba, lo que hay que saber para empezarlo; las secciones, a la vista en Contenidos y con el mismo nivel de título.
    const { ficha } = lecciones.get(id);
    const cabeza = await page.locator("#cap-inicio").innerText();
    if (!idioma) for (const texto of [ficha?.requisitos, textos.eleccionNota.split("{")[0]]) assert.ok(cabeza.includes(texto ?? ""), `${caso}: falta «${texto}»`);
    assert.equal(await page.locator("#cap-inicio a").first().getAttribute("href"), `${inicio}${etapa}/`);
    assert.equal(await page.locator("#cap-fin .btn.secundario").getAttribute("href"), `${inicio}#eleccion-${grupo}`);
    if (width === 390) await pulsar(page.locator(".recorrido-boton"));
    assert.ok(await page.locator("[data-seccion=lectura]").isVisible(), `${caso}: las secciones, en Contenidos`);
    if (width === 390) await pulsar(page.locator(".recorrido-boton"));
    assert.equal(await page.locator("h3.sr-only, .cap-practica > h3").count(), 0);
    // Lo que se contesta queda en la clave de siempre, y se ve como hecho en los tres lados.
    for (const form of await page.locator("form.cap-pregunta").all()) {
      if ((await form.getAttribute("data-tipo")) === "opcion") await marcar(form.locator("input").first());
      else await form.locator("textarea").fill("Una respuesta");
      await pulsar(form.locator("[type=submit]"));
      if (await form.locator("[data-sabia=si]").count()) await pulsar(form.locator("[data-sabia=si]"));
    }
    if (!preguntas) await pulsar(page.locator("[data-marcar] button"));
    assert.ok(await page.locator("h1 [data-leida]").isVisible(), `${caso}: la marca, en el título`);
    assert.ok(await page.evaluate(([c, id]) => JSON.parse(localStorage.getItem(`gufa:${c}:${id}`)).completos.includes("leida"), [plan.id, id]), `${caso}: la clave de avance`);
    const hecho = await guardado();
    await pulsar(page.locator("#cap-fin .btn").first());
    await page.waitForURL(base + inicio);
    assert.ok(await page.locator(`.fila[data-id="${id}"] .num.ok`).isVisible(), `${caso}: hecho en el plan`);
    await page.goto(`${base}${inicio}${etapa}/`);
    assert.ok(await page.locator(`#c-${nn} [data-leida]`).isVisible(), `${caso}: hecho en la etapa`);
    assert.equal(await guardado(), hecho, `${caso}: pasar de una página a otra no cambia el avance`);
    await page.evaluate(() => { localStorage.clear(); dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); });
    assert.ok(await page.locator(`#c-${nn} [data-leida]`).isHidden(), `${caso}: con «atrás», la etapa se dibuja con lo guardado`);
    if (!preguntas) continue;
    // Un repaso entra también en la página del cierre, después de su final, y el del cierre vuelve a su página.
    await page.evaluate(([c, id, leida]) => localStorage.setItem(`gufa:${c}:${id}`, JSON.stringify({ completos: ["leida"], fechas: { leida } })), [plan.id, id, new Date(Date.now() - 2 * 86_400_000).toISOString()]);
    const otro = cierres.find((x) => x !== id);
    await page.goto(`${base}${inicio}${otro}/`);
    // Arriba, solo cuántas preguntas son y el enlace, que con el teclado baja al repaso; atrás vuelve arriba.
    const aviso = page.locator("[data-hay-repaso]");
    await aviso.waitFor();
    assert.equal(await page.locator("[data-repaso-volver]").first().getAttribute("href"), suya, `${caso}: volver del repaso`);
    const orden = await page.locator("[data-continua] > li").evaluateAll((ls) => ls.map((li) => (li.matches(".cap-repaso") ? "repaso" : li.id === "cap-fin" ? "fin" : "cierre")).join(" "));
    assert.match(orden, /^cierre fin( repaso)+$/, `${caso}: el repaso, después del cierre`);
    const cuantas = await page.locator(".cap-repaso form").count();
    const { one, other } = JSON.parse(readFileSync(new URL(`../site/src/textos/${idioma ? "en" : "es"}.json`, import.meta.url), "utf8")).lecciones.hayRepaso;
    assert.ok((await aviso.innerText()).startsWith((cuantas === 1 ? one : other).replace("{n}", cuantas)), `${caso}: el aviso`);
    assert.deepEqual(await page.evaluate(() => [scrollY, document.activeElement.tagName]), [0, "BODY"], `${caso}: el repaso no mueve la página ni el foco`);
    await aviso.locator("a").press("Enter");
    const alaVista = () => { const top = document.querySelector(".cap-repaso").getBoundingClientRect().top; return top >= -4 && top < innerHeight / 2; };
    await page.waitForFunction(alaVista);
    await page.goBack();
    await page.waitForFunction(() => scrollY < 5 && !location.hash);
    // Una dirección con ancla cae en su lugar aunque el aviso entre arriba.
    const ancla = `c-${otro.split("/")[1]}-pregunta-1`;
    if (lecciones.get(otro).preguntas) {
      await page.goto(`${base}${inicio}`);
      await page.goto(`${base}${inicio}${otro}/#${ancla}`);
      await aviso.waitFor({ state: "attached" });
      await page.waitForFunction((id) => { const top = document.getElementById(id).getBoundingClientRect().top; return !document.querySelector("[data-hay-repaso]").hidden && top >= 0 && top < innerHeight / 2; }, ancla);
    }
    // Contestadas todas, el aviso se va y el foco queda en la devolución.
    for (const form of await page.locator(".cap-repaso form").all()) {
      if ((await form.getAttribute("data-tipo")) === "opcion") await marcar(form.locator("input").first());
      else await form.locator("textarea").fill("Una respuesta");
      await pulsar(form.locator("[type=submit]"));
      if (await form.locator("[data-sabia=si]").count()) await pulsar(form.locator("[data-sabia=si]"));
      assert.ok(await form.locator("[data-devolucion]").evaluate((el) => el === document.activeElement), `${caso}: el foco, en la devolución`);
    }
    assert.ok(await aviso.isHidden(), `${caso}: sin nada para repasar, sin aviso`);
    // Al final del repaso, con el teclado, se vuelve al título del cierre, con el foco ahí; Tab sigue desde arriba.
    const alComienzo = page.locator("[data-al-comienzo] a");
    assert.ok(await alComienzo.evaluate((a) => !!([...document.querySelectorAll(".cap-repaso")].at(-1).compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING)), `${caso}: volver al comienzo, después del repaso`);
    await alComienzo.press("Enter");
    await page.waitForFunction(() => { const { top, bottom } = document.querySelector("h1").getBoundingClientRect(); return document.activeElement.tagName === "H1" && top >= 0 && bottom <= innerHeight; });
    await page.evaluate(() => localStorage.clear());
  }
  assert.deepEqual(errores, []);
  // Sin JavaScript, el enlace de antes muestra la tarjeta, y su botón lleva al cierre.
  const sinJs = await (await navegador.newContext({ javaScriptEnabled: false, hasTouch: tactil, viewport: { width, height: 800 } })).newPage();
  const [etapa, nn] = cierres[0].split("/");
  await sinJs.goto(`${base}${inicio}${etapa}/#c-${nn}`);
  const boton = sinJs.locator(`#c-${nn} a.btn`);
  assert.ok(await boton.isVisible());
  assert.ok((await boton.boundingBox()).height >= 43.5);
  await pulsar(boton);
  await sinJs.waitForURL(base + inicio + cierres[0] + "/");
  assert.equal(new URL(sinJs.url()).pathname, `${inicio}${cierres[0]}/`);
  assert.ok(await sinJs.locator(`#c-${nn}`).isVisible());
  console.log(`ok ${motor} ${inicio} (cierres, ${width}px)`);
}
