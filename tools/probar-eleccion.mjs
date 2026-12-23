// Prueba en navegador de las lecciones optativas y a elección de un atajo (docs/atajos.md): cómo se siguen y qué se recuerda en la página de cada etapa.
// Uso: node tools/probar-eleccion.mjs <carpeta del sitio armado> <carpeta del atajo>
import assert from "node:assert/strict";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { partesDelPlan } from "../site/src/lib/plan-atajo.ts";

const [DIST, ATAJO] = process.argv.slice(2).map((p) => resolve(p));
const plan = JSON.parse(readFileSync(join(ATAJO, "atajo.json"), "utf8"));
const partes = partesDelPlan(plan);
const conPreguntas = new Set(plan.etapas.flatMap((e) => e.lecciones.filter((l) => l.preguntas?.length > 1).map((l) => `${e.id}/${String(l.numero).padStart(2, "0")}`)));
const ids = (filtro) => partes.filter(filtro).map((p) => p.id);
const obligatorias = ids((p) => !p.optativa && !p.grupo);
const cierres = ids((p) => p.grupo);
const larga = ids((p) => p.optativa).find((id) => conPreguntas.has(id));
const ancla = (id) => id.replace("/", "/#c-");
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
const navegador = await chromium.launch();
try {
  await Promise.all(["", "/en"].flatMap((idioma) => [1280, 320].map((width) => probar(idioma, width))));
} finally {
  await navegador.close();
  srv.close();
}

async function probar(idioma, width) {
  const inicio = `${idioma}/atajos/${plan.id}/`;
  const contexto = await navegador.newContext({ viewport: { width, height: 800 }, colorScheme: width === 320 ? "dark" : "light" });
  await contexto.route("**/*", (r) => (new URL(r.request().url()).origin === base ? r.continue() : r.abort()));
  const page = await contexto.newPage();
  page.setDefaultTimeout(6000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));

  // «Siguiente» saltea las optativas y los cierres, en cada lección y al final de cada etapa. De la última obligatoria va al plan.
  await page.goto(base + inicio + ancla(obligatorias[0]));
  for (const [i, id] of obligatorias.entries()) {
    const [etapa, nn] = id.split("/");
    const [deEtapa, deParte] = obligatorias[i + 1]?.split("/") ?? [];
    assert.equal(await page.locator(`#c-${nn} .cap-siguiente`).getAttribute("href"), !deEtapa ? inicio : deEtapa === etapa ? `#c-${deParte}` : "#cap-fin", id);
    if (!deEtapa || deEtapa === etapa) continue;
    assert.equal(await page.locator("#cap-fin .seguir").getAttribute("href"), `${inicio}${deEtapa}/`);
    await page.goto(`${base}${inicio}${deEtapa}/`);
  }

  // Abrir una optativa o un cierre no cambia por dónde se sigue; contestar una pregunta, sí.
  const lugar = () => page.evaluate((c) => JSON.parse(localStorage.getItem(`gufa-lugar-${c}`) ?? "null")?.id, plan.id);
  const abrir = async (id) => {
    await page.goto(base + inicio + ancla(id));
    await page.waitForFunction((id) => document.querySelector("[data-seccion][aria-current=step]")?.closest("[data-parte]").dataset.parte === id, id);
  };
  await abrir(obligatorias[0]);
  for (const id of [larga, cierres[0]]) await abrir(id);
  assert.equal(await lugar(), obligatorias[0]);
  await abrir(larga);
  const form = page.locator(`#c-${larga.split("/")[1]} form.cap-pregunta`).first();
  if ((await form.getAttribute("data-tipo")) === "opcion") await form.locator("input").first().check();
  else await form.locator("textarea").fill("Una respuesta");
  await form.locator("[type=submit]").click();
  if ((await form.getAttribute("data-tipo")) !== "opcion") await form.locator("[data-sabia=si]").click();
  assert.equal(await lugar(), larga);

  // Cada una dice qué es. Saltearla no deja la barra a medias ni lleva a ella al entrar.
  const [etapa] = larga.split("/");
  await page.evaluate(([curso, leidas]) => {
    localStorage.clear();
    for (const id of leidas) localStorage.setItem(`gufa:${curso}:${id}`, JSON.stringify({ completos: ["leida"], fechas: { leida: new Date().toISOString() } }));
  }, [plan.id, obligatorias]);
  await page.goto(`${base}${inicio}${etapa}/`);
  await page.waitForFunction(() => { const b = document.querySelector("[data-progreso]"); return b?.value > 0 && b.value === b.max; });
  assert.equal(await page.evaluate(() => scrollY), 0, "al entrar no lleva a una optativa");
  assert.equal(await page.locator("[data-libre] h2 + .gufa-nota:visible").count(), partes.filter((p) => p.id.startsWith(`${etapa}/`) && !obligatorias.includes(p.id)).length);
  assert.deepEqual(errores, []);
  await contexto.close();
  console.log(`ok ${inicio} (optativas y a elección, ${width}px)`);
}
