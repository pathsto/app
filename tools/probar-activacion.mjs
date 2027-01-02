// Prueba en Chromium y WebKit que prender y apagar los niveles de un camino (docs/formato.md) no quite ni regale nada. Dos caminos
// ficticios usan el mismo tramo común, sin evaluación, con dos clases esenciales y una para profundizar. El sitio se arma dos
// veces, con los niveles de «prendido» prendidos y apagados, y las dos versiones se sirven en la misma dirección, así el
// navegador conserva lo guardado como si se hubiera vuelto a publicar. «apagado» no los prende nunca.
// Después, el tramo común cambia: la clase para profundizar pasa a esencial, se suman otras, una evaluación o varias cosas. El tramo
// sigue aprobado y se avisa qué cambió, con los niveles prendidos y apagados. La evaluación no se da por hecha. Y con el cambio anotado
// en tramos-terminados.json, lo recupera quien lo terminó antes sin que quedara guardado. Lo guardado por una pestaña vieja se conserva.
// Y un tramo con la evaluación de solo algunas clases, aprobado con los niveles prendidos, sigue aprobado al apagarlos, aunque vuelva a pedir
// la clase que era para profundizar. Con esa evaluación aprobada, Mi avance dice por separado el estado del tramo, la evaluación y las clases
// terminadas (site/src/lib/estado-tramo.ts), también al prender y al apagar. Cada intento guarda qué midió (docs/evaluacion.md), y el que no lo dice queda sin dato.
// Y quien cumplió entre dos dispositivos y los juntó después de que se apagaron lo recupera, si todo es de antes (tools/fixtures/reversion.mjs).
// Además, un camino con un tramo optativo y otro recomendado (con_niveles): no frenan a nadie, tampoco por medio de otro, y el proyecto
// final no los pide (tools/fixtures/optativos.mjs). Apagado, el sitio es igual con el campo y sin él.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan.
// Uso: node tools/probar-activacion.mjs [carpeta con las versiones ya armadas] [motor]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { extraer, huellaJson } from "./idiomas.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { escribirRegistro, probarReversion } from "./fixtures/reversion.mjs";
import { caminoConOptativos, probarOptativos } from "./fixtures/optativos.mjs";

const tools = import.meta.dirname;
const [armados, soloMotor] = process.argv.slice(2);
const leerJson = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const editar = (ruta, fn) => { const x = leerJson(ruta); fn(x); writeFileSync(ruta, JSON.stringify(x, null, 2)); };

/** El párrafo que va debajo del objetivo del tramo común, solo con los niveles prendidos. */
const OBJETIVO = { es: "Con las clases esenciales: leer un aviso y decir qué dice (texto ficticio).", en: "With the essential classes: read a notice and say what it says (made-up text)." };

/** Los niveles del tramo común en cada versión del sitio. Una clase con «sin publicar» está en el plan y no tiene carpeta. */
const E = "esencial", P = "profundizar", ANTES = [E, E, P];
/** Una evaluación de la 1 y la 2, con el segundo criterio en su segunda revisión, en la lista y en la prueba. */
const { verdadero_falso: PRUEBA } = leerJson(join(tools, "ejemplo-base/materias/leer/materia.json")).evaluacion;
const PARCIAL = { clases: [1, 2], lista_revisiones: { 2: 2 }, verdadero_falso: { ...PRUEBA, criterios: PRUEBA.criterios.map((c, i) => (i ? { ...c, revision: 2 } : c)) } };
const VERSIONES = {
  con: { comun: ANTES, prendido: true },
  sin: { comun: ANTES },
  // Como «sin», pero sin objetivo_con_niveles: con los niveles apagados, todos sus archivos tienen que ser iguales.
  "sin-objetivo": { comun: ANTES, objetivo: false },
  "existente-con": { comun: [E, E, E], prendido: true },
  "existente-sin": { comun: [E, E, E] },
  // La 4 es esencial, la 5 es para profundizar y la 6, esencial, no está publicada.
  "nueva-con": { comun: [E, E, P, E, P, `${E} sin publicar`], prendido: true },
  "nueva-sin": { comun: [E, E, P, E, P, `${E} sin publicar`] },
  "mezcla-con": { comun: [E, E, E, E], prendido: true },
  // Se suma una evaluación: del tramo entero, junto con una clase, o solo de la 1 y la 2, también con una clase.
  "evaluacion-con": { comun: ANTES, prendido: true, evaluacion: {} },
  "evaluacion-sin": { comun: ANTES, evaluacion: {} },
  "evaluacion-clase-con": { comun: [E, E, P, E], prendido: true, evaluacion: {} },
  "evaluacion-algunas-con": { comun: [E, E, P, E], prendido: true, evaluacion: { clases: [1, 2] } },
  "parcial-con": { comun: [E, E, P, E, `${P} sin publicar`], prendido: true, evaluacion: PARCIAL },
  "parcial-sin": { comun: [E, E, P, E, `${P} sin publicar`], evaluacion: PARCIAL },
  // Los mismos sin niveles, con el apagado anotado en reversiones.json.
  revertida: { comun: ANTES, revertida: "sinEvaluacion" },
  "parcial-revertida": { comun: [E, E, P, E, `${P} sin publicar`], evaluacion: PARCIAL, revertida: "parcial" },
  // Con la evaluación de la 1 y la 2, las demás clases todas publicadas, y la esencial sin publicar.
  "publicadas-con": { comun: [E, E, P, E], prendido: true, evaluacion: PARCIAL },
  "publicadas-sin": { comun: [E, E, P, E], evaluacion: PARCIAL },
  "ninguna-con": { comun: [E, E, P, `${E} sin publicar`], prendido: true, evaluacion: PARCIAL },
  "ninguna-sin": { comun: [E, E, `${E} sin publicar`, `${E} sin publicar`], evaluacion: PARCIAL },
  // Como «evaluacion-clase-con», con el cambio anotado en tramos-terminados.json.
  "registrada-con": { comun: [E, E, P, E], prendido: true, evaluacion: {}, registrada: "varias" },
  // Antes pedía una sola clase.
  "registrada-una-con": { comun: [E, E], prendido: true, registrada: "una" },
};
/** Cuándo se armó el sitio con ese cambio, y lo que pedía «comun» en «prendido» hasta entonces. */
const CAMBIO = "2026-12-22T15:00:00.000Z", PASOS = leerJson(join(tools, "ejemplo-base/materias/leer/clases/01-leer-un-aviso/clase.json")).pasos.map((p) => p.id);
const registro = (antes, despues) => ({ "prendido/comun": [{ desde: "2026-12-01T15:00:00.000Z", armado: CAMBIO, ...antes, despues, repo: "ejemplo/base", de: "a".repeat(40), a: "b".repeat(40) }] });
const REGISTROS = {
  una: registro({ clases: { 1: PASOS }, programa: [1] }, { clases: { 1: PASOS, 2: PASOS }, programa: [1, 2] }),
  varias: registro({ clases: { 1: PASOS, 2: PASOS }, programa: [1, 2, 3] }, { clases: { 1: PASOS, 2: PASOS, 4: PASOS }, programa: [1, 2, 3, 4], evaluacion: true }),
};

/** Los dos caminos y su base. En los dos, «sigue» pide «comun»; «alterna» lo pide solo con los niveles apagados. */
function contenido(dir, comun, evaluacion, objetivo = true) {
  const base = join(dir, "base"), clase = join(tools, "ejemplo-base/materias/leer/clases/01-leer-un-aviso");
  cpSync(join(tools, "ejemplo-base"), base, { recursive: true });
  const deEjemplo = join(tools, "ejemplo-base/materias/leer");
  const crear = (tramo, id, niveles, evaluacion) => {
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
    if (evaluacion) {
      cpSync(join(deEjemplo, "evaluacion"), join(tramo, "evaluacion"), { recursive: true });
      // La prueba pregunta por todas las clases esenciales publicadas que cubre: un criterio, por la 1 y el otro, por las demás.
      const otras = clases.filter((c) => c.numero > 1 && c.carpeta && c.nivel !== "profundizar" && (evaluacion.clases?.includes(c.numero) ?? true)).map((c) => c.numero);
      editar(join(tramo, "evaluacion/verdadero-falso.json"), (b) => b.preguntas.filter((q) => q.id.startsWith("vf-ver-")).forEach((q, i) => { q.clase = otras[i % otras.length]; }));
    }
    const datos = { id, titulo: `Tramo ${id} (ficticio)`, version: "0.1.0", objetivo: "Probar los niveles.", niveles: niveles[0] ? "marcados" : "sin-cambios", ...(evaluacion ? { evaluacion: { ...leerJson(join(deEjemplo, "materia.json")).evaluacion, ...evaluacion } } : {}), ...(objetivo && niveles[0] ? { objetivo_con_niveles: OBJETIVO.es } : {}), clases };
    writeFileSync(join(tramo, "tramo.json"), JSON.stringify(datos));
    writeFileSync(join(tramo, "tramo.en.json"), JSON.stringify({ original: huellaJson("materia", datos), ...extraer("materia", datos), ...(datos.objetivo_con_niveles ? { objetivo_con_niveles: OBJETIVO.en } : {}) }));
  };
  rmSync(join(base, "materias"), { recursive: true });
  crear(join(base, "tramos/comun"), "comun", comun, evaluacion);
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
    for (const [cual, { comun, prendido, evaluacion, objetivo, registrada, revertida }] of Object.entries(VERSIONES)) {
      const { base, caminos } = contenido(join(tmp, "contenido", cual), comun, evaluacion, objetivo);
      const env = { ...process.env, CAMINOS: caminos.join(), BASES: base, CAPSULAS: "", ATAJOS: "", NIVELES_DE_PRUEBA: prendido ? caminos[0] : "", PROGRAMAS_HISTORICOS: join(dir, "programas.json"), TRAMOS_TERMINADOS: join(dir, "terminados.json"), REVERSIONES: escribirRegistro(join(dir, "registros", cual), revertida, PASOS) };
      writeFileSync(env.TRAMOS_TERMINADOS, JSON.stringify(REGISTROS[registrada] ?? {}));
      // La evaluación de solo algunas clases, como si ya estuviera publicada: sin eso, pediría su mapa de versiones.
      writeFileSync(env.PROGRAMAS_HISTORICOS, JSON.stringify(evaluacion?.clases ? { publicadas: { "comunes-ficticias/comun": evaluacion.clases } } : {}));
      for (const v of ["CARRERAS", "CONTENT_DIR"]) delete env[v];
      execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", join(tmp, cual)], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
    }
  }
  // El camino con un tramo optativo y uno recomendado: prendido, apagado, y apagado sin el campo, que tiene que ser igual.
  if (tmp) for (const [cual, prendido, declara] of [["opciones-con", true, true], ["opciones-sin", false, true], ["opciones-sin-campo", false, false]]) {
    const camino = caminoConOptativos(join(tmp, "contenido", cual, "camino"), declara), env = { ...process.env, CAMINOS: camino, BASES: join(tools, "ejemplo-base"), CAPSULAS: "", ATAJOS: "", NIVELES_DE_PRUEBA: prendido ? camino : "" };
    for (const v of ["CARRERAS", "CONTENT_DIR"]) delete env[v];
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", join(tmp, cual)], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  }
  // version.json registra la hora de cada armado.
  const huellas = (v) => Object.fromEntries(readdirSync(join(dir, v), { recursive: true }).map(String).filter((f) => f !== "version.json" && statSync(join(dir, v, f)).isFile()).sort().map((f) => [f, createHash("sha256").update(readFileSync(join(dir, v, f))).digest("hex")]));
  assert.deepEqual(huellas("sin"), huellas("sin-objetivo"), "apagado, objetivo_con_niveles no cambia ningún archivo");
  assert.deepEqual(huellas("opciones-sin"), huellas("opciones-sin-campo"), "apagado, con_niveles no cambia ningún archivo");
  console.log("ok apagado, con objetivo_con_niveles y con_niveles o sin ellos, los mismos archivos");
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
  const MARCA = "gufa:prendido:comun/terminado", AMBITO = leerAmbito(), EVALUACION = `gufa:${AMBITO}:comun/evaluacion`;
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
  /** Deja la página de la clase 2, entrando por el otro camino, a un paso de terminar lo que pide «comun». */
  const pasosDe = async (page) => {
    await ir(page, "");
    await pasos(page, "01");
    await pasos(page, "02", 1);
    await ir(page, "apagado/tramos/comun/02/");
  };
  const completar = async (page) => {
    const ultimo = page.locator(".gufa-paso.actual"), area = ultimo.locator("textarea.gufa-texto");
    if (await area.count()) await area.fill("Respuesta de prueba, larga como la que pide la entrega. ".repeat(12));
    const boton = ultimo.locator("[data-accion=entregar], [data-accion=completar]");
    if (await boton.count()) await boton.first().click();
    // Una lectura o un recurso no llevan botón: se completan al llegar a ellos.
    else await ultimo.evaluate((el) => el.scrollIntoView({ block: "center" }));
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
   * cuadrado y en el camino, y con cada cosa y su enlace en la lista de Mi avance. corto: null si no avisa nada. evaluacion: si se
   * sumó una y no la pasó. otro: cómo están «comun» y «sigue» en el otro camino, que no gana nada.
   */
  const cambio = async (page, cual, corto, clases = [], { evaluacion = false, otro = ["en-curso", "bloqueada"] } = {}) => {
    await version(page, cual);
    const antes = await guardado(page);
    await ir(page, "mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const cuadro = (camino, id) => page.locator(`#carrera-${camino} .gufa-cuadro[data-id="${id}"]`);
    const estados = [["prendido", "comun"], ["prendido", "sigue"], ["apagado", "comun"], ["apagado", "sigue"]];
    const clase = async ([camino, id]) => (await cuadro(camino, id).getAttribute("class")).split(" ").find((x) => ["aprobada", "en-curso", "disponible", "bloqueada"].includes(x));
    assert.deepEqual(await Promise.all(estados.map(clase)), ["aprobada", "disponible", ...otro], `${caso}: ${cual}: sigue aprobado y habilita, solo en ese camino`);
    const etiqueta = await cuadro("prendido", "comun").getAttribute("aria-label");
    const lista = page.locator('#carrera-prendido .gufa-avance-lista li[data-id="comun"] [data-estado]'), largo = await lista.textContent();
    if (corto) assert.ok(etiqueta.endsWith(` 1. ${corto}.`), `${caso}: ${cual}: ${etiqueta}`);
    for (const texto of corto ? [largo] : [largo, etiqueta]) assert.equal((en ? /still counts as passed|your pass doesn’t change/ : /[Tt]u aprobado no cambia/).test(texto), !!corto, `${caso}: ${cual}: ${texto}`);
    const enlaces = await lista.locator("a").evaluateAll((as) => as.map((a) => [a.pathname, a.textContent]));
    assert.deepEqual(enlaces.map(([ruta]) => ruta), [...clases.map((n) => `0${n}`), ...(evaluacion ? ["evaluarte"] : [])].map((x) => `${pre}/prendido/tramos/comun/${x}/`), `${caso}: ${cual}: enlaza cada cosa`);
    for (const [i, [ruta, texto]] of enlaces.entries()) {
      assert.ok(texto.includes(i < clases.length ? `Clase ${clases[i]} de comun (ficticia)` : en ? "An assessment" : "una evaluación"), texto);
      assert.equal(await page.evaluate(async (ruta) => (await fetch(ruta)).status, ruta), 200, ruta);
    }
    await page.locator("#carrera-prendido .gufa-avance-lista").evaluate((x) => { x.open = true; });
    assert.ok(await page.locator("#carrera-prendido").evaluate((x) => x.scrollWidth <= x.clientWidth && x.getBoundingClientRect().right <= innerWidth), `${caso}: ${cual}: el camino se desborda en Mi avance`);
    await ir(page, "prendido/");
    const senal = page.locator('[data-tramo="comun"] .gufa-camino-tramo-hecho');
    assert.equal(await senal.textContent(), corto ?? (en ? "Passed" : "Aprobado"), `${caso}: ${cual}: el camino`);
    assert.ok(await senal.isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: ${cual}: el camino se desborda`);
    assert.deepEqual(await guardado(page), antes, `${caso}: ${cual}: mirar no cambia nada`);
  };
  /** Lo que dice arriba Evaluarte: en «prendido», que la evaluación es opcional; en el otro camino, lo que falta. */
  const evaluarte = async (page, que) => {
    for (const camino of ["prendido", "apagado"]) {
      await ir(page, `${camino}/tramos/comun/evaluarte/`);
      const caja = page.locator("#evaluarte-estado"), aprobado = camino === "prendido" && que === "opcional";
      await caja.waitFor({ state: "visible" });
      const dice = await caja.textContent(), opcional = en ? "You already passed this stage in this path by finishing its classes. This assessment is optional for you." : "Ya aprobaste este tramo en este camino, por terminar sus clases. Esta evaluación es opcional para vos.";
      assert.deepEqual([dice === opcional, await caja.evaluate((x) => x.classList.contains("ok")), await caja.evaluate((x) => x.previousElementSibling.id === "regla-titulo")], Array(3).fill(aprobado), `${caso}: Evaluarte en ${camino}: ${dice}`);
      assert.equal(await page.locator("#regla-intro").textContent(), aprobado ? (en ? "To pass it, you need all of this:" : "Para aprobarla, tenés que cumplir todo esto:") : en ? "You need all of this:" : "Tenés que cumplir todo esto:", `${caso}: Evaluarte en ${camino}, lo que pide`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: Evaluarte se desborda`);
    }
  };
  /** Corrige la prueba del tramo: todo «No sé» (no aprueba) o todo bien. */
  const rendir = async (page, bien) => {
    await ir(page, "prendido/tramos/comun/evaluacion/?completa");
    await page.locator("#vf.listo").waitFor();
    for (const li of await page.locator(".gufa-vf-afirmacion:visible").all()) await li.locator(`input[value="${bien ? await li.getAttribute("data-correcta") : 2}"]`).check();
    await page.locator("#vf-corregir").click();
    await page.locator("#vf-resultado").waitFor({ state: "visible" });
  };
  const AVISOS = en
    ? { existente: "Passed\u00a0· 1 class is now essential", nueva: "Passed\u00a0· 1 new class was added", mezcla: "Passed\u00a0· 2 more classes are now essential", evaluacion: "Passed\u00a0· An assessment was added", cambios: "Passed\u00a0· The stage has changed" }
    : { existente: "Aprobado\u00a0· 1 clase pasó a ser esencial", nueva: "Aprobado\u00a0· Se sumó 1 clase nueva", mezcla: "Aprobado\u00a0· Ahora hay 2 clases esenciales más", evaluacion: "Aprobado\u00a0· Se sumó una evaluación", cambios: "Aprobado\u00a0· Hay cambios en el tramo" };
  const CON = { evaluacion: true };
  const tramos = (comun, sigue, alterna) => ({ comun, sigue, alterna });
  const mes = new Intl.DateTimeFormat(en ? "en" : "es", { dateStyle: "long" });

  // Sin nada hecho, prender o apagar el filtro no aprueba ni guarda nada.
  const A = await abrir();
  // El segundo párrafo del objetivo: solo en el camino prendido, y con el filtro en cualquiera de las dos posiciones.
  const parrafos = () => A.locator(".cabecera p.bajada").evaluateAll((xs) => xs.filter((x) => x.checkVisibility()).map((x) => x.textContent));
  const descripcion = () => A.locator('meta[name="description"]').getAttribute("content");
  for (const [cual, camino, hay] of [["con", "prendido", true], ["con", "apagado", false], ["sin", "prendido", false]]) {
    await version(A, cual);
    await ir(A, `${camino}/tramos/comun/`);
    const filtro = A.locator("[data-mostrar-profundizar]");
    for (const si of hay ? [true, false, true] : [null]) {
      if (si !== null) await filtro.setChecked(si);
      assert.deepEqual(await parrafos(), ["Probar los niveles.", ...(hay ? [OBJETIVO[en ? "en" : "es"]] : [])], `${caso}: el objetivo en ${camino}, ${cual}`);
    }
    assert.equal(await descripcion(), "Probar los niveles.", `${caso}: la descripción para buscadores no cambia`);
    assert.ok(await A.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: el tramo se desborda`);
  }
  await version(A, "con");
  await ir(A, "prendido/tramos/comun/");
  for (const si of [false, true]) await A.locator("[data-mostrar-profundizar]").setChecked(si);
  await estado(A, "sin empezar", { prendido: tramos("disponible", "bloqueada", "disponible"), apagado: tramos("disponible", "bloqueada", "bloqueada") }, true);
  assert.deepEqual(Object.keys(await guardado(A)).filter((k) => k.endsWith("/terminado")), [], `${caso}: nada que guardar`);

  // Termina la última esencial en la página de la clase, entrando por el otro camino. Queda guardado ahí mismo.
  await pasosDe(A);
  assert.equal(await marca(A), null, `${caso}: todavía le falta un paso`);
  await completar(A);
  await A.waitForFunction((k) => localStorage.getItem(k) !== null, MARCA);
  const alTerminar = await marca(A);
  assert.deepEqual(alTerminar.marcas.map(({ fecha: _, ...m }) => m), [{ clases: [1, 2], programa: [1, 2, 3] }], `${caso}: qué guarda`);
  assert.deepEqual(Object.keys(await guardado(A)).filter((k) => k.endsWith("/terminado")), [MARCA], `${caso}: solo del camino prendido`);

  // Se apagan antes de volver a entrar a Mi avance: sigue aprobado y habilita, solo en ese camino.
  // La confirmación asíncrona de planes.json también escribe en la marca de la clase.
  await A.waitForFunction((k) => JSON.parse(localStorage.getItem(k) ?? "{}").marcas?.some((m) => m.vigente), `gufa:${AMBITO}:comun/02/terminada`);
  const antes = await guardado(A);
  await version(A, "sin");
  const APAGADO = { prendido: tramos("aprobada", "disponible", "disponible"), apagado: tramos("en-curso", "bloqueada", "bloqueada") };
  const dice = await estado(A, "apagado", APAGADO, false);
  assert.ok(dice.includes(mes.format(new Date(alTerminar.marcas[0].fecha))) && (en ? /you finished the classes that earned your pass/ : /terminaste las clases con las que quedó aprobado/).test(dice), `${caso}: ${dice}`);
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

  // Se suma una evaluación: sigue aprobado, avisa que es opcional y no la da por hecha.
  const D = await abrir();
  await ir(D, "mi-avance/");
  await D.evaluate((datos) => { for (const [k, v] of Object.entries(datos)) localStorage.setItem(k, v); }, antes);
  await cambio(D, "evaluacion-con", AVISOS.evaluacion, [], CON);
  await evaluarte(D, "opcional");
  await cambio(D, "evaluacion-sin", AVISOS.evaluacion, [], CON);
  await evaluarte(D, "opcional");
  await cambio(D, "evaluacion-clase-con", AVISOS.cambios, [4], CON);
  await cambio(D, "evaluacion-algunas-con", AVISOS.cambios, [4], CON);
  await evaluarte(D, "opcional");
  assert.deepEqual(Object.keys(await guardado(D)).filter((k) => k.includes("/evaluacion")), [], `${caso}: ninguna evaluación hecha`);
  // La hace y no la pasa: conserva el aprobado y el aviso.
  await rendir(D, false);
  await cambio(D, "evaluacion-con", AVISOS.evaluacion, [], CON);
  await evaluarte(D, "opcional");
  assert.equal((await guardado(D))[`${EVALUACION}:aprobada`], undefined, `${caso}: no la pasó`);
  // La pasa: sale el aviso. Si queda una clase nueva, vuelve al de las clases.
  await ir(D, "prendido/tramos/comun/evaluarte/");
  await D.evaluate((k) => {
    const { criterios, pares: [{ caso, variante }] } = JSON.parse(document.querySelector("[data-evaluacion-datos]").textContent).regla;
    const casillas = Object.fromEntries(criterios.flatMap((c) => c.logrado).map((n) => [n, "porque sí"]));
    localStorage.setItem(k, JSON.stringify({ intentos: [caso, variante].map((c, i) => ({ id: `intento-${c}`, caso: c, fecha: new Date(Date.now() - (5 - i * 2) * 86_400_000).toISOString(), casillas, confianza: [], cubre: "todo" })) }));
  }, `${EVALUACION}:intentos`);
  await rendir(D, true);
  assert.ok((await guardado(D))[`${EVALUACION}:aprobada`], `${caso}: la pasó`);
  await cambio(D, "evaluacion-con", null, [], { otro: ["aprobada", "disponible"] });
  assert.match(await D.locator('[data-tramo="comun"] .gufa-camino-tramo-hecho').textContent(), en ? /^Passed$/ : /^Aprobado$/, `${caso}: aprobado por la evaluación, sin aviso`);
  await ir(D, "prendido/tramos/comun/evaluarte/");
  await D.locator("#evaluarte-estado.ok").waitFor();
  assert.equal(await D.locator("#regla-intro").textContent(), en ? "You need all of this:" : "Tenés que cumplir todo esto:", `${caso}: ya la pasó, el texto de siempre`);
  await cambio(D, "evaluacion-clase-con", AVISOS.nueva, [4], { otro: ["aprobada", "disponible"] });
  await version(D, "evaluacion-algunas-con");
  await ir(D, "mi-avance/");
  await D.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
  // Aprobó una que cubría el tramo entero: en el otro camino también lo conserva, aunque ahora cubra solo dos clases.
  await cambio(D, "evaluacion-algunas-con", AVISOS.nueva, [4], { otro: ["aprobada", "disponible"] });
  assert.deepEqual(await marca(D), alTerminar, `${caso}: la aprobación por las clases no cambia`);
  // Sin nada que avisar, dice que puede hacer las clases que quedan solo si queda alguna. Si pedía una sola clase, no le habla de otras.
  const [una, varias] = en ? ["you finished the class that earned your pass.", "you finished the classes that earned your pass."] : ["terminaste la clase con la que quedó aprobado.", "terminaste las clases con las que quedó aprobado."];
  const [queda, quedan, siguen] = en
    ? [" You can take the class you haven’t done whenever you like.", " You can take the classes you haven’t done whenever you like.", " You can take the ones you haven’t done whenever you like."]
    : [" La clase que todavía no hiciste la podés hacer cuando quieras.", " Las clases que todavía no hiciste las podés hacer cuando quieras.", " Las que todavía no hiciste las podés hacer cuando quieras."];
  // En «nueva-sin» están hechas las cinco publicadas y falta publicar la 6: no queda ninguna para hacer.
  for (const [cual, clases, hechas, final] of [["sin", [1], [1], una + quedan], ["sin", [1], [1, 2], una + queda], ["nueva-sin", [1], [1, 2, 3, 4, 5], una], ["sin", [1, 2], [1, 2], varias + siguen], ["nueva-sin", [1, 2], [1, 2, 3, 4, 5], varias]]) {
    await version(D, cual);
    await ir(D, "mi-avance/");
    await D.evaluate(([k, m]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(m)); }, [MARCA, { marcas: [{ ...alTerminar.marcas[0], clases }] }]);
    for (const n of hechas) await pasos(D, `0${n}`);
    await ir(D, "mi-avance/");
    await D.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const texto = await D.locator('#carrera-prendido .gufa-avance-lista li[data-id="comun"] [data-estado]').textContent();
    assert.ok(texto.trim().endsWith(final), `${caso}: pedía ${clases}, hizo ${hechas}: ${texto}`);
  }
  await D.context().close();

  // Quien no había terminado se rige por la evaluación, también si termina las clases después o si vuelve tarde y no tenía la marca.
  const F = await abrir();
  await version(F, "evaluacion-con");
  await ir(F, "prendido/");
  for (const clase of ["01", "02"]) {
    await pasos(F, clase);
    await estado(F, `con evaluación, hasta la ${clase}`, { prendido: tramos("en-curso", "bloqueada", "disponible"), apagado: tramos("en-curso", "bloqueada", "bloqueada") }, true);
    assert.equal(await marca(F), null, `${caso}: con evaluación no se guarda por las clases`);
  }
  await evaluarte(F, "falta");
  await F.context().close();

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
  await cambio(B, "evaluacion-sin", AVISOS.evaluacion, [], CON);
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
  await cambio(C, "evaluacion-con", AVISOS.evaluacion, [], CON);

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
  await cambio(C, "nueva-sin", en ? "Passed\u00a0· 2 new classes were added" : "Aprobado\u00a0· Se sumaron 2 clases nuevas", [4, 5]);
  await version(C, "sin");

  // Salir la borra con lo demás, y no vuelve.
  await ir(C, "mi-avance/");
  await C.locator("[data-pedir=salir]").click();
  await Promise.all([C.waitForEvent("load"), C.locator("[data-confirmar=salir] [data-si]").click()]);
  await C.waitForFunction((k) => localStorage.getItem(k) === null, MARCA);
  await version(C, "con");
  await estado(C, "después de salir", { prendido: tramos("disponible", "bloqueada", "disponible"), apagado: tramos("disponible", "bloqueada", "bloqueada") }, true);
  assert.equal(await marca(C), null, `${caso}: salir la borra`);
  await version(C, "evaluacion-con");
  await estado(C, "después de salir, con evaluación", { prendido: tramos("disponible", "bloqueada", "disponible"), apagado: tramos("disponible", "bloqueada", "bloqueada") }, true);
  await version(C, "con");

  // Lo terminado antes de prender: se guarda al abrir el camino. Y si se terminó todo, los dos caminos lo aprueban.
  for (const clase of ["01", "02"]) await pasos(C, clase);
  await ir(C, "prendido/");
  assert.equal((await marca(C)).marcas[0].fecha, "2026-12-20T15:00:00.000Z", `${caso}: con la fecha de la última esencial`);
  await pasos(C, "03");
  await version(C, "sin");
  await estado(C, "todas terminadas", { prendido: tramos("aprobada", "disponible", "disponible"), apagado: tramos("aprobada", "disponible", "disponible") }, false);

  // El cambio ya está publicado y anotado. Terminó las dos clases antes, y no le quedó la marca (las hizo en dos dispositivos): la recupera la
  // primera página que abre, sin dar por hecha la evaluación, y solo en ese camino.
  const guardarPasos = (page, fechas) => page.evaluate(([ambito, ids, fechas]) => { for (const [c, f] of Object.entries(fechas)) localStorage.setItem(`gufa:${ambito}:comun/${c}`, JSON.stringify({ completos: ids, fechas: Object.fromEntries(ids.map((id, i) => [id, i ? f[0] : f.at(-1)]).filter(([, x]) => x)), entregas: {}, autoev: {} })); }, [AMBITO, PASOS, fechas]);
  const DIA20 = "2026-12-20T15:00:00.000Z", DIA21 = "2026-12-21T15:00:00.000Z", recuperada = { marcas: [{ fecha: DIA21, clases: [1, 2], programa: [1, 2, 3] }] };
  const estadoDe = async (page) => {
    await ir(page, "mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    return Promise.all(["prendido", "apagado"].map((c) => page.locator(`#carrera-${c} .gufa-cuadro[data-id="sigue"]`).evaluate((x) => !x.classList.contains("bloqueada"))));
  };
  for (const [primera, espera] of [["prendido/", '[data-tramo="comun"] .gufa-camino-tramo-hecho'], ["mi-avance/", '#carrera-prendido .gufa-cuadro[data-id="comun"].aprobada'], ["prendido/tramos/comun/evaluarte/", "#evaluarte-estado.ok"]]) {
    const R = await abrir();
    await version(R, "registrada-con");
    await ir(R, "");
    await guardarPasos(R, { "01": [DIA20], "02": [DIA21] });
    await ir(R, primera);
    await R.locator(espera).first().waitFor({ state: "visible" });
    assert.deepEqual(await marca(R), recuperada, `${caso}: la recupera ${primera}`);
    assert.deepEqual(Object.keys(await guardado(R)).filter((k) => /terminado|evaluacion/.test(k)), [MARCA], `${caso}: ${primera}: nada más`);
    await cambio(R, "registrada-con", AVISOS.cambios, [4], CON);
    await evaluarte(R, "opcional");
    // Entregar otra vez, para repasar, no cambia cuándo hizo cada paso ni cuándo terminó.
    if (primera === "prendido/") {
      const deLaClase = () => R.evaluate((k) => JSON.parse(localStorage.getItem(k)), `gufa:${AMBITO}:comun/02`), antes = await deLaClase();
      await ir(R, "prendido/tramos/comun/02/#paso-entrega");
      const paso = R.locator('.gufa-paso[data-paso="entrega"]');
      await paso.locator("textarea.gufa-texto").fill("Otra respuesta, escrita al repasar. ".repeat(20));
      await paso.locator("[data-accion=entregar]").click();
      await R.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).entregadas?.entrega, `gufa:${AMBITO}:comun/02`);
      assert.deepEqual([(await deLaClase()).fechas, await marca(R)], [antes.fechas, recuperada], `${caso}: repasar no cambia la fecha`);
    }
    await R.context().close();
  }
  // Mi avance dice con qué clases quedó aprobado, una o varias, con la marca de una pestaña vieja y al recuperarlo sin marca.
  for (const [cual, clases, programa, frase] of [["registrada-una-con", ["01"], [1], una], ["registrada-con", ["01", "02"], [1, 2, 3], varias]]) {
    for (const [que, dia, marcas] of [["sin marca", DIA21], ["pestaña vieja", "2026-12-23T15:00:00.000Z", clases.map(Number)]]) {
      const R = await abrir();
      await version(R, cual);
      await ir(R, "");
      await guardarPasos(R, Object.fromEntries(clases.map((c) => [c, [dia]])));
      if (marcas) await R.evaluate(([k, m]) => localStorage.setItem(k, JSON.stringify(m)), [MARCA, { marcas: [{ fecha: dia, clases: marcas, programa }] }]);
      await ir(R, "mi-avance/");
      await R.locator('#carrera-prendido .gufa-cuadro[data-id="comun"].aprobada').waitFor();
      const texto = await R.locator('#carrera-prendido .gufa-avance-lista li[data-id="comun"] [data-estado]').textContent();
      assert.ok(texto.includes(`${en ? "on" : "el"} ${mes.format(new Date(dia))} ${frase} `), `${caso}: ${cual}, ${que}: ${texto}`);
      await R.context().close();
    }
  }
  // Un paso de después del cambio, o sin fecha: no se supone nada, y no se guarda nada.
  for (const [que, fechas] of [["un paso de después", { "01": [DIA20], "02": [DIA21, "2026-12-23T15:00:00.000Z"] }], ["un paso sin fecha", { "01": [DIA20], "02": [DIA21, null] }]]) {
    const R = await abrir();
    await version(R, "registrada-con");
    await ir(R, "");
    await guardarPasos(R, fechas);
    for (const ruta of ["prendido/", "prendido/tramos/comun/evaluarte/"]) await ir(R, ruta);
    assert.deepEqual([await estadoDe(R), await marca(R)], [[false, false], null], `${caso}: ${que}`);
    await R.context().close();
  }
  // Con un paso hecho, el tramo siguiente queda abierto aunque el anterior no esté aprobado.
  const S = await abrir();
  await version(S, "registrada-con");
  await ir(S, "");
  await S.evaluate((id) => localStorage.setItem("gufa:prendido:sigue/01", JSON.stringify({ completos: [id], fechas: { [id]: "2026-12-23T15:00:00.000Z" }, entregas: {}, autoev: {} })), PASOS[0]);
  assert.deepEqual(await estadoDe(S), [true, false], `${caso}: el siguiente, empezado`);
  await S.context().close();
  // Una pestaña que quedó abierta desde antes del cambio termina el último paso después y guarda su marca: se conserva, y la evaluación no se
  // da por hecha. Con los mismos pasos y sin la marca, no se recupera.
  const V = await abrir(), otra = await V.context().newPage();
  await pasosDe(V);
  await version(V, "registrada-con");
  await completar(V);
  await V.waitForFunction((k) => localStorage.getItem(k) !== null, MARCA);
  const tardia = await marca(V);
  assert.ok(Date.parse(tardia.marcas[0].fecha) > Date.parse(CAMBIO));
  await ir(otra, "");
  await cambio(otra, "registrada-con", AVISOS.cambios, [4], CON);
  await evaluarte(otra, "opcional");
  assert.deepEqual(await marca(otra), tardia, `${caso}: la de la pestaña vieja queda como estaba`);
  await otra.evaluate((k) => localStorage.removeItem(k), MARCA);
  for (const ruta of ["prendido/", "prendido/tramos/comun/evaluarte/"]) await ir(otra, ruta);
  assert.deepEqual([await estadoDe(otra), await marca(otra)], [[false, false], null], `${caso}: sin la marca, no se recupera`);
  await V.context().close();
  for (const p of [A, B, C]) await p.context().close();
  await loQueDice(await alApagar());
  await probarOptativos({ abrir, ir, version, en, caso });
  assert.deepEqual(errores, [], caso);
  console.log(`ok ${caso} (prender y apagar los niveles)`);

  /**
   * Lo que dice Mi avance con la evaluación de la 1 y la 2 aprobada, en el cuadrado y en la lista, con los niveles prendidos y apagados.
   * guardados: los intentos de antes, que no dicen qué midieron. No conservan el tramo al cambiar los niveles: cada versión dice lo que pide hoy.
   */
  async function loQueDice(guardados) {
    const D = await abrir(), donde = (que) => `${caso}: lo que dice, ${que}`, P = PASOS.length;
    const LOGRO = en ? "You passed the assessment for classes 1 and 2." : "Aprobaste la evaluación de las clases 1 y 2.";
    const APROBADO = `${en ? "Passed for you" : "Aprobado para vos"} · ${LOGRO} ${en ? "You finished the other classes the stage asks for." : "Terminaste las demás clases que pide el tramo."}`;
    // n: cuántas faltan; m: cuántas de esas están publicadas; hechas y total: los de la cuenta; evaluadas: si todas entran en la evaluación.
    const enCurso = (n, m, [hechas, total], evaluadas = false) => [
      `${en ? "In progress" : "En curso"} · ${LOGRO}`,
      en ? `To pass the whole stage, you still need to finish ${n} more class${n > 1 ? "es" : ""}${m ? "" : n > 1 ? ", which aren't published yet" : ", which isn't published yet"}.` : `Para aprobar el tramo entero te falta terminar ${n} clase${n > 1 ? "s" : ""} más${m ? "" : n > 1 ? ", que todavía no se publicaron" : ", que todavía no se publicó"}.`,
      ...(m && m < n ? [en ? `${m} ${m > 1 ? "are" : "is"} already published.` : `Ya se ${m > 1 ? "publicaron" : "publicó"} ${m}.`] : []),
      ...(m ? [] : [en ? "You have nothing pending in this stage for now." : "Por ahora no tenés nada pendiente en este tramo."]),
      (en ? `You finished ${hechas} of ${total} classes (${hechas * P} of ${total * P} steps)` : `Terminaste ${hechas} de ${total} clases (${hechas * P} de ${total * P} pasos)`) + (evaluadas ? (en ? ": you don't need to finish them to pass the stage." : ": no hace falta terminarlas para aprobar el tramo.") : "."),
    ].join(" ");
    const dice = async (cual, clase, espera) => {
      await version(D, cual);
      await ir(D, "mi-avance/");
      await D.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
      const cuadro = D.locator('#carrera-prendido .gufa-cuadro[data-id="comun"]');
      assert.ok(await cuadro.evaluate((x, c) => x.classList.contains(c), clase), donde(`${cual}: ${clase}`));
      assert.equal(await D.locator('#carrera-prendido .gufa-avance-lista li[data-id="comun"] [data-estado]').textContent(), espera, donde(cual));
      assert.ok((await cuadro.getAttribute("aria-label")).endsWith(` 1. ${espera}`), donde(`${cual}: el cuadrado`));
      // El que lo pide, bloqueado en el otro camino, dice qué falta aprobar como siempre.
      if (clase === "en-curso") assert.equal(await D.locator('#carrera-apagado .gufa-avance-lista li[data-id="sigue"] [data-estado]').textContent(), en ? "Later on: you still need to pass Tramo comun (ficticio)." : "Más adelante: te falta aprobar Tramo comun (ficticio).", donde(`${cual}: el que lo pide`));
      await D.locator("#carrera-prendido .gufa-avance-lista").evaluate((x) => { x.open = true; });
      assert.ok(await D.evaluate(() => document.documentElement.scrollWidth <= innerWidth), donde(`${cual}: se desborda`));
    };
    await version(D, "parcial-con");
    await ir(D, "");
    await D.evaluate((xs) => { for (const [k, v] of xs) localStorage.setItem(k, JSON.stringify(v)); }, guardados);
    await ir(D, "mi-avance/"); // guarda desde cuándo está aprobada la evaluación
    await D.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    // Nada terminado. Con los niveles prendidos, la 3 no cuenta; apagados, falta. En «ninguna-sin», la 3 no está publicada.
    const inicial = await guardado(D);
    for (const vuelta of [1, 2]) {
      await dice("publicadas-con", "en-curso", enCurso(1, 1, [0, 4]));
      await dice("publicadas-sin", "en-curso", enCurso(2, 2, [0, 4]));
      await dice("ninguna-con", "en-curso", enCurso(1, 0, [0, 3]));
      await dice("ninguna-sin", "en-curso", enCurso(2, 0, [0, 2], true));
      await dice("parcial-con", "en-curso", enCurso(1, 1, [0, 4]));
      await dice("parcial-sin", "en-curso", enCurso(3, 2, [0, 4]));
      assert.deepEqual(await guardado(D), inicial, donde(`vuelta ${vuelta}: mirar no cambia nada`));
    }
    // La 3 terminada, que estaba publicada, resta de las que faltan y de las publicadas.
    await pasos(D, "03");
    await dice("parcial-sin", "en-curso", enCurso(2, 1, [1, 4]));
    await dice("publicadas-sin", "en-curso", enCurso(1, 1, [1, 4]));
    await dice("publicadas-con", "en-curso", enCurso(1, 1, [1, 4]));
    // También la 4: el tramo está aprobado con los niveles apagados, prendidos y apagados otra vez.
    await pasos(D, "04");
    await dice("publicadas-sin", "aprobada", APROBADO);
    await dice("publicadas-con", "aprobada", APROBADO);
    await dice("publicadas-sin", "aprobada", APROBADO);
    await D.context().close();
  }

  /** Aprueba con los niveles prendidos un tramo con la evaluación de solo algunas clases, los apaga y los vuelve a prender. */
  async function alApagar() {
    const EVALUARTE = "prendido/tramos/comun/evaluarte/", INTENTOS = `${EVALUACION}:intentos`, BORRADOR = `${EVALUACION}:borrador`, ESENCIAL = "gufa:prendido:comun/esencial";
    const leer = async (page, k) => JSON.parse((await guardado(page))[k] ?? "null");
    const abrirLista = async (page) => {
      await ir(page, EVALUARTE);
      await page.locator("#lista-guardar").waitFor({ state: "attached" });
    };
    const escribir = async (page, cuales) => { for (const i of cuales) await page.locator("textarea[data-frase]").nth(i).fill("porque sí"); };
    /** Elige el caso, guarda el intento y lo pasa a hace unos días: el caso y su variante van en días distintos. */
    const guardar = async (page, id, dias) => {
      await page.locator("#lista-caso").selectOption(id);
      await page.locator("#lista-guardar").click();
      await page.locator("#lista-resultado").waitFor({ state: "visible" });
      return page.evaluate(([k, dias]) => {
        const x = JSON.parse(localStorage.getItem(k)), ultimo = x.intentos.at(-1);
        ultimo.fecha = new Date(Date.now() - dias * 86_400_000).toISOString();
        localStorage.setItem(k, JSON.stringify(x));
        return ultimo.id;
      }, [INTENTOS, dias]);
    };
    const queda = async (page, que, comun, sigue, nota = 0) => {
      await ir(page, "mi-avance/");
      await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
      for (const [id, clase] of [["comun", comun], ["sigue", sigue]]) assert.ok((await page.locator(`#carrera-prendido .gufa-cuadro[data-id="${id}"]`).getAttribute("class")).split(" ").includes(clase), `${caso}: ${que}: ${id}`);
      assert.ok(await page.locator('#carrera-apagado .gufa-cuadro[data-id="sigue"]').evaluate((x) => x.classList.contains("bloqueada")), `${caso}: ${que}: el otro camino no gana nada`);
      const textos = [await page.locator('#carrera-prendido .gufa-avance-lista li[data-id="comun"] [data-estado]').textContent()];
      await ir(page, "prendido/");
      assert.equal(await page.locator('[data-tramo="comun"] .gufa-camino-tramo-hecho').isVisible(), comun === "aprobada", `${caso}: ${que}: el camino`);
      await ir(page, EVALUARTE);
      await page.locator("#evaluarte-estado").waitFor({ state: "visible" });
      assert.equal(await page.locator("#evaluarte-estado").evaluate((x) => x.classList.contains("ok")), true, `${caso}: ${que}: la evaluación, aprobada`);
      // A quien conserva el tramo no se le dice que aprobar la evaluación no lo aprueba.
      assert.equal(await page.locator("#regla .gufa-tramo:visible").count(), nota, `${caso}: ${que}: la nota del tramo`);
      return [...textos, await page.locator("#evaluarte-estado").textContent()];
    };
    const G = await abrir();
    await version(G, "parcial-con");
    await abrirLista(G);
    await escribir(G, [0, 1, 3, 4]);
    const ids = [await guardar(G, "A", 5)];
    await abrirLista(G);
    await escribir(G, [0, 1, 3, 4]);
    ids.push(await guardar(G, "A2", 3));
    for (const id of ids) assert.match(id, /~ms1-2r1\.2(~c[0-9a-f]{8})?$/, `${caso}: qué midió la lista: ${id}`);
    await rendir(G, true);
    const midio = { niveles: true, clases: [1, 2], criterios: { "vf-dice": 1, "vf-ver": 2 } };
    assert.deepEqual((await leer(G, EVALUACION)).intentos.map((i) => i.midio), [midio], `${caso}: qué midió la prueba`);
    assert.equal(await leer(G, ESENCIAL), null, `${caso}: le falta la 4`);
    await pasos(G, "04");
    const conNiveles = await queda(G, "con niveles", "aprobada", "disponible", 1);
    const { marcas } = await leer(G, ESENCIAL);
    assert.deepEqual(marcas.map(({ fecha: _, ...m }) => m), [{ evaluadas: [1, 2], terminadas: [4], optativas: [3, 5] }], `${caso}: la marca`);
    const antes = await guardado(G);
    await version(G, "parcial-sin");
    const sinNiveles = await queda(G, "apagados", "aprobada", "disponible");
    // No dice que haya hecho ni que se hayan evaluado la 3 y la 5, que no está publicada.
    for (const texto of sinNiveles) assert.doesNotMatch(texto, /\b[35]\b|1 (a|to) [45]/, `${caso}: ${texto}`);
    assert.deepEqual(await guardado(G), antes, `${caso}: apagar no toca nada`);
    await version(G, "parcial-con");
    assert.deepEqual(await queda(G, "prendidos otra vez", "aprobada", "disponible", 1), conNiveles);
    assert.deepEqual(await guardado(G), antes, `${caso}: prender tampoco`);

    // Otro dispositivo, con los niveles ya apagados: con el archivo y con la llave. Y uno que tenía lo suyo de antes y lo junta tarde.
    await version(G, "parcial-sin");
    await ir(G, "mi-avance/");
    const bajada = G.waitForEvent("download");
    await G.locator("[data-bajar]").click();
    const buffer = readFileSync(await (await bajada).path());
    const H = await abrir();
    await version(H, "parcial-sin");
    await ir(H, "mi-avance/");
    await Promise.all([H.waitForEvent("load"), H.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer })]);
    assert.deepEqual((await leer(H, ESENCIAL)).marcas, marcas, `${caso}: con el archivo`);
    await queda(H, "restaurado", "aprobada", "disponible");
    await H.context().close();
    await ir(G, "mi-avance/");
    await G.locator("[data-crear]").click();
    await G.locator("[data-a-la-vista]").waitFor({ state: "visible" });
    const link = await G.locator("[data-link]").inputValue();

    // Lo mismo, hecho sin los niveles y con intentos de antes, que no dicen qué midieron: no se completa nada, y la 3 falta.
    const N = await abrir();
    await version(N, "parcial-sin");
    await ir(N, "mi-avance/");
    const deAntes = { intentos: (await leer(G, INTENTOS)).intentos.map((i) => ({ ...i, id: i.id.replace(/~m.*$/, "") })) }, prueba = { intentos: (await leer(G, EVALUACION)).intentos.map(({ midio: _, ...i }) => i) };
    await N.evaluate((xs) => { for (const [k, v] of xs) localStorage.setItem(k, JSON.stringify(v)); }, [[INTENTOS, deAntes], [EVALUACION, prueba]]);
    await pasos(N, "04");
    await queda(N, "sin marca", "en-curso", "bloqueada", 1);
    assert.deepEqual([await leer(N, ESENCIAL), await leer(N, INTENTOS), await leer(N, EVALUACION)], [null, deAntes, prueba], `${caso}: de los intentos de antes no se deduce nada`);
    await ir(N, "mi-avance/");
    await N.locator("#recuperar-link").fill(link);
    await Promise.all([N.waitForEvent("load"), N.locator("#recuperar-link").press("Enter")]);
    await queda(N, "sincronizado tarde", "aprobada", "disponible");
    assert.deepEqual((await leer(N, ESENCIAL)).marcas, marcas, `${caso}: con la llave`);

    // Borradores: el que se empieza y se termina con la misma evaluación lo dice; el que se siguió con otra, o viene de antes, no.
    const Q = await abrir();
    const conBorrador = async (que, empieza, termina, espera, entre) => {
      await version(Q, empieza);
      await abrirLista(Q);
      await escribir(Q, [0]);
      assert.ok((await leer(Q, BORRADOR)).frases, `${caso}: ${que}`);
      if (entre) await Q.evaluate(entre, BORRADOR);
      await version(Q, termina);
      await abrirLista(Q);
      await escribir(Q, [1]);
      assert.match(await guardar(Q, "A", 1), espera, `${caso}: ${que}`);
    };
    const SIN_DATO = /^[^~]+(~c[0-9a-f]{8})?$/;
    await conBorrador("apagados", "parcial-sin", "parcial-sin", /^[^~]+~mn1-2r1\.2(~c[0-9a-f]{8})?$/);
    await conBorrador("empezado apagado y terminado prendido", "parcial-sin", "parcial-con", SIN_DATO);
    await conBorrador("empezado prendido y terminado apagado", "parcial-con", "parcial-sin", SIN_DATO);
    await conBorrador("de antes", "parcial-con", "parcial-con", SIN_DATO, (k) => { const { midio: _, ...b } = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(b)); });
    await conBorrador("prendidos", "parcial-con", "parcial-con", /^[^~]+~ms1-2r1\.2(~c[0-9a-f]{8})?$/);
    // Un respaldo de antes de que existiera el dato: restaurarlo y seguirlo no lo da por escrito con la evaluación de hoy.
    await abrirLista(Q);
    await escribir(Q, [0]);
    const { midio: _, ...viejo } = await leer(Q, BORRADOR);
    await Q.locator("#lista-vaciar").click();
    await ir(Q, "mi-avance/");
    const respaldo = Buffer.from(JSON.stringify({ formato: "pathsto-avance", version: 1, armado: new Date().toISOString(), avance: { [BORRADOR]: JSON.stringify(viejo) } }));
    await Promise.all([Q.waitForEvent("load"), Q.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer: respaldo })]);
    assert.deepEqual((await leer(Q, BORRADOR)).frases, viejo.frases, `${caso}: restaurado`);
    await abrirLista(Q);
    await escribir(Q, [1]);
    assert.match(await guardar(Q, "A", 1), SIN_DATO, `${caso}: restaurado de antes`);
    const deG = await guardado(G);
    for (const p of [G, N, Q]) await p.context().close();
    await probarReversion({ caso, abrir, ir, version, guardado, queda, pasosIds: PASOS, ambito: AMBITO, deG });
    return [[INTENTOS, deAntes], [EVALUACION, prueba]];
  }
}

/** Con qué id se guarda el avance del tramo común: el de la base de ejemplo. */
function leerAmbito() {
  return leerJson(join(tools, "ejemplo-base/base.json")).id;
}
