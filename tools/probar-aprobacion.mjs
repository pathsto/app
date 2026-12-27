// Prueba en Chromium y WebKit que un tramo aprobado lo siga estando (docs/evaluacion.md, «Una vez aprobado, queda»): con más
// de 20 intentos después, si cambia lo que pide la evaluación, en otro dispositivo con la llave y con el archivo de respaldo.
// Y que se borre al salir del dispositivo. Mi avance, Evaluarte y el camino tienen que decir lo mismo.
// Uso: node tools/probar-aprobacion.mjs <carpeta del sitio de ejemplo armado> [motor]
import assert from "node:assert/strict";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { jsonEnScript } from "../site/src/lib/json-en-script.ts";
import { HOSTILES } from "./hostiles.mjs";

const DIST = resolve(process.argv[2]);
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
const CLAVE = "gufa:comunes-ficticias:leer/evaluacion", MARCA = `${CLAVE}:aprobada`;
const DIA = 86_400_000, hace = (dias) => new Date(Date.now() - dias * DIA).toISOString();
const vf = (fecha, aprobado, mas = {}) => ({ fecha, puntaje: aprobado ? 4 : 0, total: 4, aprueba: 3, aprobado, ...mas });

async function probar(navegador, pre, width, caso) {
  const en = pre === "/en", SIN_ALCANCE = en ? /there’s no record of which classes your assessment covered, so some classes may not have been assessed\./i : /no quedó registrado qué clases cubría la evaluación que hiciste, así que puede haber clases sin evaluar\./i, errores = [], atender = apiFalsa(base);
  const abrir = async () => {
    const contexto = await navegador.newContext({ viewport: { width, height: 800 }, acceptDownloads: true });
    await contexto.route("**/*", atender);
    const page = await contexto.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(e.message));
    await page.goto(`${base}${pre}/ejemplo/tramos/leer/evaluarte/`);
    return page;
  };
  const ir = (page, ruta) => page.goto(`${base}${pre}/${ruta}`);
  const leer = (page, k) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
  const poner = (page, datos) => page.evaluate((datos) => { for (const [k, v] of Object.entries(datos)) v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); }, datos);
  /** Lo que dicen Evaluarte y Mi avance: tienen que coincidir. sinAlcance: que dicen que no se sabe qué cubría la evaluación. */
  const estado = async (page, que, aprobado, sinAlcance = false) => {
    await ir(page, "ejemplo/tramos/leer/evaluarte/");
    const caja = page.locator("#evaluarte-estado");
    await caja.waitFor({ state: "visible" });
    const dice = await caja.textContent();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: ${que}: Evaluarte se desborda`);
    assert.equal(await caja.evaluate((x) => x.classList.contains("ok")), aprobado, `${caso}: ${que}: Evaluarte: ${dice}`);
    assert.equal(await caja.evaluate((x) => x.previousElementSibling.id === "regla-titulo"), aprobado, `${caso}: ${que}: aprobado va debajo del título; lo que falta, al final`);
    await ir(page, "ejemplo/");
    await page.locator(`[data-tramo="leer"] .gufa-camino-tramo-hecho`).waitFor({ state: aprobado ? "visible" : "hidden" });
    await ir(page, "mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const cuadro = page.locator('#carrera-ejemplo .gufa-cuadro[data-id="leer"], .gufa-cuadro[data-id="leer"]').first();
    const etiqueta = await cuadro.getAttribute("aria-label");
    assert.equal(await cuadro.evaluate((x) => x.classList.contains("aprobada")), aprobado, `${caso}: ${que}: Mi avance: ${etiqueta}`);
    for (const texto of [dice, etiqueta]) assert.equal(SIN_ALCANCE.test(texto), sinAlcance, `${caso}: ${que}: ${texto}`);
    return dice;
  };
  /** Un intento de la prueba completa: todo «No sé» (no aprueba) o todo bien. */
  const rendir = async (page, bien = false) => {
    await ir(page, "ejemplo/tramos/leer/evaluacion/?completa");
    await page.locator("#vf.listo").waitFor();
    for (const li of await page.locator(".gufa-vf-afirmacion:visible").all()) await li.locator(`input[value="${bien ? await li.getAttribute("data-correcta") : 2}"]`).check();
    await page.locator("#vf-corregir").click();
    await page.locator("#vf-resultado").waitFor({ state: "visible" });
  };

  const A = await abrir();
  const regla = JSON.parse(await A.locator("[data-evaluacion-datos]").textContent()).regla;
  const casillas = Object.fromEntries(regla.criterios.flatMap((c) => c.logrado).map((n) => [n, "porque sí"]));
  const [{ caso: id, variante }] = regla.pares;
  const casos = (...dias) => ({ intentos: [id, variante].map((c, i) => ({ id: `intento-${c}-${dias[i]}`, caso: c, fecha: hace(dias[i]), casillas, confianza: [] })) });

  // Lo guardado antes de que existiera la marca: 20 intentos, y el primero es el único aprobado. Rinde de nuevo sin pasar por otra página.
  // Ese aprobó con otra prueba, de 23 de 28: no se le saca, pero no se sabe qué cubría y las páginas lo avisan.
  const viejos = [vf(hace(60), true, { puntaje: 24, total: 28, aprueba: 23 }), ...Array.from({ length: 19 }, (_, i) => vf(hace(50 - i), false, i % 2 ? { parcial: true } : {}))];
  const evidencia = casos(58, 55), aprobo = evidencia.intentos[1].fecha;
  await poner(A, { [CLAVE]: { intentos: viejos }, [`${CLAVE}:intentos`]: evidencia });
  await rendir(A);
  // La marca dice con qué prueba se aprobó: lo que decía el intento, que no guardaba los criterios ni el mínimo.
  const { aprobado: _, ...prueba } = viejos[0];
  const marca = { marcas: [{ fecha: aprobo, prueba, sinCubre: true }] };
  assert.deepEqual(await leer(A, MARCA), marca, `${caso}: la marca se guarda al corregir, con la fecha de los intentos`);
  assert.deepEqual((await leer(A, CLAVE)).intentos.map((i) => i.aprobado).filter(Boolean).length, 1, `${caso}: el aprobado no se recorta`);
  await rendir(A);
  await rendir(A);
  assert.equal((await leer(A, CLAVE)).intentos.length, 21);
  await estado(A, "aprobado y más de 20 sin aprobar", true, true);

  // El recorte, con más intentos guardados que los que quedan: el aprobado y 25 sin aprobar. Al rendir otra vez quedan el
  // aprobado y los últimos 20, y después de recargar siguen la marca y la prueba con que se aprobó.
  const reprobados = Array.from({ length: 25 }, (_, i) => vf(hace(30 - i), false, { cubre: "todo" }));
  await poner(A, { [CLAVE]: { intentos: [viejos[0], ...reprobados] }, [`${CLAVE}:intentos`]: evidencia, [MARCA]: null });
  await rendir(A);
  const recortados = (await leer(A, CLAVE)).intentos;
  assert.equal(recortados.length, 21, `${caso}: de 26 y uno nuevo quedan 21`);
  assert.deepEqual(recortados.slice(0, 20), [viejos[0], ...reprobados.slice(-19)], `${caso}: el aprobado y los últimos`);
  assert.equal(recortados[20].aprobado, false);
  await estado(A, "recortado, con el aprobado", true, true);
  assert.deepEqual(await leer(A, MARCA), marca, `${caso}: recortado: la marca y con qué prueba se aprobó`);
  assert.deepEqual((await leer(A, CLAVE)).intentos, recortados, `${caso}: abrir las páginas no cambia los intentos`);

  // Una versión vieja del sitio recortó también el aprobado: queda la marca, con 20 intentos sin aprobar.
  await poner(A, { [CLAVE]: { intentos: reprobados.slice(-20) } });
  await rendir(A);
  const sinAprobado = (await leer(A, CLAVE)).intentos;
  assert.deepEqual([sinAprobado.length, sinAprobado.some((i) => i.aprobado)], [20, false], `${caso}: quedan 20, ninguno aprobado`);
  assert.deepEqual(sinAprobado.slice(0, 19), reprobados.slice(-19), `${caso}: sale el más viejo`);
  assert.ok(sinAprobado[19].fecha > recortados[20].fecha, `${caso}: y entra el nuevo`);
  await estado(A, "recortado, sin el aprobado", true, true);
  assert.deepEqual(await leer(A, MARCA), marca, `${caso}: sin el aprobado: la marca y con qué prueba se aprobó`);

  // Cambia lo que pide la evaluación: acá, los intentos dejan de alcanzar. Sigue aprobado y dice lo mismo.
  const guardado = await leer(A, `${CLAVE}:intentos`);
  await poner(A, { [`${CLAVE}:intentos`]: { intentos: guardado.intentos.map((i) => ({ ...i, casillas: {} })) } });
  const dice = await estado(A, "cambió lo que pide", true, true);
  assert.match(dice, en ? /^The stage counts as passed for you\. There’s/ : /^El tramo cuenta como aprobado para vos\. No quedó/, `${caso}: ${dice}`);

  // El respaldo: se baja acá y se sube en otro navegador, que ya tenía una aprobación más nueva.
  const bajada = A.waitForEvent("download");
  await A.locator("[data-bajar]").click();
  const archivo = await (await bajada).path();
  const B = await abrir();
  await poner(B, { [MARCA]: { marcas: [{ fecha: hace(3), sinCubre: true }] } });
  await ir(B, "mi-avance/");
  await Promise.all([B.waitForEvent("load"), B.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer: await import("node:fs").then((fs) => fs.readFileSync(archivo)) })]);
  assert.deepEqual(await leer(B, MARCA), marca, `${caso}: con el respaldo, la fecha más vieja`);
  await estado(B, "respaldo", true, true);

  // La llave: este navegador la crea; otro, con una aprobación más nueva, la recupera. Queda la más vieja en los dos.
  await A.locator("[data-crear]").click();
  await A.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const link = await A.locator("[data-link]").inputValue();
  const C = await abrir();
  await poner(C, { [MARCA]: { marcas: [{ fecha: hace(2), sinCubre: true }] } });
  await ir(C, "mi-avance/");
  await C.locator("#recuperar-link").fill(link);
  await Promise.all([C.waitForEvent("load"), C.locator("#recuperar-link").press("Enter")]);
  assert.deepEqual(await leer(C, MARCA), marca, `${caso}: con la llave, la fecha más vieja`);
  await estado(C, "otro dispositivo", true, true);

  // Salir borra también la marca, y no vuelve al abrir otra vez las páginas.
  await ir(C, "mi-avance/");
  await C.locator("[data-pedir=salir]").click();
  // Mi avance se vuelve a cargar cuando cambia el avance.
  await Promise.all([C.waitForEvent("load"), C.locator("[data-confirmar=salir] [data-si]").click()]);
  await C.waitForFunction((k) => localStorage.getItem(k) === null, MARCA);
  await estado(C, "después de salir", false);
  assert.equal(await leer(C, MARCA), null, `${caso}: salir borra la aprobación`);

  // Lo que no aprueba no deja marca: solo parciales, solo la prueba, o un aprobado viejo sin fecha.
  for (const [que, datos, aprobado] of [
    ["solo parciales", { [CLAVE]: { intentos: Array.from({ length: 5 }, (_, i) => vf(hace(9 - i), false, { parcial: true })) }, [`${CLAVE}:intentos`]: casos(8, 6) }, false],
    ["falta un caso", { [CLAVE]: { intentos: [vf(hace(9), true)] }, [`${CLAVE}:intentos`]: { intentos: casos(8, 6).intentos.slice(0, 1) } }, false],
    ["un aprobado sin fecha", { [CLAVE]: { intentos: [vf("", true), vf(hace(4), false)] }, [`${CLAVE}:intentos`]: casos(8, 6) }, true],
  ]) {
    await poner(C, datos);
    await estado(C, que, aprobado);
    assert.equal(await leer(C, MARCA), null, `${caso}: ${que}: sin marca`);
  }
  // Con los casos ya hechos, aprobar la prueba completa la regla: la marca queda al corregir. Con todo de hoy no hay nada que avisar.
  const deHoy = (x) => ({ intentos: x.intentos.map((i) => ({ ...i, id: `${i.id}-hoy`, cubre: regla.clases ?? "todo" })) });
  await poner(C, { [CLAVE]: null, [`${CLAVE}:intentos`]: deHoy(casos(8, 6)) });
  await rendir(C, true);
  assert.equal((await leer(C, MARCA)).marcas.length, 1, `${caso}: queda al completar la regla`);
  assert.deepEqual((await leer(C, CLAVE)).intentos.at(-1).cubre, regla.clases ?? "todo", `${caso}: el intento dice qué cubría`);
  await estado(C, "recién aprobado", true);

  // La marca de un intento nuevo dice también cuántos criterios tenía la prueba y el mínimo de cada uno.
  const rendido = (await leer(C, CLAVE)).intentos.at(-1), { aprobado: __, ...rendida } = rendido;
  const pide = await (async () => { await ir(C, "ejemplo/tramos/leer/evaluacion/?completa"); return C.locator("#vf").evaluate((x) => ({ criterios: JSON.parse(x.dataset.criterios).length, minimo: Number(x.dataset.minimoPorCriterio), aprueba: Number(x.dataset.aprueba) })); })();
  assert.deepEqual({ criterios: rendida.criterios, minimo: rendida.minimo, aprueba: rendida.aprueba }, pide, `${caso}: el intento dice qué pedía la prueba`);
  assert.deepEqual((await leer(C, MARCA)).marcas[0].prueba, rendida, `${caso}: la marca dice con qué prueba se aprobó`);

  // Un aprobado de cuando no se pedía el mínimo de hoy en cada criterio: vale lo que dice el intento. Los criterios salen de
  // sus respuestas. Después de más de 20 intentos y sin esas respuestas, la marca lo sigue diciendo.
  const ids = await C.locator(".gufa-vf-afirmacion").evaluateAll((xs) => xs.map((x) => x.dataset.id)), criterioDe = (x) => x.replace(/-[^-]+$/, "");
  const primero = ids.filter((x) => criterioDe(x) === criterioDe(ids[0])).slice(0, 2), segundo = ids.filter((x) => criterioDe(x) !== criterioDe(ids[0])).slice(0, 2);
  const flojo = { fecha: hace(30), puntaje: 2, total: 4, aprueba: 2, aprobado: true };
  const susCasos = casos(28, 26);
  await poner(C, {
    [MARCA]: null,
    [CLAVE]: { intentos: [flojo] },
    [`${CLAVE}:intentos`]: susCasos,
    [`${CLAVE}:respuestas`]: { respuestas: [{ id: "viejas", fecha: flojo.fecha, repaso: false, respuestas: Object.fromEntries([...primero.map((x) => [x, "bien"]), ...segundo.map((x) => [x, "no-se"])]) }] },
  });
  await estado(C, "aprobado sin el mínimo de hoy", true, true);
  const { aprobado: ___, ...flojoDice } = flojo, conSuPrueba = { marcas: [{ fecha: susCasos.intentos[1].fecha, prueba: { ...flojoDice, criterios: 2 }, sinCubre: true }] };
  assert.deepEqual(await leer(C, MARCA), conSuPrueba, `${caso}: aprobado sin el mínimo de hoy: la marca`);
  await poner(C, { [CLAVE]: { intentos: Array.from({ length: 20 }, (_, i) => vf(hace(20 - i * 0.5), false)) }, [`${CLAVE}:respuestas`]: null, [`${CLAVE}:intentos`]: null });
  await rendir(C);
  await estado(C, "aprobado sin el mínimo de hoy y sin los intentos", true, true);
  assert.deepEqual(await leer(C, MARCA), conSuPrueba, `${caso}: la marca conserva con qué prueba se aprobó`);
  // Al aprobar todo lo de hoy, el aviso deja de verse. La marca vieja queda.
  await poner(C, { [`${CLAVE}:intentos`]: deHoy(casos(5, 4)) });
  await rendir(C, true);
  await estado(C, "aprobado otra vez con lo de hoy", true);
  assert.deepEqual((await leer(C, MARCA)).marcas.map((m) => !!m.sinCubre), [false, true], `${caso}: las dos marcas`);

  // El plan tiene una sola clase. Aprobar esa clase, cuando había más, es haber aprobado el tramo de hoy.
  const hace9 = hace(9);
  await poner(C, { [CLAVE]: null, [`${CLAVE}:intentos`]: null, [MARCA]: { marcas: [{ fecha: hace9, clases: [1] }] } });
  await estado(C, "el plan se achicó", true);
  assert.deepEqual((await leer(C, MARCA)).marcas, [{ fecha: hace9 }, { fecha: hace9, clases: [1] }], `${caso}: queda guardado que aprobó el tramo entero`);
  // La evaluación pasó a cubrir otra clase: la aprobación de antes queda guardada, y lo rendido entonces no aprueba la de hoy.
  const parcial = { marcas: [{ fecha: hace(9), clases: [2] }] };
  await poner(C, { [CLAVE]: { intentos: [vf(hace(9), true)] }, [`${CLAVE}:intentos`]: casos(12, 10), [MARCA]: parcial });
  await estado(C, "cubre otra clase", false);
  assert.deepEqual(await leer(C, MARCA), parcial, `${caso}: la aprobación guardada no se amplía`);
  // Lo que quedó flojo con aquella evaluación se sigue repasando, aunque ya no cuente para aprobar.
  await poner(C, { [`${CLAVE}:intentos`]: { intentos: [{ ...casos(12, 10).intentos[0], casillas: {}, cubre: [2] }] } });
  await ir(C, "mi-avance/");
  await C.locator('[data-repaso-hoy] a[href*="/leer/evaluarte/#caso-"]').first().waitFor();

  // Un intento de la lista también dice qué cubría.
  await ir(C, "ejemplo/tramos/leer/evaluarte/");
  await C.locator("#lista-caso").selectOption(id);
  await C.locator("textarea[data-frase]").first().fill("porque sí");
  await C.locator("#lista-guardar").click();
  assert.deepEqual((await leer(C, `${CLAVE}:intentos`)).intentos.at(-1).cubre, regla.clases ?? "todo", `${caso}: el intento de la lista dice qué cubría`);

  // Se completa la regla con la página abierta: el texto pasa debajo del título y la región viva lo recibe después de moverse.
  await poner(C, { [MARCA]: null, [CLAVE]: { intentos: [vf(hace(9), true)] }, [`${CLAVE}:intentos`]: { intentos: deHoy(casos(8, 6)).intentos.slice(0, 1) } });
  await ir(C, "ejemplo/tramos/leer/evaluarte/");
  await C.locator("#evaluarte-estado:not(.ok)").waitFor({ state: "visible" });
  await C.evaluate(() => {
    const caja = document.querySelector("#evaluarte-estado");
    window.vacia = null;
    new MutationObserver((xs) => { for (const x of xs) for (const n of x.addedNodes) if (n === caja) window.vacia = caja.textContent === ""; }).observe(caja.parentElement, { childList: true });
  });
  await C.locator("#lista-caso").selectOption(variante);
  for (const n of Object.keys(casillas)) await C.locator(`textarea[data-frase="${n}"]`).fill("porque sí");
  await C.locator("#lista-guardar").click();
  await C.locator("#regla-titulo + #evaluarte-estado.ok", { hasText: SIN_ALCANCE }).waitFor();
  assert.equal(await C.evaluate(() => window.vacia), true, `${caso}: la caja se mueve vacía`);
  assert.deepEqual((await leer(C, MARCA)).marcas.map((m) => m.sinCubre), [true], `${caso}: la prueba no dice qué cubría`);

  // Al revés: se aprobó el tramo entero y la evaluación pasó a cubrir una clase. Evaluarte dice que cuenta el tramo.
  await C.route("**/evaluarte/", async (r) => {
    const res = await r.fetch();
    const html = await res.text(), con = html.replace(/(?<=<script[^>]* data-evaluacion-datos[^>]*>\{"regla":\{)/, '"clases":[1],');
    assert.notEqual(con, html, "la página cambió: no se encontró la regla");
    await r.fulfill({ response: res, body: con });
  });
  for (const [mas, dice] of [[{}, en ? /^The stage counts as passed for you\. With what/ : /^El tramo cuenta como aprobado para vos\. Con lo que/], [{ sinCubre: true }, en ? /^The stage counts as passed for you\. There’s no record/ : /^El tramo cuenta como aprobado para vos\. No quedó registrado/]]) {
    await poner(C, { [MARCA]: { marcas: [{ fecha: hace(9), ...mas }] } });
    await ir(C, "ejemplo/tramos/leer/evaluarte/");
    const cuenta = C.locator("#evaluarte-estado.ok");
    await cuenta.waitFor({ state: "visible" });
    assert.match(await cuenta.textContent(), dice, `${caso}: cubre menos que antes`);
  }
  assert.deepEqual(errores, [], caso);
  for (const p of [A, B, C]) await p.context().close();
  console.log(`ok ${caso} (una vez aprobado, queda)`);
}

/** Los datos de Evaluarte y de la prueba son texto: con </script>, etiquetas, comillas o & adentro, no crean nodos ni corren nada. */
async function probarHostiles(navegador, pre, width, caso) {
  const contexto = await navegador.newContext({ viewport: { width, height: 800 } }), page = await contexto.newPage(), errores = [];
  page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => errores.push(e.message));
  const todo = `</script><img src=x onerror="window.inyectado=1"> "comillas" 'simples' & &lt;b&gt; ${HOSTILES.join(" ")}`;
  let con = false;
  await page.route(/\/(evaluarte|evaluacion)\/$/, async (r) => {
    const res = await r.fetch(), html = await res.text();
    const cambiado = html.replace(/(?<=<script[^>]* data-evaluacion-datos[^>]*>)[^<]*/, (x) => {
      const datos = JSON.parse(x);
      return jsonEnScript({ ...datos, regla: { ...datos.regla, nota: todo }, tramos: datos.tramos.map((m) => ({ ...m, nota: todo })), ...(datos.criterios ? { criterios: datos.criterios.map((c) => `${todo}${c}`) } : {}), falta: { casos: { texto: todo, href: "javascript:window.inyectado=1" }, "verdadero-falso": { texto: todo, href: "javascript:window.inyectado=1" } } });
    });
    if (con) assert.notEqual(cambiado, html, "la página cambió: no se encontraron los datos");
    await r.fulfill({ response: res, body: con ? cambiado : html });
  });
  /** Cuántos nodos hay de cada etiqueta, y los enlaces. */
  const nodos = () => page.evaluate(() => { const n = {}; for (const x of document.querySelectorAll("*")) n[x.localName] = (n[x.localName] ?? 0) + 1; return { n, enlaces: [...document.links].map((a) => a.getAttribute("href")), inyectado: window.inyectado }; });
  const recorrer = async () => {
    await page.goto(`${base}${pre}/ejemplo/tramos/leer/evaluacion/?completa`);
    await page.locator("#vf.listo").waitFor();
    const prueba = await nodos();
    await page.goto(`${base}${pre}/ejemplo/tramos/leer/evaluarte/`);
    await page.locator("#evaluarte-estado li a").first().waitFor();
    const enlaces = await page.locator("#evaluarte-estado a").evaluateAll((xs) => xs.map((a) => [a.getAttribute("href"), a.textContent]));
    await page.locator("#lista-caso").selectOption({ index: 1 });
    await page.locator("textarea[data-frase]").first().fill("porque sí");
    await page.locator("#lista-guardar").click();
    await page.locator("#lista-niveles th").first().waitFor();
    return { prueba, enlaces, lista: await nodos(), criterio: await page.locator("#lista-niveles th").first().textContent(), datos: await page.locator("[data-evaluacion-datos]").textContent() };
  };
  const antes = await recorrer();
  await page.evaluate(() => localStorage.clear());
  con = true;
  const ahora = await recorrer();
  assert.deepEqual([ahora.prueba, ahora.lista, ahora.enlaces], [antes.prueba, antes.lista, antes.enlaces], `${caso}: los mismos nodos y enlaces`);
  assert.equal(antes.enlaces.length, 2, `${caso}: lo que falta, con su enlace`);
  assert.equal(ahora.lista.inyectado, undefined, `${caso}: nada corrió`);
  assert.ok(ahora.criterio.startsWith(todo), `${caso}: el criterio se lee tal cual: ${ahora.criterio}`);
  assert.equal(JSON.parse(ahora.datos).regla.nota, todo, `${caso}: la regla se lee tal cual`);
  assert.deepEqual(errores, [], caso);
  await contexto.close();
  console.log(`ok ${caso} (los datos de la página son texto)`);
}

try {
  for (const motor of [chromium, webkit].filter((m) => !process.argv[3] || m.name() === process.argv[3])) {
    const navegador = await motor.launch();
    try {
      await Promise.all(["", "/en"].flatMap((pre) => [390, 1280].map((ancho) => probar(navegador, pre, ancho, `${motor.name()} ${pre ? "en" : "es"} ${ancho}px`))));
      await Promise.all([["", 390], ["/en", 1280]].map(([pre, ancho]) => probarHostiles(navegador, pre, ancho, `${motor.name()} ${pre ? "en" : "es"} ${ancho}px`)));
    } finally {
      await navegador.close();
    }
  }
} finally {
  srv.close();
}
