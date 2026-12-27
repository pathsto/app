// Prueba en Chromium y WebKit que un borrador vaciado en Evaluarte no vuelve de otro dispositivo (docs/llevar-avance.md, «Vaciar la
// lista»): dos navegadores con la misma llave y la API de mentira, en los dos idiomas. Los casos finos, con más dispositivos, el sitio
// de antes y relojes desfasados, están en tools/borrador.test.mjs.
// Uso: node tools/probar-vaciar.mjs [sitio armado con el camino y la base de ejemplo] [motor]
import assert from "node:assert/strict";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { jsonEnScript } from "../site/src/lib/json-en-script.ts";

const [armado = "site/dist", soloMotor] = process.argv.slice(2), sitio = resolve(raiz, armado);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
const BASE = "gufa:comunes-ficticias:leer/evaluacion";

const srv = createServer((req, res) => {
  let f = join(sitio, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (f.startsWith(sitio) && existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
  if (!f.startsWith(sitio) || !existsSync(f)) return res.writeHead(404).end();
  // Con esta cookie, el sitio ya publicó otra versión de la evaluación, con las mismas casillas.
  if (/version=2/.test(req.headers.cookie) && f.endsWith("evaluarte/index.html")) return res.writeHead(200, { "content-type": TIPOS[".html"], "cache-control": "no-store" }).end(conDosVersiones(readFileSync(f, "utf8")));
  res.writeHead(200, { "content-type": TIPOS[extname(f)] ?? "application/octet-stream", "cache-control": "no-store" });
  createReadStream(f).pipe(res);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${srv.address().port}`;
try {
  for (const motor of [chromium, webkit].filter((m) => !soloMotor || m.name() === soloMotor)) {
    const navegador = await motor.launch();
    try {
      await Promise.all([["", 390], ["/en", 1280]].flatMap(([pre, ancho]) => [probar, probarSinEspacio, probarVersiones].map((f) => f(navegador, pre, ancho, `${motor.name()} ${pre ? "en" : "es"} ${ancho}px`))));
    } finally {
      await navegador.close();
    }
  }
} finally {
  srv.close();
}

/** La página de Evaluarte cuando la evaluación pasó de la versión 1 a la 2. */
function conDosVersiones(html) {
  const cambiada = html.replace(/(?<=<script[^>]* data-evaluacion-datos[^>]*>)[^<]*/, (x) => {
    const datos = JSON.parse(x), { regla } = datos, total = html.match(/data-casilla="/g).length;
    const v = (version) => ({ version, ids: Array.from({ length: total }, (_, i) => `c${String(i + 1).padStart(2, "0")}`), criterios: regla.criterios, esenciales: regla.esenciales, pares: regla.pares });
    return jsonEnScript({ ...datos, regla: { ...regla, posiciones: { sin_version: "1", versiones: [v("1"), v("2")] } } });
  });
  assert.notEqual(cambiada, html, "la página trae la regla");
  return cambiada;
}

/** Lo que usan las tres pruebas: dos navegadores que comparten una API de mentira. */
function ayudas(navegador, pre, width, caso) {
  const textos = JSON.parse(readFileSync(join(raiz, `site/src/textos/${pre ? "en" : "es"}.json`), "utf8"));
  const dice = textos.evaluarte.lista.aparte, avisos = textos.evaluarte.lista, errores = [], atender = apiFalsa(base);

  /** Un dispositivo, con la lista abierta. */
  const abrir = async () => {
    const contexto = await navegador.newContext({ viewport: { width, height: 800 } });
    await contexto.route("**/*", atender);
    const page = await contexto.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(e.message));
    await page.goto(`${base}${pre}/ejemplo/tramos/leer/evaluarte/`);
    return page;
  };
  /** Sincroniza sin recargar, como la página cada dos minutos o al irse. */
  const sincronizar = async (page) => {
    await page.evaluate(() => {
      localStorage.setItem("gufa-llave", JSON.stringify({ ...JSON.parse(localStorage.getItem("gufa-llave")), cuando: 0, firma: "" }));
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
      delete document.visibilityState;
    });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("gufa-llave")).cuando > 0);
  };
  const frase = (page) => page.locator('[data-frase="0"]');
  const ver = async (page, que, texto, apartes = []) => {
    await page.waitForFunction((x) => document.querySelector('[data-frase="0"]').value === x, texto).catch(async () => assert.equal(await frase(page).inputValue(), texto, `${caso}: ${que}`));
    assert.equal(await page.locator('[data-casilla="0"]').isChecked(), !!texto, `${caso}: ${que}: la casilla`);
    const cajas = page.locator("#lista-apartes .gufa-aparte");
    assert.deepEqual(await cajas.locator("> p:first-child").allTextContents(), apartes.map((a) => a[0]), `${caso}: ${que}: el aviso`);
    assert.deepEqual(await cajas.locator("li").allTextContents(), apartes.map((a) => a[1]), `${caso}: ${que}: lo que está aparte`);
    assert.equal(await page.locator("#lista-apartes").isVisible(), apartes.length > 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: ${que}: se desborda`);
  };
  const boton = (page, texto) => page.locator("#lista-apartes").getByRole("button", { name: texto, exact: true });
  /** El navegador no deja escribir las claves que coinciden, como cuando está lleno. Sin nada, anda otra vez. */
  const llenar = (page, ...claves) => page.evaluate((claves) => {
    const poner = (window.__poner ??= Storage.prototype.setItem);
    Storage.prototype.setItem = function (k, v) { if (claves.some((x) => k.includes(x))) throw new DOMException("lleno", "QuotaExceededError"); return poner.call(this, k, v); };
  }, claves);
  const aviso = async (page, texto, que) => assert.equal(await page.locator("#lista-guardado").textContent(), texto, `${caso}: ${que}`);
  return { dice, avisos, errores, abrir, sincronizar, frase, ver, boton, llenar, aviso };
}

/** Sin espacio en el navegador: los tres avisos, cada uno por separado, y la copia de la lista que no entra. */
async function probarSinEspacio(navegador, pre, width, caso) {
  const { avisos, errores, abrir, sincronizar, frase, ver, llenar, aviso } = ayudas(navegador, pre, width, caso);
  const [A, B] = await Promise.all([abrir(), abrir()]);
  const intentos = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"intentos":[]}').intentos.length, `${BASE}:intentos`);
  const copias = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(":copia:")).length);
  await A.locator("#lista-caso").selectOption("A");
  await frase(A).fill("hola");
  await crear(A);
  await B.evaluate((x) => localStorage.setItem("gufa-llave", x), await A.evaluate(() => localStorage.getItem("gufa-llave")));
  await sincronizar(B);

  // No entra el intento, y lo escrito ya estaba guardado: alcanza con probar de nuevo.
  await llenar(A, ":intentos");
  await A.locator("#lista-guardar").click();
  await aviso(A, avisos.intentoNoGuardado.borradorGuardado, "no entra el intento");
  await ver(A, "no entra el intento", "hola");
  // Tampoco entra lo último que se escribió: hay que copiarlo.
  await llenar(A, ":intentos", ":borrador");
  await frase(A).fill("hola, y más");
  await A.locator("#lista-guardar").click();
  await aviso(A, avisos.intentoNoGuardado.borradorSinGuardar, "no entra ni el borrador");
  await ver(A, "no entra ni el borrador", "hola, y más");
  assert.equal(await intentos(A), 0);

  // El intento entra y la marca del vaciado no: la lista puede volver, y vuelve. Vaciarla de nuevo la saca de los dos.
  await llenar(A, ":vaciado:");
  await A.locator("#lista-guardar").click();
  await aviso(A, avisos.guardadoSinVaciar, "intento guardado, sin la marca");
  await ver(A, "intento guardado, sin la marca", "");
  assert.equal(await intentos(A), 1, `${caso}: el intento quedó`);
  await sincronizar(A);
  await ver(A, "vuelve", "hola");
  // Lo mismo al vaciar a mano.
  await A.locator("#lista-vaciar").click();
  await aviso(A, avisos.vaciadaSoloAca, "vaciada, sin la marca");
  await ver(A, "vaciada, sin la marca", "");
  await sincronizar(A);
  await ver(A, "vuelve otra vez", "hola");
  await llenar(A);
  await A.locator("#lista-vaciar").click();
  await aviso(A, "", "vaciada");
  for (const p of [A, B, A, B]) await sincronizar(p);
  for (const p of [A, B]) await ver(p, "vaciada en los dos", "");
  assert.equal(await intentos(B), 1, `${caso}: el intento, en el otro`);

  // La copia de la lista no entra: se sincroniza igual, y la copia llega al otro.
  await llenar(A, ":copia:");
  await frase(A).fill("sin lugar para la copia");
  await sincronizar(A);
  assert.equal(await copias(A), 0);
  await sincronizar(B);
  await ver(B, "sin lugar para la copia", "sin lugar para la copia");
  assert.equal(await copias(B), 1, `${caso}: la copia viajó`);
  await sincronizar(A);
  await ver(A, "sin lugar para la copia, después", "sin lugar para la copia");

  assert.deepEqual(errores, [], caso);
  await Promise.all([A, B].map((p) => p.context().close()));
  console.log(`ok ${caso}: sin espacio, cada aviso dice lo que pasó`);
}

async function probar(navegador, pre, width, caso) {
  const { dice, avisos, errores, abrir, sincronizar, frase, ver, boton, llenar, aviso } = ayudas(navegador, pre, width, caso);
  const [A, B] = await Promise.all([abrir(), abrir()]);
  // La primera copia en el servidor la crea A; los dos quedan con la misma llave.
  await frase(A).fill("hola");
  await crear(A);
  await B.evaluate((x) => localStorage.setItem("gufa-llave", x), await A.evaluate(() => localStorage.getItem("gufa-llave")));
  await sincronizar(B);
  await ver(B, "llega el borrador", "hola");

  // Vaciar en uno lo saca del otro, con la página abierta y al recargar, y no vuelve.
  await A.locator("#lista-vaciar").click();
  await sincronizar(A);
  await sincronizar(B);
  await ver(B, "se vació en el otro", "");
  await sincronizar(A);
  await A.reload();
  await ver(A, "no vuelve", "");

  // Sin conexión, B siguió escribiendo lo que A vació: queda aparte en los dos.
  await frase(A).fill("hola");
  await sincronizar(A);
  await sincronizar(B);
  await frase(B).fill("de b");
  await frase(B).blur();
  await A.locator("#lista-vaciar").click();
  await sincronizar(A);
  await sincronizar(B);
  await ver(B, "aparte en B", "", [[dice.vaciada.vacia, "de b"]]);
  await sincronizar(A);
  await ver(A, "aparte en A", "", [[dice.vaciada.vacia, "de b"]]);

  // Con algo escrito, el aviso dice qué pasa con eso; recuperar lo cambia de lugar, y se puede volver.
  await frase(A).fill("nuevo");
  await ver(A, "con algo escrito", "nuevo", [[dice.vaciada.escrita, "de b"]]);
  await boton(A, dice.deOtro.poner).click();
  await ver(A, "recuperado", "de b", [[dice.cambiado.texto, "nuevo"]]);
  assert.equal(await A.evaluate(() => document.activeElement.id), "lista-titulo", `${caso}: el foco no se pierde`);
  for (const p of [A, B, A, B]) await sincronizar(p);
  await ver(B, "recuperado, en el otro", "de b", [[dice.cambiado.texto, "nuevo"]]);
  await boton(B, dice.cambiado.poner).click();
  await ver(B, "volver a lo que había", "nuevo", [[dice.vaciada.escrita, "de b"]]);
  await boton(B, dice.deOtro.descartar).click();
  await ver(B, "descartado", "nuevo");
  for (const p of [B, A, B, A]) await sincronizar(p);
  await ver(A, "descartado, en el otro", "nuevo");
  await A.reload();
  await ver(A, "descartado, al recargar", "nuevo");

  // Con el foco en la lista no se saca nada de abajo de las manos; si se sigue escribiendo, queda.
  await frase(B).focus();
  await A.locator("#lista-vaciar").click();
  await sincronizar(A);
  await frase(B).pressSequentially(" y más");
  const escribiendo = await frase(B).inputValue();
  await sincronizar(B);
  assert.equal(await frase(B).inputValue(), escribiendo, `${caso}: con el foco puesto`);
  await frase(B).press("End");
  await frase(B).pressSequentially("!");
  await sincronizar(B);
  await sincronizar(A);
  for (const p of [B, A]) await ver(p, "se siguió escribiendo", `${escribiendo}!`);

  // Si lo que llegó mientras tanto es otra cosa, seguir escribiendo no la pisa: queda aparte, y al descartarla se va de los dos.
  await A.locator("#lista-vaciar").click();
  await frase(A).fill("otra cosa");
  await sincronizar(A);
  await frase(B).focus();
  await sincronizar(B);
  await frase(B).press("End");
  await frase(B).pressSequentially("?");
  await ver(B, "no pisa lo que llegó", `${escribiendo}!?`, [[dice.deOtro.escrita, "otra cosa"]]);
  await boton(B, dice.deOtro.descartar).click();
  assert.equal(await B.evaluate(() => document.activeElement.id), "lista-titulo", `${caso}: el foco, al descartar`);
  await A.locator("#lista-vaciar").click();
  for (const p of [A, B]) await sincronizar(p);
  await ver(B, "a vació sin haber visto lo de b", "", [[dice.vaciada.vacia, `${escribiendo}!?`]]);
  await boton(B, dice.deOtro.poner).click();
  for (const p of [B, A, B]) await sincronizar(p);
  for (const p of [B, A]) await ver(p, "recuperado en la lista vacía", `${escribiendo}!?`);

  // Guardar el intento vacía la lista solo si quedó guardado, y viaja como un vaciado.
  await B.locator("#lista-caso").selectOption("A");
  await llenar(B, ":intentos");
  await B.locator("#lista-guardar").click();
  await aviso(B, avisos.intentoNoGuardado.borradorGuardado, "no se pudo guardar");
  await ver(B, "no se pudo guardar", `${escribiendo}!?`);
  await llenar(B);
  await B.locator("#lista-guardar").click();
  await ver(B, "guardado", "");
  await sincronizar(B);
  await sincronizar(A);
  await ver(A, "guardado en el otro", "");
  assert.equal(await A.evaluate((k) => JSON.parse(localStorage.getItem(k)).intentos.length, `${BASE}:intentos`), 1, `${caso}: el intento llegó`);

  // Un respaldo restaurado a propósito sí lo trae, y se queda.
  await A.goto(`${base}${pre}/mi-avance/`);
  const archivo = { formato: "pathsto-avance", version: 1, armado: "2026-12-01T00:00:00.000Z", avance: { [`${BASE}:borrador`]: JSON.stringify({ caso: "A", confianza: [], marcadas: [0], frases: { 0: "del respaldo" } }) } };
  await Promise.all([A.waitForEvent("load"), A.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(archivo)) })]);
  await A.goto(`${base}${pre}/ejemplo/tramos/leer/evaluarte/`);
  await ver(A, "del respaldo", "del respaldo");
  for (const p of [A, B, A]) await sincronizar(p);
  await ver(B, "del respaldo, en el otro", "del respaldo");
  await ver(A, "del respaldo, después de sincronizar", "del respaldo");

  // Con la lista abierta en dos pestañas y sin vaciar nada, lo que una no había visto también queda aparte.
  const otra = await A.context().newPage();
  otra.on("pageerror", (e) => errores.push(e.message));
  await otra.goto(A.url());
  await frase(otra).focus();
  await frase(A).fill("de la primera pestaña");
  await otra.bringToFront();
  await frase(otra).press("End");
  await frase(otra).pressSequentially("!");
  assert.equal(await frase(otra).inputValue(), "del respaldo!", `${caso}: dos pestañas`);
  assert.deepEqual(await otra.locator("#lista-apartes .gufa-aparte > p:first-child").allTextContents(), [dice.deOtro.escrita], `${caso}: dos pestañas, el aviso`);
  // El respaldo traía elegido el caso: también se ve.
  assert.equal(await otra.locator("#lista-apartes li").last().textContent(), "de la primera pestaña", `${caso}: dos pestañas, lo que está aparte`);

  assert.deepEqual(errores, [], caso);
  await Promise.all([A, B].map((p) => p.context().close()));
  console.log(`ok ${caso}: un borrador vaciado no vuelve, y lo que no se había visto queda aparte`);
}

/**
 * La evaluación cambia de versión con un borrador a medio escribir en los dos. Lo que A vio y vació, guardó o siguió en la nueva no
 * vuelve; lo que B había escrito en la anterior se ve aparte en los dos.
 */
async function probarVersiones(navegador, pre, width, caso) {
  for (const que of ["vaciar", "guardar", "seguir"]) {
    const { dice, errores, abrir, sincronizar, frase, ver, boton } = ayudas(navegador, pre, width, `${caso}, ${que}`);
    const [A, B] = await Promise.all([abrir(), abrir()]);
    await A.locator("#lista-caso").selectOption("A");
    await frase(A).fill("hola");
    await crear(A);
    const llave = await A.evaluate(() => localStorage.getItem("gufa-llave"));
    await B.evaluate((x) => localStorage.setItem("gufa-llave", x), llave);
    await sincronizar(B);
    await frase(B).fill("hola, y lo de b");
    // Los dos pasan a la versión nueva sin conexión: siguen con lo suyo.
    for (const p of [A, B]) {
      await p.evaluate(() => localStorage.removeItem("gufa-llave"));
      await p.context().addCookies([{ name: "version", value: "2", url: base }]);
      await p.reload();
    }
    await ver(A, "pasa a la versión nueva", "hola");
    await ver(B, "pasa a la versión nueva", "hola, y lo de b");
    assert.ok(await A.evaluate((k) => localStorage.getItem(k) && !localStorage.getItem(`${k}:2`), `${BASE}:borrador`), `${caso}: todavía es el de la anterior`);
    if (que === "vaciar") await A.locator("#lista-vaciar").click();
    else if (que === "guardar") await A.locator("#lista-guardar").click();
    else await frase(A).fill("hola, de a");
    await frase(A).blur();
    for (const p of [A, B]) await p.evaluate((x) => localStorage.setItem("gufa-llave", x), llave);
    for (const p of [A, B, A, B]) await sincronizar(p);
    const suya = que === "seguir" ? "hola, de a" : "", aviso = que === "vaciar" ? dice.vaciada.vacia : dice.deOtro[suya ? "escrita" : "vacia"];
    // El caso elegido también se lista, antes de la frase.
    const apartes = async (p) => p.locator("#lista-apartes .gufa-aparte").evaluateAll((xs) => xs.map((x) => [x.querySelector("p").textContent, x.querySelector("li:last-child").textContent]));
    for (const p of [A, B]) {
      await p.waitForFunction((x) => document.querySelector('[data-frase="0"]').value === x && document.querySelector("#lista-apartes .gufa-aparte"), suya);
      assert.deepEqual(await apartes(p), [[aviso, "hola, y lo de b"]], `${caso}, ${que}: aparte`);
    }
    // En uno se recupera y en el otro se ve; al vaciarlo no queda nada en ninguno.
    if (que === "seguir") await boton(B, dice.deOtro.descartar).click();
    else {
      await boton(B, dice.deOtro.poner).click();
      await ver(B, "recuperado", "hola, y lo de b");
    }
    for (const p of [B, A, B, A]) await sincronizar(p);
    await ver(A, "resuelto en el otro", suya || "hola, y lo de b");
    await A.locator("#lista-vaciar").click();
    for (const p of [A, B, A, B]) await sincronizar(p);
    for (const p of [A, B]) {
      await p.reload();
      await ver(p, "vaciado, al recargar", "");
    }
    assert.deepEqual(errores, [], caso);
    await Promise.all([A, B].map((p) => p.context().close()));
  }
  // Lo que dejó el sitio de antes de las marcas: la nueva vacía y el de la anterior, ya guardado en un intento, en su clave.
  const { errores, abrir, frase, ver } = ayudas(navegador, pre, width, `${caso}, sin marcas`), A = await abrir();
  await A.context().addCookies([{ name: "version", value: "2", url: base }]);
  const vacio = { caso: "", consignas: {}, confianza: [], marcadas: [], frases: {} };
  await A.evaluate(([k, x, y]) => { localStorage.setItem(k, x); localStorage.setItem(`${k}:2`, y); }, [`${BASE}:borrador`, JSON.stringify({ ...vacio, marcadas: [0], frases: { 0: "ya guardado" } }), JSON.stringify(vacio)]);
  await A.reload();
  await ver(A, "al abrir", "");
  await frase(A).fill("n");
  await ver(A, "con la primera letra", "n");
  await A.locator("#lista-vaciar").click();
  await ver(A, "vaciada", "");
  // Mientras la nueva muestra el de la anterior, se entera de lo que escribe una pestaña con la página de antes.
  await A.evaluate(([k, x]) => { localStorage.clear(); localStorage.setItem(k, x); }, [`${BASE}:borrador`, JSON.stringify({ ...vacio, marcadas: [0], frases: { 0: "hola" } })]);
  await A.reload();
  await ver(A, "el de la anterior", "hola");
  const otra = await A.context().newPage();
  await otra.goto(`${base}${pre}/mi-avance/`);
  await otra.evaluate(([k, x]) => localStorage.setItem(k, x), [`${BASE}:borrador`, JSON.stringify({ ...vacio, marcadas: [0], frases: { 0: "hola, y más" } })]);
  await ver(A, "se entera", "hola, y más");
  assert.deepEqual(errores, [], caso);
  await A.context().close();
  console.log(`ok ${caso}: al cambiar de versión, lo vaciado no vuelve y lo que no se había visto queda aparte`);
}

/** Crea la copia en el servidor con el botón de Mi avance, en otra pestaña del mismo dispositivo. */
async function crear(page) {
  const otra = await page.context().newPage();
  await otra.goto(page.url().replace(/ejemplo\/.*$/, "mi-avance/"));
  await otra.locator("[data-crear]").click();
  await otra.waitForFunction(() => localStorage.getItem("gufa-llave"));
  await otra.close();
}
