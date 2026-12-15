// Prueba en navegador del recorrido de las clases, contra el sitio ya compilado (site/dist).
// Abre cada clase, en castellano y en los demás idiomas, completa la pregunta previa y avanza
// al menos dos pasos más, sin sesión (la API contesta 401). Falla si hay errores en la consola.
// Comprueba que el avance quede guardado en el navegador con el ámbito de la clase: el id de la carrera o, en una
// materia común (las de las bases, como gufa_base), el de su base, que es lo que hace que cuente en todas las carreras.
// Uso: npm run build && npm run probar:navegador  (o node tools/probar-navegador.mjs [carpeta del sitio])
// Necesita Chromium para Playwright: npx playwright install --only-shell chromium
import assert from "node:assert/strict";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { chromium } from "playwright";
import { raiz } from "./carrera.mjs";

const DIST = resolve(process.argv[2] ?? join(raiz, "site/dist"));
const PASOS = 3; // la pregunta previa y dos más
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain" };

/** Las páginas de clase: las que tienen pasos con pregunta previa (las redirecciones no). */
function clases(dir) {
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...clases(ruta));
    else if (nombre === "index.html" && /data-tipo="pregunta_previa"/.test(readFileSync(ruta, "utf8"))) {
      salida.push(`/${relative(DIST, dir).split(sep).join("/")}/`);
    }
  }
  return salida;
}

function servidor() {
  const s = createServer((req, res) => {
    let ruta = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!ruta.startsWith(DIST)) return res.writeHead(403).end();
    if (existsSync(ruta) && statSync(ruta).isDirectory()) ruta = join(ruta, "index.html");
    if (!existsSync(ruta)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream" });
    createReadStream(ruta).pipe(res);
  });
  return new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s)));
}

/** Completa el paso actual con lo que pida. Devuelve false si es de un tipo que no sabe completar. */
async function completarActual(page) {
  // Fijado por id: al completarse deja de ser .actual.
  const li = page.locator(`.gufa-paso[data-paso="${await page.locator(".gufa-paso.actual").getAttribute("data-paso")}"]`);
  const area = li.locator("textarea.gufa-texto");
  const entregar = li.locator("[data-accion=entregar]");
  const completar = li.locator("[data-accion=completar]");
  if ((await entregar.count()) && (await area.count())) {
    const min = Number((await area.getAttribute("data-min")) ?? 1);
    await area.fill("Respuesta de prueba del recorrido en navegador. ".repeat(Math.ceil(min / 40) + 1));
    await entregar.click();
  } else if (await completar.count()) {
    await completar.click();
  } else if ((await li.getAttribute("data-tipo")) === "autoevaluacion") {
    // Cada pregunta: la primera opción, o una respuesta abierta y «bien» en la autocorrección.
    for (const q of await li.locator(".gufa-pregunta").all()) {
      if ((await q.getAttribute("data-tipo")) === "opcion") {
        await q.locator("input[type=radio]").first().check();
        await q.locator(".gufa-responder").click();
      } else {
        await q.locator("textarea").fill("Respuesta abierta de prueba.");
        await q.locator(".gufa-responder").click();
        await q.locator(".gufa-autocorreccion button").first().click();
      }
      // Al responder la última, el paso se completa y se pliega: se espera la marca, no que se vea.
      await q.and(page.locator(".respondida")).waitFor({ state: "attached", timeout: 5000 });
    }
  } else {
    return false;
  }
  return true;
}

const lista = clases(DIST);
assert.ok(lista.length > 0, `no encontré clases en ${DIST}: ¿falta npm run build?`);
const castellano = lista.filter((r) => !/^\/en\//.test(r));
assert.ok(castellano.length > 0 && lista.length > castellano.length, "faltan clases en castellano o en otro idioma");

const srv = await servidor();
const base = `http://127.0.0.1:${srv.address().port}`;
const navegador = await chromium.launch();
const fallas = [];
let comunes = 0;

try {
  for (const ruta of lista) {
    const contexto = await navegador.newContext();
    const page = await contexto.newPage();
    page.setDefaultTimeout(10_000);
    const errores = [];
    page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && errores.push(`console: ${m.text()}`));
    // Sin sesión: la API dice 401. Lo de afuera (videos, fuentes) no se pide, para no depender de la red.
    await contexto.route("**/*", (r) => {
      const url = new URL(r.request().url());
      if (url.origin !== base) return r.fulfill({ status: 204, body: "" });
      if (url.pathname.startsWith("/api/")) return r.fulfill({ status: 401, contentType: "application/json", body: '{"error":"sin sesión"}' });
      return r.continue();
    });
    // El 401 de /api/yo es esperado y el navegador lo anota como error de recurso: no cuenta.
    const reales = () => errores.filter((e) => !/Failed to load resource: the server responded with a status of 401/.test(e));

    try {
      await page.goto(base + ruta, { waitUntil: "load" });
      await page.locator(".gufa-paso.actual").first().waitFor({ timeout: 5000 });
      let hechos = 0;
      while (hechos < PASOS) {
        const antes = await page.locator(".gufa-paso.actual").getAttribute("data-paso");
        if (!(await completarActual(page))) break;
        await page.waitForFunction((p) => document.querySelector(`.gufa-paso[data-paso="${p}"]`)?.classList.contains("completo"), antes, { timeout: 5000 });
        hechos++;
      }
      assert.ok(hechos >= PASOS, `avanzó ${hechos} pasos de ${PASOS}`);
      const progreso = await page.locator("#progreso-hechos").textContent();
      assert.match(progreso ?? "", new RegExp(`\\b${hechos}\\b`), `el resumen no muestra ${hechos} pasos hechos: «${progreso}»`);
      // El ámbito: la carrera de la dirección o, si la materia es común, su base.
      const { ambito, clase, enCarrera, guardados } = await page.locator("#clase").evaluate((el) => {
        const ambito = el.dataset.carrera;
        const clase = el.dataset.clase;
        const enCarrera = location.pathname.replace(/^\/en\//, "/").split("/")[1];
        const guardado = JSON.parse(localStorage.getItem(`gufa:${ambito}:${clase}`) ?? "{}");
        return { ambito, clase, enCarrera, guardados: Array.isArray(guardado.completos) ? guardado.completos.length : 0 };
      });
      assert.equal(guardados, hechos, `el navegador no guardó los ${hechos} pasos en gufa:${ambito}:${clase}`);
      if (ambito !== enCarrera) comunes++;
      assert.deepEqual(reales(), [], "errores en la consola");
      console.log(`ok ${ruta} (${hechos} pasos${ambito !== enCarrera ? `, materia común: avance en ${ambito}` : ""})`);
    } catch (e) {
      fallas.push(ruta);
      console.error(`FALLA ${ruta}: ${e.message}`);
      for (const x of reales()) console.error(`  ${x}`);
    } finally {
      await contexto.close();
    }
  }
} finally {
  await navegador.close();
  srv.close();
}

if (fallas.length) {
  console.error(`\n${fallas.length} de ${lista.length} clases fallaron.`);
  process.exit(1);
}
console.log(`\n${lista.length} clases recorridas sin errores${comunes ? `, ${comunes} de materias comunes` : ""}.`);
