#!/usr/bin/env node
// Cuánto baja y cuánto tarda el explorador (/explorar/, docs/explorar.md), en Chromium y contra el sitio ya armado: lo que
// pesa abrir la página, lo que suma tocar el campo y lo que suma cada búsqueda. Los bytes son los que viajan: el servidor
// de acá comprime los textos con gzip, como mínimo lo que hace Cloudflare; el índice ya viene comprimido.
//
// Uso: node tools/medir-explorar.mjs [--dist <carpeta>] [--cpu <veces más lenta>] [palabras a buscar…]
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { raiz } from "./carrera.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { dist: { type: "string" }, cpu: { type: "string", default: "4" } } });
const dist = resolve(values.dist ?? join(raiz, "site/dist"));
if (!existsSync(join(dist, "explorar/index.html"))) throw new Error(`no está el explorador en ${dist}: armá el sitio con npm run build`);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const srv = createServer((req, res) => {
  let archivo = join(dist, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (existsSync(archivo) && statSync(archivo).isDirectory()) archivo = join(archivo, "index.html");
  if (!archivo.startsWith(dist) || !existsSync(archivo)) return res.writeHead(404).end();
  const tipo = TIPOS[extname(archivo)] ?? "application/octet-stream";
  const datos = readFileSync(archivo);
  const comprimir = /text|json|svg/.test(tipo);
  res.writeHead(200, { "content-type": tipo, ...(comprimir ? { "content-encoding": "gzip" } : {}) }).end(comprimir ? gzipSync(datos) : datos);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const navegador = await chromium.launch();
const kb = (n) => `${(n / 1024).toFixed(1)} KB`.padStart(9);

try {
  for (const [ruta, porDefecto] of [["/explorar/", ["contraseñas", "calcular una probabilidad", "probar un agente"]], ["/en/explorar/", ["passwords", "calculate a probability", "test an agent"]]]) {
    if (!existsSync(join(dist, ruta))) continue;
    const page = await navegador.newPage({ viewport: { width: 390, height: 844 } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(values.cpu) });
    let bytes = 0;
    let pedidos = 0;
    cdp.on("Network.loadingFinished", (e) => ((bytes += e.encodedDataLength), pedidos++));
    const paso = async (nombre, hacer) => {
      [bytes, pedidos] = [0, 0];
      const extra = await hacer();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(600); // lo último que llega, con la espera al escribir ya pasada
      console.log(`  ${nombre.padEnd(34)} ${kb(bytes)} en ${String(pedidos).padStart(2)} pedidos${extra ? `  ${extra}` : ""}`);
    };
    console.log(`${ruta} (390 px, CPU ${values.cpu} veces más lenta)`);
    await paso("abrir la página", () => page.goto(`http://127.0.0.1:${srv.address().port}${ruta}`, { waitUntil: "load" }).then(() => {}));
    await paso("tocar el campo", () => page.locator("#explorar-q").focus());
    for (const q of positionals.length ? positionals : porDefecto)
      await paso(`buscar «${q}»`, async () => {
        await page.locator("#explorar-q").fill(q);
        const ms = await page.evaluate(async () => {
          const estado = document.querySelector("[data-estado]");
          const antes = performance.now();
          document.querySelector("[data-explorar] form").requestSubmit();
          while (!/\d/.test(estado.textContent)) await new Promise((ok) => setTimeout(ok, 4));
          return performance.now() - antes;
        });
        const titulos = await page.locator("[data-lista] [data-titulo]").allTextContents();
        return `${ms.toFixed(0)} ms  ${await page.locator("[data-estado]").textContent()}: ${titulos.slice(0, 4).join(" | ")}`;
      });
    await page.close();
  }
} finally {
  await navegador.close();
  srv.close();
}
