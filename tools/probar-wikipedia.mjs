// Prueba en navegador de las palabras clave de Wikipedia, contra el sitio ya compilado con la carrera de ejemplo
// (CONTENT_DIR=tools/ejemplo BASES=tools/ejemplo-base npm run build). En la clase de ejemplo, en cada idioma, y en compu y en celu:
// la palabra se ve resaltada y la ficha cerrada; al tocarla se abre con el resumen, la atribución, la licencia y el link al
// artículo; se cierra con Escape (y el foco vuelve a la palabra), con su botón y tocando afuera; con el teclado se abre con
// Enter y el botón de cerrar es lo siguiente con Tab. En compu la ficha va pegada a la palabra y en celu abajo, a lo ancho. No pide nada a Wikipedia ni a
// ningún otro lado, y falla si hay errores en la consola.
// Uso: node tools/probar-wikipedia.mjs [carpeta del sitio] [carpeta para capturas]
import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { raiz } from "./carrera.mjs";

const DIST = resolve(process.argv[2] ?? join(raiz, "site/dist"));
const CAPTURAS = process.argv[3] ? resolve(process.argv[3]) : null;
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const CLASES = [
  { ruta: "/ejemplo/materias/contar/01/", articulo: "https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea", resumen: /nueva línea es un carácter especial/, cerrar: "Cerrar" },
  { ruta: "/en/ejemplo/materias/contar/01/", articulo: "https://en.wikipedia.org/wiki/Newline", resumen: /newline is a control character/, cerrar: "Close" },
  // La clase de prueba de imágenes, fórmulas y diagramas (docs/medios.md): la palabra clave va en el mismo párrafo que una fórmula.
  { ruta: "/ejemplo/materias/contar/03/", articulo: "https://es.wikipedia.org/wiki/Nueva_l%C3%ADnea", resumen: /nueva línea es un carácter especial/, cerrar: "Cerrar" },
  { ruta: "/en/ejemplo/materias/contar/03/", articulo: "https://en.wikipedia.org/wiki/Newline", resumen: /newline is a control character/, cerrar: "Close" },
];

const srv = createServer((req, res) => {
  let ruta = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!ruta.startsWith(DIST)) return res.writeHead(403).end();
  if (existsSync(ruta) && statSync(ruta).isDirectory()) ruta = join(ruta, "index.html");
  if (!existsSync(ruta)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream" });
  createReadStream(ruta).pipe(res);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${srv.address().port}`;
const navegador = await chromium.launch();
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });

/** Muestra el paso de la lectura sin recorrer la clase: la palabra está ahí. */
async function abrirLectura(page) {
  await page.locator(".gufa-paso.actual").first().waitFor();
  await page.evaluate(() => {
    const boton = document.querySelector(".gufa-wiki");
    for (let el = boton; el; el = el.parentElement) {
      if (el.hidden) el.hidden = false;
      if (el instanceof HTMLDetailsElement) el.open = true;
    }
    boton.scrollIntoView({ block: "center" });
  });
}

let fallas = 0;
try {
  for (const c of CLASES) {
    for (const [disp, viewport] of [["compu", { width: 1280, height: 800 }], ["celu", { width: 390, height: 844 }]]) {
      const contexto = await navegador.newContext({ viewport, hasTouch: disp === "celu" });
      const page = await contexto.newPage();
      page.setDefaultTimeout(5000);
      const errores = [];
      const afuera = [];
      page.on("pageerror", (e) => errores.push(e.message));
      page.on("console", (m) => m.type() === "error" && !/status of 401/.test(m.text()) && errores.push(m.text()));
      await contexto.route("**/*", (r) => {
        const url = new URL(r.request().url());
        if (url.origin !== base) {
          afuera.push(url.href);
          return r.fulfill({ status: 204, body: "" });
        }
        if (url.pathname.startsWith("/api/")) return r.fulfill({ status: 401, contentType: "application/json", body: "{}" });
        return r.continue();
      });
      try {
        await page.goto(base + c.ruta, { waitUntil: "load" });
        await abrirLectura(page);
        const palabra = page.locator("button.gufa-wiki").first();
        const ficha = page.locator(`#${await palabra.getAttribute("popovertarget")}`);
        await palabra.waitFor({ state: "visible" });
        assert.equal(await ficha.isVisible(), false, "la ficha empieza cerrada");
        const estilo = await palabra.evaluate((b) => getComputedStyle(b).textDecorationStyle);
        assert.equal(estilo, "dotted", "la palabra se ve resaltada");

        // Tocar abre; la ficha tiene el resumen, el link al artículo y la licencia.
        await palabra.click();
        await ficha.waitFor({ state: "visible" });
        assert.match(await ficha.innerText(), c.resumen);
        assert.equal(await ficha.locator(".gufa-wiki-leer").getAttribute("href"), c.articulo);
        assert.equal(await ficha.locator('a[rel="license"]').getAttribute("href"), "https://creativecommons.org/licenses/by-sa/4.0/");
        assert.match(await ficha.locator(".gufa-wiki-fuente").innerText(), /Wikipedia.*CC BY-SA 4\.0/);
        assert.equal(await ficha.getAttribute("role"), "dialog");
        assert.equal(await palabra.getAttribute("aria-expanded"), null, "el estado lo expone el navegador, no un atributo propio");
        const caja = await ficha.boundingBox();
        if (disp === "celu") {
          assert.ok(Math.abs(caja.y + caja.height - viewport.height) < 2 && caja.width >= viewport.width - 1, `en celu va abajo y a lo ancho: ${JSON.stringify(caja)}`);
        } else {
          // Pegada a la palabra: justo abajo (o arriba, si no entra).
          const p = await palabra.boundingBox();
          const pegada = Math.abs(caja.y - (p.y + p.height)) < 12 || Math.abs(caja.y + caja.height - p.y) < 12;
          assert.ok(caja.width <= 32 * 16 + 1 && pegada, `en compu va pegada a la palabra: ficha ${JSON.stringify(caja)}, palabra ${JSON.stringify(p)}`);
        }
        if (CAPTURAS) await page.screenshot({ path: join(CAPTURAS, `${c.ruta.startsWith("/en/") ? "en" : "es"}-${disp}.png`) });

        // Escape cierra y el foco vuelve a la palabra.
        await page.keyboard.press("Escape");
        await ficha.waitFor({ state: "hidden" });

        if (disp === "compu") {
          // Con el teclado: Enter abre, Tab lleva al botón de cerrar, Enter cierra.
          await palabra.focus();
          await page.keyboard.press("Enter");
          await ficha.waitFor({ state: "visible" });
          await page.keyboard.press("Tab");
          assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), c.cerrar, "Tab lleva al botón de cerrar");
          await page.keyboard.press("Enter");
          await ficha.waitFor({ state: "hidden" });
          assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("gufa-wiki")), true, "el foco vuelve a la palabra");
        } else {
          // Tocar afuera cierra; el botón de cerrar también.
          await palabra.tap();
          await ficha.waitFor({ state: "visible" });
          // Un punto de texto común por encima de la ficha (tocar afuera también activa lo que haya ahí, como en cualquier popover).
          const punto = await page.evaluate((arriba) => {
            for (let y = arriba - 8; y > 0; y -= 6)
              for (const x of [40, 120, 200, 280]) {
                const el = document.elementFromPoint(x, y);
                if (el && el.closest(".gufa-md") && !el.closest("a, button, input, textarea, summary, label, [popover]")) return { x, y };
              }
            return null;
          }, (await ficha.boundingBox()).y);
          assert.ok(punto, "hay texto por encima de la ficha");
          await page.touchscreen.tap(punto.x, punto.y);
          await ficha.waitFor({ state: "hidden" });
          await palabra.tap();
          await ficha.getByRole("button", { name: c.cerrar }).tap();
          await ficha.waitFor({ state: "hidden" });
        }
        assert.deepEqual(afuera.filter((u) => /wikipedia/.test(u)), [], "nada se pide a Wikipedia al leer");
        assert.deepEqual(errores, [], "errores en la consola");
        console.log(`ok ${c.ruta} (${disp})`);
      } catch (e) {
        fallas++;
        console.error(`FALLA ${c.ruta} (${disp}): ${e.message}`);
      } finally {
        await contexto.close();
      }
    }
  }
} finally {
  await navegador.close();
  srv.close();
}
if (fallas) process.exit(1);
console.log("Palabras clave de Wikipedia: bien en cada idioma, en compu y en celu.");
