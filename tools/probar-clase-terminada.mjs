// Prueba en Chromium y WebKit que sumarle pasos a una clase publicada no se la saque a quien ya la había terminado, ni dé por hechos los pasos
// nuevos (docs/formato.md, «Sumar pasos a una clase publicada»). Arma un camino ficticio en cuatro versiones: «antes»; «sin», con dos pasos
// más y el cambio sin registrar, como recién publicado; «despues», con el cambio en clases-ampliadas.json; y «otra», con un segundo cambio.
// Cada navegador elige cuál ve con la cookie «version», como cuando se publica: la página que ya estaba abierta sigue siendo la de antes.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan. Uso: node tools/probar-clase-terminada.mjs [motor] [carpeta]
// carpeta: dónde armar los sitios, dentro del repo, y dejarlos; si ya están, los usa. Sirve para repetir la prueba.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { conAmpliada } from "./clase-ampliada.mjs";
import { extraer, huellaJson } from "./idiomas.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { archivoServido } from "./servido.mjs";

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const leerJson = (ruta) => JSON.parse(readFileSync(ruta, "utf8"));
const CAMINO = "ampliado", CLASE = `gufa:${CAMINO}:suma/01`, MARCA = `${CLASE}/terminada`, RUTA = `${CAMINO}/tramos/suma/01/`;
const T = {
  "": {
    dos: "Ya terminaste esta clase, y sigue terminada. Después se sumaron 2 pasos: podés hacerlos si querés.",
    tres: "Ya terminaste esta clase, y sigue terminada. Después se sumaron 3 pasos: podés hacerlos si querés.",
    uno: "Ya terminaste esta clase, y sigue terminada. Después se sumó 1 paso: podés hacerlo si querés.",
    prueba: "Ya terminaste esta clase, y sigue terminada. Después se sumaron 2 pasos. La prueba del tramo pregunta por lo que enseñan: te conviene hacerlos antes de rendirla.",
    falta: "A esta clase se le sumaron 2 pasos: «Paso x» y «Paso y». Hacelos para terminarla. Lo que ya hiciste sigue hecho.",
    falta1: "A esta clase se le sumó 1 paso: «Paso y». Hacelo para terminarla. Lo que ya hiciste sigue hecho.",
    faltan: "A esta clase se le sumaron 2 pasos: «Paso x» y «Paso y». También hacen falta para terminarla. Lo que ya hiciste sigue hecho.",
    etiqueta: "2 pasos nuevos", etiqueta1: "1 paso nuevo", sumado: "Paso z · 3 preguntas", nombre: "2 pasos nuevos en Clase de suma", termino: "terminaste la clase",
  },
  "/en": {
    dos: "You already finished this class, and it still counts as finished. 2 steps were added later: you can do them if you like.",
    tres: "You already finished this class, and it still counts as finished. 3 steps were added later: you can do them if you like.",
    uno: "You already finished this class, and it still counts as finished. 1 step was added later: you can do it if you like.",
    prueba: null, falta: null, falta1: null, faltan: null, etiqueta: "2 new steps", etiqueta1: "1 new step", sumado: "Paso z · 3 questions", nombre: "2 new steps in Clase de suma", termino: null,
  },
};
// Lo que no se repite arriba en inglés sale de los textos del sitio.
const textos = leerJson(join(raiz, "site/src/textos/en.json"));
const { sumados } = textos.clase, lista = "“Paso x” and “Paso y”";
Object.assign(T["/en"], { prueba: sumados.prueba.other.replace("{n}", 2), falta: sumados.falta.other.replace("{n}", 2).replace("{pasos}", lista), falta1: sumados.falta.one.replace("{n}", 1).replace("{pasos}", "“Paso y”"), faltan: sumados.faltan.other.replace("{n}", 2).replace("{pasos}", lista), termino: textos.progreso.terminaste });

const AHORA = Date.now(), hace = (dias) => new Date(AHORA - dias * 86_400_000).toISOString(), CORTE = hace(4), CORTE2 = hace(2);
const CLASE_DE_EJEMPLO = join(raiz, "tools/ejemplo-base/materias/leer/clases/01-leer-un-aviso"), P1 = leerJson(join(CLASE_DE_EJEMPLO, "clase.json")).pasos.map((p) => p.id), P2 = [...P1.slice(0, 2), "x", ...P1.slice(2, -1), "y", ...P1.slice(-1)], P3 = [...P2.slice(0, -1), "z", ...P2.slice(-1)];
// El registro va escrito en la página: se arma con estas fechas y se cambian al servirla, para poder repetir la prueba otro día.
const FIJAS = { "2001-01-01T00:00:00.000Z": CORTE, "2002-01-01T00:00:00.000Z": CORTE2 };
/** Lo registrado hasta esa versión, con la misma función que usa la herramienta. */
function registrado(sitio) {
  const repo = "ejemplo/ampliado", version = (armado, letra) => ({ armado, repos: { [repo]: letra.repeat(40) } }), [uno, dos] = Object.keys(FIJAS);
  const de = (pasos, version) => ({ version, pasos: pasos.map((id) => ({ id, ...(P1.includes(id) ? {} : { agregado: id === "z" ? "1.2.0" : "1.1.0" }) })) });
  if (!["despues", "otra"].includes(sitio)) return {};
  const suma = `${CAMINO}/suma/01`, primero = { anterior: version("2000-01-01T00:00:00.000Z", "a"), publicado: version(uno, "b"), repo, a: "b".repeat(40) };
  const conDos = conAmpliada(conAmpliada({}, suma, de(P1, "1.0.0"), de(P2, "1.1.0"), primero), `${CAMINO}/examen/01`, de(P1, "1.0.0"), de(P2, "1.1.0"), { ...primero, prueba: true });
  const x = conAmpliada(conDos, `${CAMINO}/parte/01`, de(P1, "1.0.0"), de(P2, "1.1.0"), primero);
  const y = conAmpliada(x, `${CAMINO}/crece/01`, de(P1, "1.0.0"), de(P2, "1.1.0"), primero);
  return sitio === "otra" ? conAmpliada(y, suma, de(P2, "1.1.0"), de(P3, "1.2.0"), { anterior: version("2001-06-01T00:00:00.000Z", "c"), publicado: version(dos, "d"), repo, a: "d".repeat(40) }) : y;
}
/** En «otra», al tramo «crece» también se le sumó una evaluación, cuando su clase ya pedía los pasos nuevos (tramos-terminados.json). */
const terminados = (sitio) => (sitio !== "otra" ? {} : { [`${CAMINO}/crece`]: [{ clases: { 1: P2 }, programa: [1], despues: { clases: { 1: P2 }, programa: [1], evaluacion: true }, repo: "ejemplo/ampliado", de: "c".repeat(40), a: "d".repeat(40), desde: "2001-06-01T00:00:00.000Z", armado: Object.keys(FIJAS)[1] }] });

/** El camino: «suma», sin evaluación; «examen», con evaluación; «parte», con una que cubre solo su clase 2; «crece», con una desde la 1.2.0, y «sigue», que pide «suma». */
function contenido(dir, pasos, version) {
  const ejemplo = join(raiz, "tools/ejemplo-base/materias/leer");
  for (const [id, suyos, evaluacion] of [["suma", pasos, false], ["examen", pasos, true], ["parte", pasos, { clases: [2] }], ["crece", version === "1.0.0" ? P1 : P2, version === "1.2.0"], ["sigue", P1, false]]) {
    const tramo = join(dir, "tramos", id), carpeta = join(tramo, "clases/01-clase");
    cpSync(CLASE_DE_EJEMPLO, carpeta, { recursive: true });
    rmSync(join(carpeta, "clase.en.json"), { force: true });
    cpSync(join(ejemplo, "recursos.json"), join(tramo, "recursos.json"));
    const de = leerJson(join(CLASE_DE_EJEMPLO, "clase.json"));
    writeFileSync(join(carpeta, "clase.json"), JSON.stringify({ ...de, id: `${id}/01`, titulo: `Clase de ${id}`, version: suyos === P1 ? "1.0.0" : version, pasos: suyos.map((p) => de.pasos.find((x) => x.id === p) ?? (p === "z" ? { ...de.pasos.find((x) => x.id === "autoevaluacion"), id: p, titulo: "Paso z (5 min)", archivo: "chequeo-z.json", agregado: "1.2.0" } : { id: p, tipo: "lectura", titulo: `Paso ${p}`, archivo: "lectura.md", agregado: "1.1.0" })) }));
    if (suyos.includes("z")) {
      const chequeo = leerJson(join(CLASE_DE_EJEMPLO, "autoevaluacion.json"));
      writeFileSync(join(carpeta, "chequeo-z.json"), JSON.stringify({ ...chequeo, preguntas: chequeo.preguntas.map((q) => ({ ...q, id: `z-${q.id}` })) }));
    }
    if (evaluacion) cpSync(join(ejemplo, "evaluacion"), join(tramo, "evaluacion"), { recursive: true });
    const clases = [{ numero: 1, titulo: `Clase de ${id}`, carpeta: "01-clase" }], deLaPrueba = evaluacion && leerJson(join(ejemplo, "materia.json")).evaluacion;
    if (evaluacion.clases) {
      cpSync(CLASE_DE_EJEMPLO, join(tramo, "clases/02-clase"), { recursive: true });
      rmSync(join(tramo, "clases/02-clase/clase.en.json"), { force: true });
      writeFileSync(join(tramo, "clases/02-clase/clase.json"), JSON.stringify({ ...de, id: `${id}/02`, titulo: `Otra clase de ${id}`, version: "1.0.0" }));
      clases.push({ numero: 2, titulo: `Otra clase de ${id}`, carpeta: "02-clase" });
      const banco = join(tramo, "evaluacion/verdadero-falso.json"), b = leerJson(banco);
      for (const q of b.preguntas) q.clase = 2;
      writeFileSync(banco, JSON.stringify(b));
      deLaPrueba.clases = evaluacion.clases;
      for (const c of deLaPrueba.verdadero_falso.criterios) c.clases = evaluacion.clases;
    }
    const datos = { id, titulo: `Tramo ${id}`, version: "0.1.0", objetivo: "Probar una clase con pasos sumados.", ...(evaluacion ? { evaluacion: deLaPrueba } : {}), clases };
    writeFileSync(join(tramo, "tramo.json"), JSON.stringify(datos));
    writeFileSync(join(tramo, "tramo.en.json"), JSON.stringify({ original: huellaJson("materia", datos), ...extraer("materia", datos) }));
  }
  const c = leerJson(join(raiz, "tools/ejemplo/camino.json")), tramo = (id, paso, requiere) => ({ id, titulo: `Tramo ${id}`, paso, requiere });
  writeFileSync(join(dir, "camino.json"), JSON.stringify({ ...c, id: CAMINO, titulo: "Camino ampliado", repo: "ejemplo/ampliado", tramos: [tramo("suma", 1, []), tramo("examen", 1, []), tramo("parte", 1, []), tramo("crece", 1, []), tramo("sigue", 2, ["suma"])] }));
}

/** Cómo soltar cada respuesta demorada: el valor de su cookie → la función. */
const demoradas = new Map();
const deAntes = process.argv[3] && resolve(process.argv[3]), tmp = deAntes ?? mkdtempSync(join(raiz, "site", "dist-prueba-"));
try {
  const sitios = {}, corte = join(tmp, "ampliadas.json");
  for (const [sitio, pasos, version] of [["antes", P1, "1.0.0"], ["sin", P2, "1.1.0"], ["despues", P2, "1.1.0"], ["otra", P3, "1.2.0"]]) {
    sitios[sitio] = join(tmp, `dist-${sitio}`);
    if (existsSync(sitios[sitio])) continue;
    const dir = join(tmp, `contenido-${sitio}`);
    contenido(dir, pasos, version);
    // El registro, con los dos version.json de cada entrada al lado: el validador los pide.
    const registro = registrado(sitio), guardados = corte.replace(/\.json$/, "");
    rmSync(guardados, { recursive: true, force: true });
    writeFileSync(corte, JSON.stringify(registro));
    for (const [clave, entradas] of Object.entries(registro)) for (const [i, e] of entradas.entries()) {
      const suyos = join(guardados, clave, String(i + 1));
      mkdirSync(suyos, { recursive: true });
      for (const [nombre, armado, commit] of [["antes", e.desde, e.de], ["publicado", e.armado, e.a]]) writeFileSync(join(suyos, `${nombre}.json`), JSON.stringify({ armado, repos: { [e.repo]: commit } }));
    }
    writeFileSync(join(tmp, "terminados.json"), JSON.stringify(terminados(sitio)));
    // La evaluación de «parte», como si ya estuviera publicada: sin eso, pediría su mapa de versiones.
    writeFileSync(join(tmp, "programas.json"), JSON.stringify({ publicadas: { [`${CAMINO}/parte`]: [2] } }));
    const env = { ...process.env, PROGRAMAS_HISTORICOS: join(tmp, "programas.json"), CAMINOS: dir, BASES: "tools/ejemplo-base", CAPSULAS: "", ATAJOS: "", CLASES_AMPLIADAS: corte, TRAMOS_TERMINADOS: join(tmp, "terminados.json") };
    for (const v of ["CONTENT_DIR", "CARRERAS"]) delete env[v];
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", sitios[sitio]], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  }
  // planes.json se sirve como si se pudiera guardar un año: la página no tiene que usar una copia vieja.
  // Con la cookie «demora», manda el encabezado y una parte, y el resto recién cuando se lo sueltan.
  const srv = createServer(async (req, res) => {
    const archivo = archivoServido(sitios[/version=([a-z]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "antes"], req.url.replace(/^([^?#]*\/)(?=[?#]|$)/, "$1index.html"));
    if (!archivo) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream", "cache-control": archivo.endsWith("planes.json") ? "public, max-age=31536000" : "no-store" });
    const demora = archivo.endsWith("planes.json") && /demora=([\w-]+)/.exec(req.headers.cookie ?? "")?.[1];
    if (demora) {
      const cuerpo = readFileSync(archivo);
      res.write(cuerpo.subarray(0, 1));
      await new Promise((ok) => demoradas.set(demora, ok));
      return res.end(cuerpo.subarray(1));
    }
    // Mi avance lee los tramos de un .json.
    if (![".html", ".json"].includes(extname(archivo))) return createReadStream(archivo).pipe(res);
    res.end(Object.entries(FIJAS).reduce((html, [de, a]) => html.replaceAll(de, a), readFileSync(archivo, "utf8")));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  try {
    for (const motor of process.argv[2] ? [{ chromium, webkit }[process.argv[2]]] : [chromium, webkit]) {
      const navegador = await motor.launch();
      try {
        await Promise.all(["", "/en"].map((pre) => probar(navegador, `http://127.0.0.1:${srv.address().port}`, pre, `${motor.name()} ${pre ? "en" : "es"}`)));
      } finally {
        await navegador.close();
      }
    }
  } finally {
    srv.close();
  }
} finally {
  if (!deAntes) rmSync(tmp, { recursive: true, force: true });
}

async function probar(navegador, base, pre, donde) {
  const t = T[pre], errores = [], atender = apiFalsa(base);
  const ir = (page, ruta) => page.goto(`${base}${pre}/${ruta}`);
  const version = (page, cual) => page.context().addCookies([{ name: "version", value: cual, url: base }]);
  const leer = (page, clave) => page.evaluate((c) => JSON.parse(localStorage.getItem(c) ?? "null"), clave);
  const poner = (page, datos) => page.evaluate((x) => { for (const [k, v] of Object.entries(x)) localStorage.setItem(k, JSON.stringify(v)); }, datos);
  const todo = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:")).sort()));
  const vigilar = (page) => { page.setDefaultTimeout(20_000); page.on("pageerror", (e) => errores.push(`${donde}: ${e.message}`)); return page; };
  const abrir = async (cual, datos = {}) => {
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 800 } });
    await contexto.route("**/*", atender);
    const page = vigilar(await contexto.newPage());
    await version(page, cual);
    await page.goto(`${base}${pre}/privacidad/`);
    await poner(page, datos);
    return page;
  };
  const cerrar = (...ps) => Promise.all(ps.map((p) => p.context().close()));
  /** Lo guardado de la clase con esos pasos hechos hace tantos días, o en esa fecha. */
  const hecha = (pasos, cuando, clave = CLASE) => ({ [clave]: { completos: pasos, fechas: Object.fromEntries(pasos.map((p) => [p, typeof cuando === "number" ? hace(cuando) : cuando])), entregas: {}, autoev: {} } });
  const abrirClase = async (page) => {
    await ir(page, RUTA);
    await page.waitForFunction(() => document.querySelector("#progreso-hechos")?.textContent.trim());
  };
  /** Atrasa esos días el reloj de las páginas que se abran desde ahora. Solo Date: el de Playwright cambia también los temporizadores. */
  const atrasar = (page, dias) => page.context().addInitScript((ms) => {
    const Real = Date;
    globalThis.Date = class extends Real {
      constructor(...xs) { if (xs.length) super(...xs); else super(Real.now() - ms); }
      static now() { return Real.now() - ms; }
    };
  }, dias * 86_400_000);
  const completar = async (page, paso) => {
    assert.equal(await page.locator(".gufa-paso.actual").getAttribute("data-paso"), paso, `${donde}: el paso que sigue`);
    const pasoEl = page.locator(`.gufa-paso[data-paso="${paso}"]`);
    const area = pasoEl.locator("textarea.gufa-texto");
    // Por DOM, sin el scroll que Playwright hace al hacer click: ese desplazamiento dispararía el «llegar» que
    // completa una lectura o un recurso antes de que esta prueba los visite (en WebKit, siempre).
    if (await area.count())
      await area.evaluate((el) => {
        el.value = "Respuesta de prueba, larga como la que pide la entrega. ".repeat(12);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const boton = pasoEl.locator("[data-accion=entregar], [data-accion=completar]");
    if (await boton.count()) await boton.first().dispatchEvent("click");
    // Una lectura o un recurso no llevan botón: se completan al llegar a ellos.
    else await pasoEl.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForFunction(([k, p]) => JSON.parse(localStorage.getItem(k) ?? "{}").completos?.includes(p), [CLASE, paso]).catch(async (e) => {
      const queda = await page.evaluate((k) => ({ ruta: location.pathname + location.hash, actual: document.querySelector(".gufa-paso.actual")?.dataset.paso, guardado: localStorage.getItem(k) }), CLASE);
      assert.fail(`${donde}: no se completó ${paso}: ${JSON.stringify(queda)} (${e.message})`);
    });
  };
  const sinDesborde = async (page, que) => {
    for (const ancho of [320, 390, 1280]) {
      await page.setViewportSize({ width: ancho, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${que}: se desborda a ${ancho} px`);
    }
    await page.setViewportSize({ width: 390, height: 800 });
  };
  /**
   * Un tramo sin evaluación que la página de antes mostró completo tiene su propia marca, y sigue aprobado (terminado.ts). Se comprueba y se
   * saca, para que lo demás dependa solo de la clase.
   */
  const sinMarcaDelTramo = async (page, que) => {
    await ir(page, `${CAMINO}/`);
    const hecho = page.locator('.gufa-camino-tramo[data-tramo="suma"] .gufa-camino-tramo-hecho');
    await hecho.waitFor({ state: "visible" }).catch(() => assert.fail(`${donde}, ${que}: el tramo ya aprobado se conserva`));
    await page.goto(`${base}${pre}/privacidad/`);
    await page.evaluate((k) => localStorage.removeItem(k), `gufa:${CAMINO}:suma/terminado`);
  };
  /** Lo que dicen la clase, el camino, las correlatividades y Mi avance. conserva: si la clase sigue terminada; aviso: lo que dice la clase; hechos: cuántos pasos. */
  const ver = async (page, caso, conserva, aviso, hechos, nuevos = null) => {
    const que = `${donde}, ${caso}`;
    await abrirClase(page);
    const caja = page.locator("#sumados");
    if (aviso) await page.waitForFunction((x) => document.querySelector("#sumados")?.textContent === x, aviso).catch(async () => assert.equal(await caja.textContent(), aviso, que));
    assert.equal((await caja.count()) > 0 && (await caja.isVisible()), !!aviso, `${que}: si hay aviso`);
    assert.equal(await page.locator(".gufa-paso.completo").count(), hechos, `${que}: los pasos hechos`);
    assert.equal((await page.locator("#progreso-resta").textContent()).includes(t.termino), conserva, `${que}: la barra dice si la terminó`);
    await sinDesborde(page, `${que}, la clase`);
    await ir(page, `${CAMINO}/`);
    const hecho = page.locator('.gufa-camino-tramo[data-tramo="suma"] .gufa-camino-tramo-hecho');
    await hecho.waitFor({ state: "attached" });
    assert.equal(await hecho.isVisible(), conserva, `${que}: el camino`);
    await ir(page, `${CAMINO}/correlatividades/`);
    await page.waitForFunction(() => document.querySelector("#materia-suma .estado-avance")?.textContent.trim());
    assert.equal(await page.locator("#materia-suma").evaluate((x) => x.classList.contains("hecha")), conserva, `${que}: las correlatividades`);
    await ir(page, "mi-avance/");
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const cuadro = (id) => page.locator(`.gufa-cuadro[data-id="${id}"]`).first().evaluate((x) => [...x.classList]);
    assert.equal((await cuadro("suma")).includes("aprobada"), conserva, `${que}: Mi avance: ${await cuadro("suma")}`);
    assert.equal((await cuadro("sigue")).includes("bloqueada"), !conserva, `${que}: lo que habilita: ${await cuadro("sigue")}`);
    await page.locator(".gufa-avance-lista").first().evaluate((x) => { x.open = true; });
    const etiqueta = page.locator('.gufa-avance-lista li[data-id="suma"] a.gufa-etiqueta');
    assert.deepEqual(await etiqueta.evaluateAll((xs) => xs.map((x) => [x.textContent, x.getAttribute("aria-label"), new URL(x.href).pathname])), nuevos ? [[nuevos, t.nombre.replace(t.etiqueta, nuevos), `${pre}/${RUTA}`]] : [], `${que}: la etiqueta`);
    await sinDesborde(page, `${que}, Mi avance`);
  };

  // La terminó antes del cambio, sin que quedara ninguna marca: recién publicado, sin el registro, le falta; con el registro la conserva.
  const antes = await abrir("sin", hecha(P1, 6));
  await ver(antes, "recién publicado, sin registrar", false, null, 7);
  await version(antes, "despues");
  const guardado = await leer(antes, CLASE);
  await ver(antes, "la terminó antes", true, t.dos, 7, t.etiqueta);
  const ya = await todo(antes);
  await ver(antes, "la terminó antes, otra vez", true, t.dos, 7, t.etiqueta);
  assert.deepEqual(await todo(antes), ya, `${donde}: mirar no guarda nada`);
  assert.deepEqual([await leer(antes, CLASE), await leer(antes, MARCA)], [guardado, null], `${donde}: no da por hechos los nuevos ni marca por abrir`);
  // Otro cambio: le quedan los tres. Y si hace los nuevos, no queda nada que avisar.
  await version(antes, "otra");
  await ver(antes, "dos cambios", true, t.tres, 7, t.etiqueta.replace("2", "3"));
  // Un chequeo que se sumó se nombra con su título, y dice cuántas preguntas tiene, en el paso y en el índice de la clase.
  await abrirClase(antes);
  for (const donde2 of ['.gufa-paso[data-paso="z"] h2', '.gufa-indice-clase a[href="#paso-z"]'])
    // El espacio de antes del punto es duro: si el renglón se corta, se corta después.
    assert.ok((await antes.locator(donde2).textContent()).replace(/[^\S\u00a0]+/g, " ").includes(t.sumado.replace(" ·", "\u00a0·")), `${donde}: ${donde2}: ${await antes.locator(donde2).textContent()}`);
  await version(antes, "despues");
  await abrirClase(antes);
  for (const p of ["x", "y"]) await completar(antes, p);
  await ver(antes, "hizo los nuevos", true, null, 9);
  await version(antes, "otra");
  await abrirClase(antes);
  assert.equal(await antes.locator("#sumados").textContent(), t.uno, `${donde}: terminó la segunda versión después del segundo cambio, en una página que la mostraba`);
  await cerrar(antes);

  // Con el reloj atrasado, hacer uno de los nuevos no se la saca: la fecha del paso no puede ser de antes de que existiera.
  const atrasado = await abrir("despues", hecha(P1, 6));
  await atrasar(atrasado, 5);
  await abrirClase(atrasado);
  await completar(atrasado, "x");
  assert.equal((await leer(atrasado, CLASE)).fechas.x, CORTE, `${donde}: la fecha del paso nuevo, con el reloj atrasado`);
  await atrasado.evaluate((k) => localStorage.removeItem(k), `gufa:${CAMINO}:suma/terminado`);
  await ver(atrasado, "hizo uno de los nuevos con el reloj atrasado", true, t.uno, 8, t.etiqueta1);
  await cerrar(atrasado);

  // Lo mismo si lo hizo recién publicado el cambio, antes de registrarlo.
  const ventana = await abrir("sin", hecha(P1, 6));
  await atrasar(ventana, 5);
  await abrirClase(ventana);
  await completar(ventana, "x");
  assert.ok((await leer(ventana, CLASE)).fechas.x > CORTE, `${donde}: la fecha de un paso sin registrar, con el reloj atrasado`);
  await version(ventana, "despues");
  await ver(ventana, "hizo uno de los nuevos antes del registro, con el reloj atrasado", true, t.uno, 8, t.etiqueta1);
  await cerrar(ventana);

  // Cada página por su cuenta, sin haber pasado por otra: la que se abre primero guarda la marca del tramo, y con eso las demás ya no lo muestran.
  const directo = async (ruta, listo) => {
    const p = await abrir("despues", hecha(P1, 6));
    await ir(p, ruta);
    await p.waitForFunction(listo).catch(() => assert.fail(`${donde}: entrando directo a ${ruta || "la portada"}, no la conserva`));
    return p;
  };
  const enCamino = await directo(`${CAMINO}/`, () => document.querySelector('.gufa-camino-tramo[data-tramo="suma"] .gufa-camino-tramo-hecho')?.checkVisibility());
  const enAvance = await directo("mi-avance/", () => document.querySelector('.gufa-cuadro.aprobada[data-id="suma"]'));
  // En la clase: guarda que el tramo está aprobado, los pasos ya hechos siguen a la vista aunque antes haya uno nuevo, y la barra de contenidos la marca hecha.
  const enClase = await directo(RUTA, () => localStorage.getItem("gufa:ampliado:suma/terminado"));
  assert.equal(await enClase.locator(".gufa-paso.completo.bloqueado").count(), 0, `${donde}: un paso hecho no se bloquea`);
  await enClase.waitForFunction(() => document.querySelector('.gufa-contenidos li[data-clase="suma/01"].hecha')).catch(() => assert.fail(`${donde}: la barra de contenidos la marca hecha`));
  await cerrar(enCamino, enAvance, enClase);
  // «parte»: aprobó la evaluación, que cubre la clase 2, y había terminado la 1. El aprobado del tramo se guarda entrando directo a la clase o a Evaluarte.
  const COMBINADA = `gufa:${CAMINO}:parte/combinada`, PARTE = `gufa:${CAMINO}:parte/evaluacion`;
  for (const ruta of ["parte/01/", "parte/evaluarte/"]) {
    const p = await abrir("despues", hecha(P1, 6, `gufa:${CAMINO}:parte/01`));
    const datos = await p.evaluate(async (url) => JSON.parse(new DOMParser().parseFromString(await (await fetch(url)).text(), "text/html").querySelector("script[data-evaluacion-datos]").textContent), `${base}${pre}/${CAMINO}/tramos/parte/evaluarte/`);
    const { regla } = datos, version = regla.posiciones?.versiones.at(-1), q = version?.prueba ?? regla, par = regla.pares[0];
    const suelto = (caso, dias) => ({ id: `fict-${caso}~c${datos.casos.find((x) => x.id === caso).consigna}${version ? `~v${version.version}` : ""}`, caso, fecha: hace(dias), casillas: Object.fromEntries(regla.esenciales.flatMap((n) => regla.criterios[n].logrado).map((x) => [x, "Frase ficticia."])), confianza: [], cubre: regla.clases });
    await poner(p, {
      [PARTE]: { intentos: [{ fecha: hace(8), puntaje: q.total ?? 4, total: q.total ?? 4, aprueba: q.aprueba ?? 3, aprobado: true, criterios: 2, minimo: q.minimo_por_criterio ?? 1, cubre: regla.clases, ...(version ? { version: version.version } : {}) }] },
      [`${PARTE}:intentos`]: { intentos: [suelto(par.caso, 9), suelto(par.variante, 7)] },
    });
    await ir(p, `${CAMINO}/tramos/${ruta}`);
    await p.waitForFunction((k) => localStorage.getItem(k), COMBINADA).catch(async () => assert.fail(`${donde}: entrando directo a ${ruta}, no guarda el aprobado del tramo: ${await p.locator("#evaluarte-estado").textContent().catch(() => "")}`));
    await cerrar(p);
  }

  // No la conserva: justo en el corte, con un paso sin fecha, o si le faltaba uno.
  const { [CLASE]: sinFecha } = hecha(P1, 6);
  delete sinFecha.fechas.aviso;
  for (const [caso, datos, aviso, hechos] of [["justo en el corte", hecha(P1, CORTE), t.falta, 7], ["después del corte, en páginas de antes", hecha(P1, 2), t.falta, 7], ["un paso sin fecha", { [CLASE]: sinFecha }, t.falta, 7], ["le faltaba uno", hecha(P1.slice(0, -1), 6), t.faltan, 6]]) {
    const p = await abrir("despues", datos);
    await ver(p, caso, false, aviso, hechos);
    assert.equal(await leer(p, MARCA), null, `${donde}, ${caso}: sin marca`);
    await cerrar(p);
  }

  // Quien la conserva recupera el tramo aunque el registro que le sumó una evaluación ya pida los pasos nuevos. Cada página por su cuenta.
  const CRECE = `gufa:${CAMINO}:crece`;
  for (const ruta of [`${CAMINO}/`, "mi-avance/", `${CAMINO}/tramos/crece/evaluarte/`]) for (const conserva of [true, false]) {
    const p = await abrir("otra", hecha(P1, conserva ? 6 : 3, `${CRECE}/01`));
    await ir(p, ruta);
    if (conserva) await p.waitForFunction((k) => localStorage.getItem(k), `${CRECE}/terminado`).catch(() => assert.fail(`${donde}: entrando directo a ${ruta}, no recupera el tramo`));
    else {
      await p.waitForLoadState("networkidle");
      assert.equal(await leer(p, `${CRECE}/terminado`), null, `${donde}: en ${ruta}, no la conserva y no recupera el tramo`);
    }
    await cerrar(p);
  }

  // Un paso por contestar con el que sigue ya hecho: el paso que sigue es el que falta, aunque se esté mirando otro.
  // La clase no se marca terminada (#fin) mientras falte uno. También sin nada registrado.
  const actual = (page) => page.evaluate(() => document.querySelector(".gufa-paso.actual")?.dataset.paso);
  const salteado = await abrir("antes", hecha(P1.filter((x) => x !== "autoevaluacion"), 1));
  await abrirClase(salteado);
  assert.equal(await salteado.locator('.gufa-paso[data-paso="autoevaluacion"]').isVisible(), true, `${donde}: el que falta se ve`);
  assert.equal(await actual(salteado), "autoevaluacion", `${donde}: el paso que sigue es el que falta`);
  assert.equal(await salteado.locator("#fin").isVisible(), false, `${donde}: no está terminada`);
  await salteado.locator('.gufa-paso[data-paso="entrega"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
  assert.equal(await actual(salteado), "autoevaluacion", `${donde}: mirar otro paso no saltea el que falta`);
  await cerrar(salteado);
  // Desde uno hecho, el paso que sigue es el primero sin hacer, aunque esté antes de lo que se mira. Uno nuevo que es
  // una lectura se completa al llegar a él.
  const vuelve = await abrir("despues", hecha(P1, 6));
  await abrirClase(vuelve);
  assert.equal(await actual(vuelve), "x", `${donde}: el nuevo es una lectura y es el que falta`);
  await completar(vuelve, "x");
  try {
    await vuelve.waitForFunction(() => document.querySelector(".gufa-paso.actual")?.dataset.paso === "y", null, { timeout: 5000 });
  } catch {
    assert.equal(await actual(vuelve), "y", `${donde}: el siguiente que falta`);
  }
  await cerrar(vuelve);

  // La pestaña de antes, abierta cuando salió el cambio. Con los otros pasos de antes, terminarla ahí vale.
  const vieja = await abrir("antes", hecha(P1.slice(0, -1), 6));
  await abrirClase(vieja);
  await version(vieja, "despues");
  await completar(vieja, "entrega");
  assert.deepEqual((await leer(vieja, MARCA)).marcas.map(({ version, aca }) => [version, aca]), [["1.0.0", ["entrega"]]], `${donde}: la marca`);
  await sinMarcaDelTramo(vieja, "la terminó en la página de antes");
  await ver(vieja, "la terminó en la página de antes", true, t.dos, 7, t.etiqueta);
  // Casi toda después del cambio y en la misma página, también.
  const entera = await abrir("antes", hecha(["autoevaluacion"], 6));
  await abrirClase(entera);
  await version(entera, "despues");
  for (const p of P1.filter((x) => x !== "autoevaluacion")) await completar(entera, p);
  await sinMarcaDelTramo(entera, "la hizo en la página de antes");
  await ver(entera, "la hizo en la página de antes", true, t.dos, 7, t.etiqueta);
  await cerrar(entera);
  const casi = hecha(P1.filter((x) => !["error", "entrega"].includes(x)), 6);
  // Repartida entre dos pestañas de antes, o recargando entre medio, no consta en ninguna que la haya terminado.
  for (const recarga of [false, true]) {
    const uno = await abrir("antes", casi);
    await abrirClase(uno);
    await completar(uno, "error");
    const dos = recarga ? uno : vigilar(await uno.context().newPage());
    await abrirClase(dos);
    await version(dos, "despues");
    await completar(dos, "entrega");
    await sinMarcaDelTramo(dos, "repartida");
    await ver(dos, recarga ? "recargó la de antes" : "entre dos pestañas de antes", false, t.falta, 7);
    await cerrar(uno);
  }

  // Al completar el último paso, la página le pregunta al sitio qué pasos pide hoy la clase. Todos los pasos de estos casos tienen fecha de después
  // del corte, así que sin esa respuesta no la conservan.
  const PLANES = "**/medios/planes.json", tarde = hecha(P1.filter((x) => !["error", "entrega"].includes(x)), 1);
  const vigentes = async (page) => ((await leer(page, MARCA))?.marcas ?? []).map((m) => m.vigente === true);
  const consta = (page, que) => page.waitForFunction((k) => JSON.parse(localStorage.getItem(k) ?? "{}").marcas?.some((m) => m.vigente), MARCA).catch(() => assert.fail(`${donde}: ${que}: no quedó que el plan era el vigente`));
  const pedidos = (page) => { const xs = []; page.context().on("request", (q) => { if (q.url().includes("planes.json")) xs.push([q.method(), new URL(q.url()).pathname + new URL(q.url()).search, q.postData()]); }); return xs; };
  /** Con todo menos el último hecho, y recargada: lo de antes ya no consta que se haya hecho en esa página. */
  const porTerminar = async () => {
    const page = await abrir("antes", tarde), xs = pedidos(page);
    await abrirClase(page);
    await completar(page, "error");
    await abrirClase(page);
    assert.deepEqual([xs, await leer(page, MARCA)], [[], null], `${donde}: abrir y completar otro paso no pregunta ni guarda nada`);
    return { page, xs };
  };
  const conservaDespues = async (page, caso, conserva, aviso = conserva ? t.dos : t.falta, hechos = 7, etiqueta = t.etiqueta) => {
    await version(page, "despues");
    await sinMarcaDelTramo(page, caso);
    await ver(page, caso, conserva, aviso, hechos, conserva ? etiqueta : null);
  };
  const conRed = await porTerminar();
  await completar(conRed.page, "entrega");
  await consta(conRed.page, "con el plan vigente");
  assert.deepEqual(conRed.xs, [["GET", "/medios/planes.json", null]], `${donde}: un solo pedido, igual para todas las clases`);
  const conEvidencia = await todo(conRed.page);
  await abrirClase(conRed.page);
  assert.deepEqual([await todo(conRed.page), conRed.xs.length], [conEvidencia, 1], `${donde}: volver a abrirla no pregunta ni guarda nada`);
  await conservaDespues(conRed.page, "la terminó con el plan vigente", true);
  assert.equal(conRed.xs.length, 1, `${donde}: tampoco después del cambio`);
  // En otro dispositivo, que tenía una parte: la recibe y la conserva.
  await ir(conRed.page, "mi-avance/");
  await conRed.page.locator("[data-crear]").click();
  await conRed.page.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const suLink = await conRed.page.locator("[data-link]").inputValue(), segundo = await abrir("despues", tarde);
  await ir(segundo, "mi-avance/");
  await segundo.locator("#recuperar-link").fill(suLink);
  await Promise.all([segundo.waitForEvent("load"), segundo.locator("#recuperar-link").press("Enter")]);
  assert.deepEqual(await vigentes(segundo), [true], `${donde}: viaja`);
  await ver(segundo, "la terminó con el plan vigente, en el otro dispositivo", true, t.dos, 7, t.etiqueta);
  await cerrar(conRed.page, segundo);

  // Una copia vieja de planes.json en el navegador: el cambio ya se publicó, y no se usa.
  // Interceptar pedidos apaga la caché del navegador: acá se deja de interceptar, y se comprueba que la copia se use si no se pide lo contrario. El
  // WebKit de Playwright no la vuelve a prender, así que la copia vieja se prueba en Chromium.
  const copia = await porTerminar(), pedir = () => copia.page.evaluate(() => fetch("/medios/planes.json").then((r) => r.text()));
  await copia.page.context().unroute("**/*");
  const vieja0 = await pedir();
  await version(copia.page, "despues");
  if (donde.startsWith("chromium")) assert.equal(await pedir(), vieja0, `${donde}: el navegador tiene la copia vieja`);
  const respondio = copia.page.waitForResponse(PLANES);
  await completar(copia.page, "entrega");
  await (await respondio).finished();
  await conservaDespues(copia.page, "con una copia vieja", false);
  assert.deepEqual(await vigentes(copia.page), [false], `${donde}: una copia vieja no cuenta`);
  await cerrar(copia.page);

  // Sin red, o con una respuesta que no sirve: el paso se guarda igual, sin la evidencia.
  for (const [caso, responder] of [["sin red", (x) => x.abort()], ["error del servidor", (x) => x.fulfill({ status: 503, body: "{}" })], ["otra cosa en vez de los planes", (x) => x.fulfill({ status: 200, contentType: "text/html", body: "<p>Hola</p>" })]]) {
    const { page, xs } = await porTerminar();
    await page.route(PLANES, responder);
    await completar(page, "entrega");
    await page.locator("#fin").waitFor({ state: "visible" });
    await page.waitForLoadState("networkidle");
    assert.deepEqual([xs.length, await vigentes(page)], [1, [false]], `${donde}: ${caso}`);
    if (caso === "sin red") await conservaDespues(page, caso, false);
    await cerrar(page);
  }

  // Una respuesta que tarda no demora el guardado. Si llega después de 10 segundos, de recargar o de borrar el avance, no guarda nada; si en el medio se hizo otro
  // paso en otra pestaña, no lo pisa.
  for (const caso of ["tardó más de 10 segundos", "recargó", "borró el avance", "hizo otro paso"]) {
    const { page } = await porTerminar();
    let soltar, llego;
    const suelta = new Promise((ok) => { soltar = ok; }), pidio = new Promise((ok) => { llego = ok; });
    await page.route(PLANES, async (x) => { llego(); await suelta; await x.continue().catch(() => {}); });
    await completar(page, "entrega");
    await pidio;
    await page.locator("#fin").waitFor({ state: "visible" });
    assert.deepEqual(await vigentes(page), [false], `${donde}: ${caso}: el paso ya está guardado`);
    if (caso === "tardó más de 10 segundos") await page.waitForEvent("requestfailed", (q) => q.url().includes("planes.json"));
    if (caso === "recargó") await abrirClase(page);
    if (caso === "borró el avance") await page.evaluate((ks) => ks.forEach((k) => localStorage.removeItem(k)), [CLASE, MARCA]);
    if (caso === "hizo otro paso") {
      const nueva = vigilar(await page.context().newPage());
      await version(nueva, "despues");
      await abrirClase(nueva);
      await completar(nueva, "x");
      // El pedido salió antes del cambio, y lo que contesta es de entonces.
      await version(nueva, "antes");
    }
    const antes = await todo(page);
    soltar();
    if (caso === "hizo otro paso") {
      await consta(page, caso);
      assert.deepEqual((await leer(page, CLASE)).completos.sort(), [...P1, "x"].sort(), `${donde}: ${caso}: sigue hecho`);
      await conservaDespues(page, caso, true, t.uno, 8, t.etiqueta1);
    } else {
      await page.waitForLoadState("networkidle");
      assert.deepEqual(await todo(page), antes, `${donde}: ${caso}: la respuesta tardía no guarda nada`);
    }
    await cerrar(page);
  }

  // El encabezado llega y el cuerpo tarda, y en el medio cambia lo guardado: se borra el avance, o llega otra marca. No se escribe lo de antes.
  for (const caso of ["se borró el avance", "llegó una marca nueva"]) {
    const { page } = await porTerminar(), id = `${donde}-${caso}`.replace(/\W+/g, "-");
    await page.context().addCookies([{ name: "demora", value: id, url: base }]);
    const encabezado = page.waitForResponse(PLANES);
    await completar(page, "entrega");
    const respuesta = await encabezado, [suya] = (await leer(page, MARCA)).marcas, nueva = { ...suya, aca: ["error"], fecha: hace(0) };
    if (caso === "se borró el avance") await page.evaluate((ks) => ks.forEach((k) => localStorage.removeItem(k)), [CLASE, MARCA]);
    else await poner(page, { [MARCA]: { marcas: [nueva, suya] } });
    const antes = await todo(page);
    demoradas.get(id)();
    await respuesta.finished();
    if (caso === "se borró el avance") {
      await page.waitForTimeout(300);
      assert.deepEqual(await todo(page), antes, `${donde}: ${caso} mientras llegaba el cuerpo: no vuelve`);
    } else {
      await consta(page, caso);
      assert.deepEqual((await leer(page, MARCA)).marcas, [nueva, { ...suya, vigente: true }], `${donde}: ${caso} mientras llegaba el cuerpo: no se pierde`);
    }
    await cerrar(page);
  }

  // Plan mixto: con el cambio publicado, en la página nueva hizo uno nuevo y uno de los de antes. Terminarla en una pestaña vieja no alcanza. Si el
  // sitio vuelve al plan de antes y la termina ahí, sí, aunque después vuelva el cambio.
  for (const vuelve of [false, true]) {
    const p = await abrir("antes", tarde);
    await abrirClase(p);
    const nueva = vigilar(await p.context().newPage());
    await version(nueva, "despues");
    await abrirClase(nueva);
    for (const x of ["x", "error"]) await completar(nueva, x);
    if (vuelve) {
      await version(p, "antes");
      await abrirClase(p);
    } else await p.evaluate(() => dispatchEvent(new Event("gufa:avance")));
    await p.waitForFunction(() => document.querySelector(".gufa-paso.actual")?.dataset.paso === "entrega");
    const responde = p.waitForResponse(PLANES);
    await completar(p, "entrega");
    await (await responde).finished();
    if (vuelve) await consta(p, "volvió al plan de antes");
    await conservaDespues(p, vuelve ? "terminó cuando el sitio volvió al plan de antes" : "plan mixto", vuelve, vuelve ? t.uno : t.falta1, 8, t.etiqueta1);
    if (!vuelve) assert.deepEqual(await vigentes(p), [false], `${donde}: plan mixto`);
    await cerrar(p);
  }

  // Dos dispositivos, con la llave: en uno la terminó en la página de antes y en el otro no había hecho nada.
  await ir(vieja, "mi-avance/");
  await vieja.locator("[data-crear]").click();
  await vieja.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const link = await vieja.locator("[data-link]").inputValue(), marcas = await leer(vieja, MARCA);
  const recuperar = async (p) => {
    await ir(p, "mi-avance/");
    await p.locator("#recuperar-link").fill(link);
    await Promise.all([p.waitForEvent("load"), p.locator("#recuperar-link").press("Enter")]);
  };
  const otro = await abrir("despues");
  await recuperar(otro);
  assert.deepEqual(await leer(otro, MARCA), marcas, `${donde}: la marca viaja`);
  await ver(otro, "en el otro dispositivo", true, t.dos, 7, t.etiqueta);
  // Uno con el sitio de antes la recibe, y no la rompe ni la pierde.
  const cliente = await abrir("antes", hecha(["previa"], 1));
  await recuperar(cliente);
  await abrirClase(cliente);
  assert.equal(await cliente.locator(".gufa-paso.completo").count(), 7, `${donde}: el sitio de antes la muestra terminada`);
  assert.deepEqual(await leer(cliente, MARCA), marcas, `${donde}: el sitio de antes no toca la marca`);
  await cerrar(cliente, otro, vieja);
  // La de antes recibe el último paso de otro dispositivo sin haberlo hecho ahí: no marca nada.
  const recibe = await abrir("antes", casi);
  await abrirClase(recibe);
  await completar(recibe, "error");
  await recibe.evaluate(([k, f]) => {
    const e = JSON.parse(localStorage.getItem(k));
    e.completos.push("entrega");
    e.fechas.entrega = f;
    localStorage.setItem(k, JSON.stringify(e));
    dispatchEvent(new Event("gufa:avance"));
  }, [CLASE, hace(0)]);
  await recibe.waitForFunction(() => document.querySelectorAll(".gufa-paso.completo").length === 7);
  assert.equal(await leer(recibe, MARCA), null, `${donde}: recibir el último paso no es terminarla`);
  await version(recibe, "despues");
  await sinMarcaDelTramo(recibe, "recibió el último paso");
  await ver(recibe, "recibió el último paso", false, t.falta, 7);
  await cerrar(recibe);

  // La prueba del tramo pregunta por lo que enseñan los nuevos, y no la aprobó.
  const examen = await abrir("despues", hecha(P1, 6, `gufa:${CAMINO}:examen/01`));
  await ir(examen, `${CAMINO}/tramos/examen/01/`);
  await examen.waitForFunction((x) => document.querySelector("#sumados")?.textContent === x, t.prueba);
  await sinDesborde(examen, `${donde}, la que entra en la prueba`);
  // La aprobó en otro dispositivo, y llega con la clase abierta: ya no le recomienda hacerlos antes de rendir.
  await poner(examen, { [`gufa:${CAMINO}:examen/evaluacion`]: { intentos: [{ fecha: hace(1), puntaje: 4, total: 4, aprueba: 3, aprobado: true }] } });
  await examen.evaluate(() => dispatchEvent(new Event("gufa:avance")));
  await examen.waitForFunction((x) => document.querySelector("#sumados")?.textContent === x, t.dos).catch(async () => assert.equal(await examen.locator("#sumados").textContent(), t.dos, `${donde}: llegó la aprobación`));
  await cerrar(examen);

  assert.deepEqual(errores, [], donde);
  console.log(`ok una clase terminada lo sigue estando aunque se le sumen pasos (${donde})`);
}
