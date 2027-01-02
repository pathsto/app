// Prueba en Chromium y WebKit de «Mostrar las clases para profundizar» (docs/formato.md): qué se ve, qué se cuenta y por dónde se sigue con
// las clases para profundizar ocultas, y que ocultarlas no toque lo hecho. Arma aparte dos caminos que comparten un tramo
// (tools/fixtures/con-niveles.mjs). No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan.
// Uso: node tools/probar-profundizar.mjs [sitio ya armado] [motor]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { conNiveles } from "./fixtures/con-niveles.mjs";

const [armado, soloMotor] = process.argv.slice(2);
const tmp = armado ? null : mkdtempSync(join(raiz, "site", "dist-prueba-"));
let srv;
try {
  let DIST = armado && resolve(armado);
  if (tmp) {
    const { uno, otro, niveles, base } = conNiveles(tmp);
    DIST = join(tmp, "dist");
    const env = { ...process.env, CARRERAS: `${uno},${otro},${niveles}`, BASES: base, CAPSULAS: "", ATAJOS: "", NIVELES_DE_PRUEBA: `${uno},${otro},${niveles}` };
    for (const v of ["CAMINOS", "CONTENT_DIR"]) delete env[v];
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", DIST], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  }
  const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
  const archivo = (ruta) => {
    const f = join(DIST, decodeURIComponent(ruta));
    return existsSync(f) && statSync(f).isDirectory() ? join(f, "index.html") : f;
  };
  srv = createServer((req, res) => {
    const f = archivo(new URL(req.url, "http://x").pathname);
    if (!f.startsWith(DIST) || !existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(f)] ?? "application/octet-stream" });
    createReadStream(f).pipe(res);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  for (const motor of [chromium, webkit].filter((m) => !soloMotor || m.name() === soloMotor)) {
    const navegador = await motor.launch();
    try {
      await Promise.all(["", "/en"].flatMap((pre) => [390, 1440].map((ancho) => probar({ navegador, base, archivo, pre, ancho, caso: `${motor.name()} ${pre ? "en" : "es"} ${ancho}px` }))));
    } finally {
      await navegador.close();
    }
  }
} finally {
  srv?.close();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}

async function probar({ navegador, base, archivo, pre, ancho, caso }) {
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: 800 } });
  const page = await contexto.newPage();
  page.setDefaultTimeout(15_000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const ir = (ruta) => page.goto(`${base}${pre}/${ruta}`);
  const casilla = page.locator("[data-mostrar-profundizar]");
  // La casilla dibujada por el navegador: con fuerza si algo se mueve; el foco y la barra espaciadora también sirven.
  const poner = async (si) => { await casilla.setChecked(si); assert.equal(await casilla.isChecked(), si); };
  const texto = async (sel) => (await page.locator(sel).evaluateAll((xs) => xs.filter((x) => x.checkVisibility()).map((x) => x.innerText).join(" "))).replace(/\s+/g, " ").trim();
  const avance = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:")).sort()));
  const hecha = (ambito, id, pasos, fecha) => page.evaluate(([k, pasos, fecha]) => localStorage.setItem(k, JSON.stringify({ completos: pasos, fechas: Object.fromEntries(pasos.map((p) => [p, fecha])) })), [`gufa:${ambito}:${id}`, pasos, fecha]);
  const href = async (sel) => { const xs = await page.locator(sel).evaluateAll((as) => as.filter((a) => a.checkVisibility()).map((a) => new URL(a.href).pathname)); assert.ok(xs.length <= 1, `${sel}: ${xs}`); return xs[0]; };
  const r = (x) => `${pre}/${x}`;
  /** Los enlaces a la vista de la página llevan a algo que existe, y ninguno del camino a una clase oculta. */
  const enlaces = async (que, ocultas) => {
    const xs = await page.locator("main a[href]").evaluateAll((as) => as.filter((a) => a.checkVisibility()).map((a) => a.href));
    for (const x of new Set(xs)) {
      const u = new URL(x);
      if (u.origin !== base) continue;
      assert.ok(existsSync(archivo(u.pathname)), `${caso}, ${que}: enlace roto a ${u.pathname}`);
      assert.ok(!ocultas.includes(u.pathname), `${caso}, ${que}: enlace a una clase oculta, ${u.pathname}`);
    }
  };
  const minutos = 10 * 60;

  // Por defecto se ve todo.
  await ir("ejemplo/tramos/contar/");
  assert.ok(await casilla.isChecked(), `${caso}: activo por defecto`);
  assert.match(await texto(".cabecera .k"), /\b4 (clases|classes) · 10 h/i, `${caso}: cuenta y tiempo con todo`);
  assert.equal(await page.locator(".gufa-clases > li[value].disponible:visible").count(), 3);
  const pasosDe = (ruta) => page.evaluate(async (url) => [...new DOMParser().parseFromString(await (await fetch(url)).text(), "text/html").querySelectorAll(".gufa-paso")].map((x) => x.dataset.paso), `${base}/${ruta}`);
  const [pasos, pasos3] = [await pasosDe("ejemplo/tramos/contar/01/"), await pasosDe("ejemplo/tramos/contar/03/")];
  await hecha("ejemplo", "contar/01", pasos, "2026-01-02T10:00:00.000Z");
  await hecha("ejemplo", "contar/04", pasos, "2026-01-03T10:00:00.000Z");
  await hecha("ejemplo", "contar/03", pasos3.slice(0, 1), "2026-01-04T10:00:00.000Z");
  const antes = await avance();

  // El teclado también lo cambia; en el momento, sin recargar y sin tocar lo hecho.
  await casilla.focus();
  await page.keyboard.press("Space");
  assert.ok(!(await casilla.isChecked()), `${caso}: con la barra espaciadora`);
  const clase3 = JSON.parse(readFileSync(new URL("ejemplo/tramos/contar/clases/03-figuras-y-formulas/clase.json", import.meta.url), "utf8"));
  assert.match(await texto(".cabecera .k"), new RegExp(`\\b3 (clases|classes) · ${Math.round((minutos - clase3.minutos) / 60)} h`, "i"), `${caso}: cuenta y tiempo sin las de profundizar`);
  assert.equal(await page.locator(".gufa-clases > li[value].disponible:visible").count(), 2);
  assert.ok(await page.locator(".gufa-programa .gufa-unidad-desafio").first().isVisible());
  assert.deepEqual(await page.locator(".gufa-clases > li[value]").evaluateAll((xs) => xs.filter((x) => x.checkVisibility()).map((x) => x.value)), [1, 2, 4], `${caso}: el programa`);
  await enlaces("tramo", [r("ejemplo/tramos/contar/03/")]);
  assert.equal(await avance(), antes, `${caso}: ocultar no toca lo hecho`);

  // Se recuerda, en todo el camino y en los dos idiomas; no en otro camino.
  await page.reload();
  assert.ok(!(await casilla.isChecked()), `${caso}: se recuerda`);
  await page.goto(`${base}${pre ? "" : "/en"}/ejemplo/tramos/contar/`);
  assert.ok(!(await casilla.isChecked()), `${caso}: en el otro idioma`);
  await ir("otro/tramos/contar/");
  assert.ok(await casilla.isChecked(), `${caso}: otro camino, por su cuenta`);
  await ir("otro/tramos/leer/");
  assert.equal(await page.locator(".gufa-clases > li[value].disponible:visible").count(), 1, `${caso}: el tramo compartido se ve en el otro camino`);

  // Anterior y siguiente, la lista de la clase, y una oculta abierta con un enlace directo.
  await ir("ejemplo/tramos/contar/01/");
  assert.equal(await href(".gufa-pagina-vecinas [rel=next]"), r("ejemplo/tramos/contar/04/"), `${caso}: siguiente`);
  await enlaces("clase 1", [r("ejemplo/tramos/contar/03/")]);
  await ir("ejemplo/tramos/contar/04/");
  assert.equal(await href(".gufa-pagina-vecinas [rel=prev]"), r("ejemplo/tramos/contar/01/"), `${caso}: anterior`);
  await ir("ejemplo/tramos/contar/03/");
  assert.ok(await page.locator(".gufa-oculta").isVisible(), `${caso}: avisa que está oculta`);
  assert.ok(await page.locator(".gufa-pantalla").filter({ visible: true }).count() > 0, `${caso}: y se puede hacer`);
  assert.deepEqual([await href(".gufa-pagina-vecinas [rel=prev]"), await href(".gufa-pagina-vecinas [rel=next]")], [r("ejemplo/tramos/contar/01/"), r("ejemplo/tramos/contar/04/")], `${caso}: vecinas de una oculta`);
  assert.equal(await page.locator("#contenidos li.actual[data-clase]").getAttribute("data-clase"), "contar/03");
  assert.equal(await avance(), antes);

  // El camino: el resumen, por dónde seguir y lo terminado, con lo que se ve.
  await ir("ejemplo/");
  assert.match(await texto(".gufa-camino-resumen"), /\b2 (clases|classes)/, `${caso}: clases del camino`);
  assert.equal(await page.locator(".gufa-camino-tramo.siguiente").count(), 0, `${caso}: con todo lo visible hecho, no queda por dónde seguir`);
  assert.ok(await page.locator('[data-tramo="contar"] .gufa-camino-tramo-hecho').isHidden(), `${caso}: le falta una sin publicar, como en Mi avance`);
  assert.equal(await href("#seguir a"), r("ejemplo/tramos/contar/04/"), `${caso}: seguí donde quedaste, sin la oculta`);
  assert.equal(await page.locator(".gufa-camino-tramo details").count(), 0);
  assert.equal(await href('[data-tramo="contar"] a'), r("ejemplo/tramos/contar/"));
  await enlaces("camino", [r("ejemplo/tramos/contar/03/"), r("ejemplo/tramos/leer/01/")]);
  await poner(true);
  assert.match(await texto(".gufa-camino-resumen"), /\b4 (clases|classes)/);
  assert.equal(await page.locator(".gufa-camino-tramo.siguiente").count(), 0, `${caso}: solo quedan para profundizar: a la vista tampoco es lo siguiente`);
  assert.ok(await page.locator('[data-tramo="contar"] .gufa-camino-tramo-hecho').isHidden());
  assert.equal(await href("#seguir a"), r("ejemplo/tramos/contar/03/"));
  await poner(false);

  // Un tramo que queda vacío lo dice, y no ofrece nada que no esté.
  await ir("ejemplo/tramos/leer/");
  assert.ok(await page.locator(".gufa-oculta").isVisible(), `${caso}: el tramo vacío lo dice`);
  assert.equal(await page.locator(".gufa-clases > li[value].disponible:visible").count(), 0);
  assert.doesNotMatch(await texto(".cabecera"), /\b0\b/, `${caso}: sin contar cero`);
  assert.doesNotMatch(await texto(".cabecera"), /Empezar|Start/);
  await enlaces("tramo vacío", [r("ejemplo/tramos/leer/01/")]);
  await page.locator("[data-mostrar]").click();
  assert.ok(await casilla.isChecked(), `${caso}: el botón las muestra`);
  assert.ok(await casilla.evaluate((x) => x === document.activeElement), `${caso}: y el foco no se pierde`);
  assert.equal(await page.locator(".gufa-clases > li[value].disponible:visible").count(), 1);
  await poner(false);

  // El mapa, Mi avance y la portada.
  await ir("ejemplo/correlatividades/");
  assert.match(await page.locator("#materia-contar .estado-avance").getAttribute("title"), /\b2 .*\((de|of) 3 /, `${caso}: el mapa cuenta lo que se ve`);
  await ir("mi-avance/");
  const enAvance = (camino) => page.locator(`#carrera-${camino} .gufa-avance-lista li[data-id="contar"] [data-estado]`);
  await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
  const [uno, otro] = [await enAvance("ejemplo").textContent(), await enAvance("otro").textContent()];
  assert.match(uno, /\b2 (de|of) 2\b/, `${caso}: Mi avance, sin las ocultas: ${uno}`);
  assert.ok(await page.locator("#carrera-ejemplo [data-ocultas]").isVisible() && (await page.locator("#carrera-otro [data-ocultas]").isHidden()), `${caso}: lo dice solo donde corresponde`);
  assert.ok(!(await page.locator('#carrera-ejemplo .gufa-cuadro[data-id="contar"]').evaluate((x) => x.classList.contains("aprobada"))), `${caso}: ocultar no aprueba (${otro})`);
  assert.equal(await href("#avance-seguir"), r("ejemplo/tramos/contar/04/"), `${caso}: seguir, sin la oculta`);
  await ir("");
  assert.match(await texto("#camino-ejemplo"), /\b2 (clases|classes)/, `${caso}: portada`);
  assert.match(await texto("#camino-otro"), /\b4 (clases|classes)/);
  assert.equal(await avance(), antes, `${caso}: nada escribió avance`);
  await reglas({ page, ir, caso, avance, hecha, casilla, pasos: await pasosDe("niveles/tramos/mixto/01/") });
  await vueltas({ page, base, pre, ir, caso, casilla, contexto });
  assert.deepEqual(errores, [], caso);
  await contexto.close();

  // Sin JavaScript se ve todo, sin un control que no anda.
  const sin = await navegador.newContext({ javaScriptEnabled: false, viewport: { width: ancho, height: 800 } });
  const quieta = await sin.newPage();
  await quieta.goto(`${base}${pre}/ejemplo/tramos/contar/`);
  assert.ok(await quieta.locator(".gufa-filtro").isHidden(), `${caso}: sin JS, sin control`);
  assert.equal(await quieta.locator(".gufa-clases > li[value].disponible:visible").count(), 3);
  await sin.close();
  console.log(`ok ${caso} (mostrar para profundizar)`);
}

/** Qué aprueba y qué habilita, en la página del camino y en Mi avance: lo mismo en las dos, con las de profundizar a la vista y ocultas. */
async function reglas({ page, ir, caso, avance, hecha, casilla, pasos }) {
  const FECHA = "2026-02-01T10:00:00.000Z";
  const elegir = (camino, ocultar) => page.evaluate(([k, no]) => (no ? localStorage.setItem(k, "no") : localStorage.removeItem(k)), [`gufa-profundizar-${camino}`, ocultar]);
  /** El estado de cada tramo de un camino en Mi avance. Comprueba que «Terminado», en la página del camino, diga lo mismo. */
  const estados = async (camino, ocultar) => {
    await elegir(camino, ocultar);
    await ir(`${camino}/`);
    const terminados = await page.locator(".gufa-camino-tramo").evaluateAll((xs) => xs.filter((x) => x.querySelector(".gufa-camino-tramo-hecho").checkVisibility()).map((x) => x.dataset.tramo));
    await ir("mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const xs = Object.fromEntries(await page.locator(`#carrera-${camino} .gufa-cuadro[data-id]`).evaluateAll((as) => as.map((a) => [a.dataset.id, ["aprobada", "en-curso", "disponible", "sin-clases", "bloqueada"].find((e) => a.classList.contains(e))])));
    assert.deepEqual(terminados.sort(), Object.keys(xs).filter((id) => xs[id] === "aprobada").sort(), `${caso}: el camino ${camino} y Mi avance coinciden, ${ocultar ? "ocultas" : "a la vista"}`);
    return xs;
  };
  const esperar = async (que, esperado, camino = "niveles") => {
    // Abrir el camino o Mi avance puede guardar que un tramo está aprobado (docs/evaluacion.md y docs/formato.md), una vez: lo
    // demás no cambia nunca.
    const sinMarcas = (x) => JSON.parse(x).filter(([k]) => !/\/(evaluacion:aprobada|terminado)$/.test(k));
    const antes = await avance();
    let abierto;
    for (const ocultar of [false, true, false]) {
      const xs = await estados(camino, ocultar);
      abierto ??= await avance();
      for (const [id, estado] of Object.entries(esperado)) assert.equal(xs[id], estado, `${caso}: ${que}, ${id}, ${ocultar ? "ocultas" : "a la vista"}`);
    }
    assert.deepEqual(sinMarcas(abierto), sinMarcas(antes), `${caso}: ${que}: abrir las páginas no toca lo guardado`);
    assert.equal(await avance(), abierto, `${caso}: ${que}: prender y apagar no toca lo guardado`);
  };
  // Lo opcional no frena, y no se aprueba por no tener nada que contar. Lo mixto frena hasta terminar lo que cuenta.
  await esperar("sin empezar", { opcional: "disponible", "sigue-opcional": "disponible", examen: "disponible", "sigue-examen": "disponible", mixto: "disponible", "sigue-mixto": "bloqueada", profundo: "bloqueada", "sigue-profundo": "bloqueada", "sigue-cadena": "bloqueada" });
  await hecha("niveles", "opcional/01", pasos, FECHA);
  await hecha("niveles", "examen/01", pasos, FECHA);
  await hecha("niveles", "mixto/01", pasos, FECHA);
  await hecha("niveles", "mixto/02", pasos, FECHA);
  await esperar("a medias", { opcional: "en-curso", "sigue-opcional": "disponible", examen: "en-curso", "sigue-examen": "disponible", mixto: "en-curso", "sigue-mixto": "bloqueada", "sigue-profundo": "bloqueada", "sigue-cadena": "bloqueada" });
  // Clases publicadas terminadas y tramo sin aprobar: el camino dice qué falta.
  const senales = async (camino) => { await ir(`${camino}/`); return Object.fromEntries(await page.locator(".gufa-camino-tramo-al-dia").evaluateAll((xs) => xs.filter((x) => x.checkVisibility()).map((x) => [x.closest("[data-tramo]").dataset.tramo, x.textContent]))); };
  const en = caso.includes(" en ");
  const terminadas = en ? "Classes finished · assessment pending" : "Clases terminadas · falta la evaluación";
  assert.deepEqual(await senales("niveles"), { examen: terminadas }, `${caso}: falta la evaluación`);
  // Si el tramo mezcla niveles y queda alguna para profundizar, dice que lo terminado es lo esencial, se vean o no.
  const esenciales = en ? "Essential classes finished · assessment pending" : "Clases esenciales terminadas · falta la evaluación";
  const parcial = en ? "Up to date with what’s published · assessment pending" : "Al día con lo publicado · falta la evaluación";
  const senalesIguales = async (esperadas, que) => {
    for (const ocultar of [false, true]) {
      await elegir("niveles", ocultar);
      assert.deepEqual(await senales("niveles"), esperadas, `${caso}: ${que}, ${ocultar ? "ocultas" : "a la vista"}`);
    }
  };
  for (const id of ["mixto-examen/01", "parcial/02", "sin-nivel/01"]) await hecha("niveles", id, pasos, FECHA);
  await senalesIguales({ examen: terminadas, parcial }, "falta una clase que cuenta");
  for (const id of ["mixto-examen/03", "sin-nivel/02"]) await hecha("niveles", id, pasos, FECHA);
  await senalesIguales({ examen: terminadas, "mixto-examen": esenciales, parcial, "sin-nivel": terminadas }, "queda una para profundizar");
  await hecha("niveles", "mixto-examen/02", pasos, FECHA);
  await senalesIguales({ examen: terminadas, "mixto-examen": terminadas, parcial, "sin-nivel": terminadas }, "no queda ninguna");
  // «Seguí por acá» marca lo mismo con las de profundizar a la vista y ocultas, y nunca un tramo al que solo le quedan esas.
  const sigue = async (esperado, que) => {
    for (const ocultar of [false, true]) {
      await elegir("niveles", ocultar);
      await ir("niveles/");
      assert.deepEqual(await page.locator(".gufa-camino-tramo.siguiente, .gufa-camino-tramo[aria-current]").evaluateAll((xs) => xs.filter((x) => x.querySelector(".gufa-seguir-aca").checkVisibility()).map((x) => x.dataset.tramo)), esperado, `${caso}: ${que}, ${ocultar ? "ocultas" : "a la vista"}`);
    }
  };
  await page.evaluate(() => localStorage.setItem("copia-prueba", JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:niveles:")))));
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("gufa:niveles:")) localStorage.removeItem(k); });
  await sigue(["mixto"], "sin avance: los dos primeros son todo para profundizar");
  // La clase por la que se propone empezar tampoco cambia: en el camino, el tramo, la portada y Mi avance, la primera que no es para profundizar.
  const todo = await page.evaluate(() => { const x = JSON.stringify(Object.entries(localStorage)); localStorage.clear(); return x; });
  for (const ocultar of [false, true]) {
    for (const camino of ["niveles", "ejemplo", "otro"]) await elegir(camino, ocultar);
    const empieza = async (ruta, sel) => { await ir(ruta); if (ruta === "mi-avance/") await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando")); return (await page.locator(sel).evaluateAll((as) => as.filter((a) => a.checkVisibility()).map((a) => a.pathname.replace(/^\/en/, "")))).join(); };
    const donde = {
      camino: await empieza("niveles/", ".acciones .btn"),
      tramo: await empieza("niveles/tramos/parcial/", ".gufa-clases a[data-inicio]"),
      destacada: await empieza("niveles/tramos/parcial/", ".gufa-clases .num.sol + .fila-cuerpo a[data-inicio]"),
      portada: await empieza("", "#camino-niveles a[data-inicio]"),
      avance: await empieza("mi-avance/", "#avance-seguir"),
    };
    const parcial02 = "/niveles/tramos/parcial/02/", mixto = "/niveles/tramos/mixto/01/";
    assert.deepEqual(donde, { camino: mixto, tramo: parcial02, destacada: parcial02, portada: mixto, avance: "/ejemplo/tramos/contar/01/" }, `${caso}: por dónde empezar, ${ocultar ? "ocultas" : "a la vista"}`);
  }
  await page.evaluate((x) => { localStorage.clear(); for (const [k, v] of JSON.parse(x)) localStorage.setItem(k, v); }, todo);
  const comunes = ["mixto/01", "mixto/03", "sigue-opcional/01", "sigue-examen/01", "sigue-mixto/01", "sigue-profundo/01", "sigue-cadena/01"];
  for (const id of comunes) await hecha("niveles", id, pasos, FECHA);
  await sigue(["mixto-examen"], "le quedan esenciales");
  for (const id of ["mixto-examen/01", "mixto-examen/03"]) await hecha("niveles", id, pasos, FECHA);
  await sigue(["parcial"], "a mixto-examen solo le queda una para profundizar");
  for (const id of ["parcial/02", "sin-nivel/01", "sin-nivel/02"]) await hecha("niveles", id, pasos, FECHA);
  await sigue([], "sin esenciales pendientes");
  await senalesIguales({ "mixto-examen": esenciales, parcial, "sin-nivel": terminadas }, "los avisos siguen");
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith("gufa:niveles:")) localStorage.removeItem(k);
    for (const [k, v] of JSON.parse(localStorage.getItem("copia-prueba"))) localStorage.setItem(k, v);
    localStorage.removeItem("copia-prueba");
  });
  for (const ocultar of [true, false]) {
    await elegir("ejemplo", ocultar);
    assert.deepEqual(await senales("ejemplo"), { contar: en ? "Up to date with what’s published" : "Al día con lo publicado" }, `${caso}: al día con lo publicado`);
  }
  await hecha("niveles", "opcional/02", pasos, FECHA);
  await page.evaluate((fecha) => {
    localStorage.setItem("gufa:niveles:examen/evaluacion", JSON.stringify({ intentos: [{ fecha, puntaje: 4, total: 4, aprueba: 3, aprobado: true }] }));
    localStorage.removeItem("gufa:niveles:mixto/02");
  }, FECHA);
  await hecha("niveles", "mixto/03", pasos, FECHA);
  await esperar("terminados", { opcional: "aprobada", "sigue-opcional": "disponible", examen: "aprobada", "sigue-examen": "disponible", mixto: "aprobada", "sigue-mixto": "disponible", profundo: "disponible", "sigue-profundo": "disponible", "sigue-cadena": "disponible" });
  // Un tramo común, con una elección en cada camino: se ve distinto y vale lo mismo.
  await elegir("ejemplo", true);
  await elegir("otro", false);
  for (const [camino, seVe] of [["ejemplo", false], ["otro", true]]) {
    await ir(`${camino}/tramos/leer/`);
    assert.deepEqual([await casilla.isChecked(), await page.locator(".gufa-clases > li[value].disponible").isVisible()], [seVe, seVe], `${caso}: el común en ${camino}`);
  }
  await ir("mi-avance/");
  await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
  const comun = await page.locator('.gufa-cuadro[data-id="leer"]').evaluateAll((xs) => xs.map((x) => ["aprobada", "en-curso", "disponible"].find((e) => x.classList.contains(e))));
  assert.deepEqual(comun, ["disponible", "disponible"], `${caso}: el mismo estado en los dos caminos`);
  // La prueba no depende de lo que se ve: las mismas preguntas, solo de las clases que cuentan, y en cada intento todas esas clases.
  const pruebas = [];
  for (const ocultar of [true, false]) {
    await elegir("niveles", ocultar);
    for (const [tramo, clases] of [["mixto-examen", ["1", "3"]], ["parcial", ["2"]], ["sin-nivel", ["1", "2"]], ["examen", ["1"]]]) {
      await ir(`niveles/tramos/${tramo}/evaluacion/?completa`); // a parcial le falta publicar una clase
      await page.waitForFunction(() => document.querySelector(".gufa-vf-afirmacion:not([hidden])"));
      const { banco, intento } = await page.evaluate(() => {
        const de = (sel) => [...document.querySelectorAll(sel)].map((li) => ({ id: li.dataset.id, clase: li.dataset.clase, criterio: li.dataset.criterio }));
        return { banco: de(".gufa-vf-afirmacion").sort((a, b) => a.id.localeCompare(b.id)), intento: de(".gufa-vf-afirmacion:not([hidden])") };
      });
      assert.deepEqual([...new Set(banco.map((q) => q.clase))].sort(), clases, `${caso}: ${tramo} pregunta solo por lo que cuenta`);
      assert.equal(intento.length, 4, `${caso}: ${tramo}, dos de cada criterio`);
      for (const criterio of new Set(banco.map((q) => q.criterio))) assert.deepEqual(intento.filter((q) => q.criterio === criterio).map((q) => q.clase).sort(), clases.length > 1 ? clases : [clases[0], clases[0]], `${caso}: ${tramo}, el intento trae todas sus clases`);
      pruebas.push([ocultar, tramo, banco]);
    }
  }
  assert.deepEqual(pruebas.filter(([o]) => o).map(([, ...x]) => x), pruebas.filter(([o]) => !o).map(([, ...x]) => x), `${caso}: la misma prueba con las clases ocultas o a la vista`);
  // Un tramo sin clases en su plan no dice que tenga clases ocultas.
  await ir("niveles/tramos/vacio/");
  assert.doesNotMatch(await page.locator("main").innerText(), /ocultas|hidden/, `${caso}: tramo sin clases`);
}

/** La casilla y la página dicen lo mismo al volver atrás y al cambiarla en otra pestaña. */
async function vueltas({ page, base, pre, ir, caso, casilla, contexto }) {
  const aLaVista = () => page.locator(".gufa-clases > li[value].disponible:visible").count();
  await page.evaluate(() => localStorage.removeItem("gufa-profundizar-ejemplo"));
  for (const mostrar of [false, true]) {
    await ir("ejemplo/tramos/contar/");
    await casilla.setChecked(mostrar);
    await ir("ejemplo/");
    await casilla.setChecked(!mostrar);
    await page.goBack();
    await page.waitForFunction((n) => [...document.querySelectorAll(".gufa-clases > li[value].disponible")].filter((x) => x.checkVisibility()).length === n, mostrar ? 2 : 3);
    assert.equal(await casilla.isChecked(), !mostrar, `${caso}: al volver atrás, la casilla dice lo que se ve`);
  }
  const otra = await contexto.newPage();
  await otra.goto(`${base}${pre}/ejemplo/tramos/contar/01/`);
  const siguiente = otra.locator(".gufa-pagina-vecinas [rel=next]").filter({ visible: true });
  for (const [mostrar, n] of [[true, "03"], [false, "04"]]) {
    await casilla.setChecked(mostrar);
    await otra.waitForFunction((si) => (document.documentElement.dataset.profundizar !== "no") === si, mostrar);
    assert.match(await siguiente.getAttribute("href"), new RegExp(`/${n}/$`), `${caso}: en otra pestaña`);
  }
  await otra.close();
  assert.equal(await aLaVista(), 2);
}
