// Prueba en Chromium y WebKit que prender y apagar los niveles de un camino (docs/formato.md) no quite ni regale nada. Dos caminos
// ficticios usan el mismo tramo común, sin evaluación, con dos clases esenciales y una para profundizar. El sitio se arma dos
// veces, con los niveles de «prendido» prendidos y apagados, y las dos versiones se sirven en la misma dirección, así el
// navegador conserva lo guardado como si se hubiera vuelto a publicar. «apagado» no los prende nunca.
// Después, el tramo común cambia: la clase para profundizar pasa a esencial, se suman otras o las dos cosas. Cada cambio también se
// arma prendido y apagado: el tramo sigue aprobado y se avisa qué cambió.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan.
// Uso: node tools/probar-activacion.mjs [carpeta con las versiones ya armadas] [motor]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";

const tools = import.meta.dirname;
const [armados, soloMotor] = process.argv.slice(2);
const leerJson = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const editar = (ruta, fn) => { const x = leerJson(ruta); fn(x); writeFileSync(ruta, JSON.stringify(x, null, 2)); };

/** Los niveles del tramo común en cada versión del sitio. Una clase con «sin publicar» está en el plan y no tiene carpeta. */
const E = "esencial", P = "profundizar", ANTES = [E, E, P];
const VERSIONES = {
  con: { comun: ANTES, prendido: true },
  sin: { comun: ANTES },
  "existente-con": { comun: [E, E, E], prendido: true },
  "existente-sin": { comun: [E, E, E] },
  // La 4 es esencial, la 5 es para profundizar y la 6, esencial, no está publicada.
  "nueva-con": { comun: [E, E, P, E, P, `${E} sin publicar`], prendido: true },
  "nueva-sin": { comun: [E, E, P, E, P, `${E} sin publicar`] },
  "mezcla-con": { comun: [E, E, E, E], prendido: true },
};

/** Los dos caminos y su base. En los dos, «sigue» pide «comun»; «alterna» lo pide solo con los niveles apagados. */
function contenido(dir, comun) {
  const base = join(dir, "base"), clase = join(tools, "ejemplo-base/materias/leer/clases/01-leer-un-aviso");
  cpSync(join(tools, "ejemplo-base"), base, { recursive: true });
  const crear = (tramo, id, niveles) => {
    mkdirSync(tramo, { recursive: true });
    cpSync(join(tools, "ejemplo-base/materias/leer/recursos.json"), join(tramo, "recursos.json"));
    const clases = niveles.map((x, i) => {
      const [nivel, ...sinPublicar] = x?.split(" ") ?? [];
      if (sinPublicar.length) return { numero: i + 1, titulo: `Clase ${i + 1} de ${id} (ficticia)`, nivel };
      const carpeta = `0${i + 1}-leer`;
      cpSync(clase, join(tramo, "clases", carpeta), { recursive: true });
      editar(join(tramo, "clases", carpeta, "clase.json"), (c) => { c.id = `${id}/0${i + 1}`; c.titulo = `Clase ${i + 1} de ${id} (ficticia)`; });
      return { numero: i + 1, titulo: `Clase ${i + 1} de ${id} (ficticia)`, carpeta, ...(nivel ? { nivel } : {}) };
    });
    writeFileSync(join(tramo, "tramo.json"), JSON.stringify({ id, titulo: `Tramo ${id} (ficticio)`, version: "0.1.0", objetivo: "Probar los niveles.", niveles: niveles[0] ? "marcados" : "sin-cambios", clases }));
  };
  rmSync(join(base, "materias"), { recursive: true });
  crear(join(base, "tramos/comun"), "comun", comun);
  editar(join(base, "base.json"), (b) => { delete b.materias; b.tramos = [{ id: "comun", titulo: "Tramo comun (ficticio)", requiere: [] }]; });
  const { repo } = leerJson(join(base, "base.json"));
  return { base, caminos: ["prendido", "apagado"].map((id) => {
    const camino = join(dir, id);
    for (const t of ["sigue", "alterna"]) crear(join(camino, "tramos", t), t, [null]);
    cpSync(join(tools, "ejemplo/camino.json"), join(camino, "camino.json"));
    const tramo = (id, paso, requiere, mas) => ({ id, titulo: `Tramo ${id} (ficticio)`, paso, requiere, ...mas });
    editar(join(camino, "camino.json"), (c) => Object.assign(c, { id, titulo: `Camino ${id} (ficticio)`, repo: `ejemplo/${id}-ficticio`, tramos: [tramo("comun", 1, [], { desde: repo }), tramo("sigue", 2, ["comun"]), tramo("alterna", 2, ["comun"], { requiere_con_niveles: [] })] }));
    return camino;
  }) };
}

const tmp = armados ? null : mkdtempSync(join(raiz, "site", "dist-prueba-"));
const dir = armados ? resolve(armados) : tmp;
let srv;
try {
  if (tmp) {
    for (const [cual, { comun, prendido }] of Object.entries(VERSIONES)) {
      const { base, caminos } = contenido(join(tmp, "contenido", cual), comun);
      const env = { ...process.env, CAMINOS: caminos.join(), BASES: base, CAPSULAS: "", ATAJOS: "", NIVELES_DE_PRUEBA: prendido ? caminos[0] : "" };
      for (const v of ["CARRERAS", "CONTENT_DIR"]) delete env[v];
      execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", join(tmp, cual)], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
    }
  }
  // Cada navegador elige qué versión del sitio ve con la cookie «version».
  const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
  srv = createServer((req, res) => {
    const DIST = join(dir, /version=([a-z-]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "con");
    let f = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (f.startsWith(DIST) && existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
    if (!f.startsWith(DIST) || !existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(f)] ?? "application/octet-stream", "cache-control": "no-store" });
    createReadStream(f).pipe(res);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  for (const motor of [chromium, webkit].filter((m) => !soloMotor || m.name() === soloMotor)) {
    const navegador = await motor.launch();
    try {
      await Promise.all(["", "/en"].flatMap((pre) => [390, 1280].map((ancho) => probar(navegador, base, pre, ancho, `${motor.name()} ${pre ? "en" : "es"} ${ancho}px`))));
    } finally {
      await navegador.close();
    }
  }
} finally {
  srv?.close();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}

async function probar(navegador, base, pre, width, caso) {
  const en = pre === "/en", errores = [], atender = apiFalsa(base);
  const MARCA = "gufa:prendido:comun/terminado", AMBITO = leerAmbito();
  const abrir = async () => {
    const contexto = await navegador.newContext({ viewport: { width, height: 800 }, acceptDownloads: true });
    await contexto.route("**/*", atender);
    const page = await contexto.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(e.message));
    return page;
  };
  const ir = (page, ruta) => page.goto(`${base}${pre}/${ruta}`);
  const version = (page, cual) => page.context().addCookies([{ name: "version", value: cual, url: base }]);
  const guardado = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:")).sort()));
  const marca = async (page) => JSON.parse((await guardado(page))[MARCA] ?? "null");
  const pasos = async (page, clase, menos = 0) => {
    const ids = await page.evaluate(async (url) => [...new DOMParser().parseFromString(await (await fetch(url)).text(), "text/html").querySelectorAll(".gufa-paso")].map((x) => x.dataset.paso), `${base}/prendido/tramos/comun/${clase}/`);
    await page.evaluate(([k, ids, menos]) => localStorage.setItem(k, JSON.stringify({ completos: ids.slice(0, ids.length - menos), fechas: Object.fromEntries(ids.slice(0, ids.length - menos).map((p) => [p, "2026-12-20T15:00:00.000Z"])), entregas: {}, autoev: {} })), [`gufa:${AMBITO}:comun/${clase}`, ids, menos]);
  };
  /** El estado de los tramos de los dos caminos, en Mi avance y en la página de cada uno, y dónde está el filtro. */
  const estado = async (page, que, esperado, filtro) => {
    await ir(page, "mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const hay = {};
    for (const camino of ["prendido", "apagado"]) hay[camino] = Object.fromEntries(await page.locator(`#carrera-${camino} .gufa-cuadro[data-id]`).evaluateAll((as) => as.map((a) => [a.dataset.id, ["aprobada", "en-curso", "disponible", "bloqueada"].find((e) => a.classList.contains(e))])));
    assert.deepEqual(hay, esperado, `${caso}: ${que}`);
    const texto = await page.locator('#carrera-prendido .gufa-cuadro[data-id="comun"]').getAttribute("aria-label");
    for (const camino of ["prendido", "apagado"]) {
      const con = filtro && camino === "prendido" ? 1 : 0;
      await ir(page, `${camino}/`);
      const hechos = await page.locator(".gufa-camino-tramo").evaluateAll((xs) => xs.filter((x) => x.querySelector(".gufa-camino-tramo-hecho").checkVisibility()).map((x) => x.dataset.tramo));
      assert.deepEqual(hechos, Object.keys(esperado[camino]).filter((id) => esperado[camino][id] === "aprobada"), `${caso}: ${que}: «Terminado» en ${camino}`);
      assert.equal(await page.locator("[data-mostrar-profundizar]").count(), con, `${caso}: ${que}: el filtro en ${camino}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: ${que}: ${camino} se desborda`);
      await ir(page, `${camino}/tramos/comun/`);
      assert.equal(await page.locator("[data-mostrar-profundizar]").count(), con, `${caso}: ${que}: el filtro en el tramo de ${camino}`);
      await ir(page, `${camino}/tramos/comun/03/`);
      assert.equal(await page.locator(".gufa-oculta").count(), con, `${caso}: ${que}: la clase para profundizar en ${camino}`);
    }
    return texto;
  };
  /**
   * Con la 1 y la 2 terminadas, el tramo sigue aprobado en «prendido», con lo que habilita, y dice qué cambió: corto en el
   * cuadrado y en el camino, y con cada clase y su enlace en la lista de Mi avance. corto: null si no avisa nada.
   */
  const cambio = async (page, cual, corto, clases = [], camino = en ? "Passed" : "Aprobado") => {
    await version(page, cual);
    const antes = await guardado(page);
    await ir(page, "mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const cuadro = (camino, id) => page.locator(`#carrera-${camino} .gufa-cuadro[data-id="${id}"]`);
    const estados = [["prendido", "comun"], ["prendido", "sigue"], ["apagado", "comun"], ["apagado", "sigue"]];
    const clase = async ([camino, id]) => (await cuadro(camino, id).getAttribute("class")).split(" ").find((x) => ["aprobada", "en-curso", "disponible", "bloqueada"].includes(x));
    assert.deepEqual(await Promise.all(estados.map(clase)), ["aprobada", "disponible", "en-curso", "bloqueada"], `${caso}: ${cual}: sigue aprobado y habilita, solo en ese camino`);
    const etiqueta = await cuadro("prendido", "comun").getAttribute("aria-label");
    const lista = page.locator('#carrera-prendido .gufa-avance-lista li[data-id="comun"] [data-estado]'), largo = await lista.textContent();
    if (corto) assert.ok(etiqueta.endsWith(` 1. ${corto}.`), `${caso}: ${cual}: ${etiqueta}`);
    for (const texto of corto ? [largo] : [largo, etiqueta]) assert.equal((en ? /still passed/ : /Tu aprobado no cambia/).test(texto), !!corto, `${caso}: ${cual}: ${texto}`);
    const enlaces = await lista.locator("a").evaluateAll((as) => as.map((a) => [a.pathname, a.textContent]));
    assert.deepEqual(enlaces.map(([ruta]) => ruta), clases.map((n) => `${pre}/prendido/tramos/comun/0${n}/`), `${caso}: ${cual}: enlaza cada clase`);
    for (const [i, [ruta, texto]] of enlaces.entries()) {
      assert.ok(texto.includes(`Clase ${clases[i]} de comun (ficticia)`), texto);
      assert.equal(await page.evaluate(async (ruta) => (await fetch(ruta)).status, ruta), 200, ruta);
    }
    await page.locator("#carrera-prendido .gufa-avance-lista").evaluate((x) => { x.open = true; });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: ${cual}: Mi avance se desborda`);
    await ir(page, "prendido/");
    const senal = page.locator('[data-tramo="comun"] .gufa-camino-tramo-hecho');
    assert.equal(await senal.textContent(), corto ?? camino, `${caso}: ${cual}: el camino`);
    assert.ok(await senal.isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: ${cual}: el camino se desborda`);
    assert.deepEqual(await guardado(page), antes, `${caso}: ${cual}: mirar no cambia nada`);
  };
  const AVISOS = en
    ? { existente: "Passed · 1 class is now essential", nueva: "Passed · 1 new class was added", mezcla: "Passed · 2 more classes are now essential" }
    : { existente: "Aprobado · 1 clase pasó a ser esencial", nueva: "Aprobado · Se sumó 1 clase nueva", mezcla: "Aprobado · Ahora hay 2 clases esenciales más" };
  const tramos = (comun, sigue, alterna) => ({ comun, sigue, alterna });
  const mes = new Intl.DateTimeFormat(en ? "en" : "es", { dateStyle: "long" });

  // Sin nada hecho, prender o apagar el filtro no aprueba ni guarda nada.
  const A = await abrir();
  await ir(A, "prendido/tramos/comun/");
  for (const si of [false, true]) await A.locator("[data-mostrar-profundizar]").setChecked(si);
  await estado(A, "sin empezar", { prendido: tramos("disponible", "bloqueada", "disponible"), apagado: tramos("disponible", "bloqueada", "bloqueada") }, true);
  assert.deepEqual(Object.keys(await guardado(A)).filter((k) => k.endsWith("/terminado")), [], `${caso}: nada que guardar`);

  // Termina la última esencial en la página de la clase, entrando por el otro camino. Queda guardado ahí mismo.
  await pasos(A, "01");
  await pasos(A, "02", 1);
  await ir(A, "apagado/tramos/comun/02/");
  assert.equal(await marca(A), null, `${caso}: todavía le falta un paso`);
  const ultimo = A.locator(".gufa-paso.actual"), area = ultimo.locator("textarea.gufa-texto");
  if (await area.count()) await area.fill("Respuesta de prueba, larga como la que pide la entrega. ".repeat(12));
  await ultimo.locator("[data-accion=entregar], [data-accion=completar]").first().click();
  await A.waitForFunction((k) => localStorage.getItem(k) !== null, MARCA);
  const alTerminar = await marca(A);
  assert.deepEqual(alTerminar.marcas.map(({ fecha: _, ...m }) => m), [{ clases: [1, 2], programa: [1, 2, 3] }], `${caso}: qué guarda`);
  assert.deepEqual(Object.keys(await guardado(A)).filter((k) => k.endsWith("/terminado")), [MARCA], `${caso}: solo del camino prendido`);

  // Se apagan antes de volver a entrar a Mi avance: sigue aprobado y habilita, solo en ese camino.
  const antes = await guardado(A);
  await version(A, "sin");
  const APAGADO = { prendido: tramos("aprobada", "disponible", "disponible"), apagado: tramos("en-curso", "bloqueada", "bloqueada") };
  const dice = await estado(A, "apagado", APAGADO, false);
  assert.ok(dice.includes(mes.format(new Date(alTerminar.marcas[0].fecha))) && (en ? /you finished the classes you needed to pass it/ : /terminaste las clases que pedía/).test(dice), `${caso}: ${dice}`);
  assert.deepEqual(await guardado(A), antes, `${caso}: apagar no toca nada`);
  // Se vuelven a prender: todo como estaba.
  await version(A, "con");
  await estado(A, "prendido otra vez", { prendido: tramos("aprobada", "disponible", "disponible"), apagado: tramos("en-curso", "bloqueada", "bloqueada") }, true);
  assert.deepEqual(await guardado(A), antes, `${caso}: prender tampoco`);

  // Cambia el tramo: sigue aprobado y avisa qué cambió. La 5, para profundizar, y la 6, sin publicar, no se avisan. Con los
  // niveles apagados, lo que era para profundizar tampoco: ahí va el texto con la fecha.
  await cambio(A, "con", null);
  await cambio(A, "existente-con", AVISOS.existente, [3]);
  await cambio(A, "existente-sin", null);
  await cambio(A, "nueva-con", AVISOS.nueva, [4]);
  await cambio(A, "mezcla-con", AVISOS.mezcla, [3, 4]);
  await cambio(A, "sin", null);

  // Otro dispositivo, con los niveles apagados: con el archivo y con la llave.
  await version(A, "sin");
  await ir(A, "mi-avance/");
  const bajada = A.waitForEvent("download");
  await A.locator("[data-bajar]").click();
  const archivo = readFileSync(await (await bajada).path());
  const B = await abrir();
  await version(B, "sin");
  await ir(B, "mi-avance/");
  await Promise.all([B.waitForEvent("load"), B.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer: archivo })]);
  assert.deepEqual(await marca(B), alTerminar, `${caso}: con el archivo`);
  await estado(B, "restaurado de un archivo", APAGADO, false);
  await cambio(B, "existente-con", AVISOS.existente, [3]);
  await A.locator("[data-crear]").click();
  await A.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const link = await A.locator("[data-link]").inputValue();
  const C = await abrir();
  await version(C, "sin");
  await ir(C, "mi-avance/");
  await C.locator("#recuperar-link").fill(link);
  await Promise.all([C.waitForEvent("load"), C.locator("#recuperar-link").press("Enter")]);
  assert.deepEqual(await marca(C), alTerminar, `${caso}: con la llave`);
  await estado(C, "recuperado con la llave", APAGADO, false);
  await cambio(C, "mezcla-con", AVISOS.mezcla, [3, 4]);

  // Al terminar cada una, sale del aviso. Sin ninguna, no hay aviso, y el tramo está terminado.
  await version(B, "mezcla-con");
  await pasos(B, "03");
  await cambio(B, "mezcla-con", AVISOS.nueva, [4]);
  await pasos(B, "04");
  await ir(B, "prendido/");
  assert.deepEqual((await marca(B)).marcas.map((m) => m.clases), [[1, 2, 3, 4], [1, 2]], `${caso}: aprobado también con el programa de ahora`);
  assert.equal(await B.locator('[data-tramo="comun"] .gufa-camino-tramo-hecho').textContent(), en ? "Done" : "Terminado", `${caso}: hizo todas`);
  await ir(B, "mi-avance/");
  await B.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
  assert.equal(await B.locator('#carrera-prendido .gufa-avance-lista li[data-id="comun"] [data-estado] a').count(), 0, `${caso}: sin aviso`);

  // Apagado, una clase nueva también se avisa. Acá cuentan todas las publicadas que no estaban: la 4 y la 5.
  await cambio(C, "nueva-sin", en ? "Passed · 2 new classes were added" : "Aprobado · Se sumaron 2 clases nuevas", [4, 5]);
  await version(C, "sin");

  // Salir la borra con lo demás, y no vuelve.
  await ir(C, "mi-avance/");
  await C.locator("[data-pedir=salir]").click();
  await Promise.all([C.waitForEvent("load"), C.locator("[data-confirmar=salir] [data-si]").click()]);
  await C.waitForFunction((k) => localStorage.getItem(k) === null, MARCA);
  await version(C, "con");
  await estado(C, "después de salir", { prendido: tramos("disponible", "bloqueada", "disponible"), apagado: tramos("disponible", "bloqueada", "bloqueada") }, true);
  assert.equal(await marca(C), null, `${caso}: salir la borra`);

  // Lo terminado antes de prender: se guarda al abrir el camino. Y si se terminó todo, los dos caminos lo aprueban.
  for (const clase of ["01", "02"]) await pasos(C, clase);
  await ir(C, "prendido/");
  assert.equal((await marca(C)).marcas[0].fecha, "2026-12-20T15:00:00.000Z", `${caso}: con la fecha de la última esencial`);
  await pasos(C, "03");
  await version(C, "sin");
  await estado(C, "todas terminadas", { prendido: tramos("aprobada", "disponible", "disponible"), apagado: tramos("aprobada", "disponible", "disponible") }, false);
  assert.deepEqual(errores, [], caso);
  for (const p of [A, B, C]) await p.context().close();
  console.log(`ok ${caso} (prender y apagar los niveles)`);
}

/** Con qué id se guarda el avance del tramo común: el de la base de ejemplo. */
function leerAmbito() {
  return leerJson(join(tools, "ejemplo-base/base.json")).id;
}
