// Prueba en Chromium y WebKit las versiones de la evaluación de un tramo (docs/evaluacion.md, «Versiones de la evaluación»):
// quien hizo algo con la evaluación anterior conserva lo aprobado, sus frases y su borrador, y sabe qué cubría su prueba.
// Arma aparte la base de ejemplo dos veces: «antes», sin versiones, y «hoy», con la lista cambiada y una prueba que mide más.
// Los dos salen por la misma dirección, así «antes» es también una pestaña vieja y el otro dispositivo sin actualizar.
// Uso: node tools/probar-versiones.mjs [carpeta con «antes» y «hoy» ya armados, o donde armarlos] [motor]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { huellaJson, huellaMd } from "./idiomas.mjs";
import { versionar } from "./versionar-evaluacion.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { jsonEnScript } from "../site/src/lib/json-en-script.ts";

const [armado, soloMotor] = process.argv.slice(2);
const dir = armado ? resolve(armado) : mkdtempSync(join(raiz, "site", "dist-prueba-"));
const TRAMO = "materias/leer", DIST = { antes: join(dir, "dist-antes"), hoy: join(dir, "dist-hoy") };

// La lista de antes: 0 y 1 (lo que dice), 2 (destacado), 3 y 4 (verificar). La de hoy da vuelta las dos primeras, suma una casilla
// en «Verificar» y saca la de descartar.
const ANTES = {
  es: ["Señalé una frase que el aviso dice de forma explícita.", "Nombré algo que el aviso da por supuesto.", "Dije qué pasaría si lo supuesto no fuera cierto.", "Dije qué dato confirmaría una afirmación del aviso.", "Dije qué dato la descartaría."],
  en: ["I pointed to a sentence the notice states explicitly.", "I named something the notice takes for granted.", "I said what would happen if the assumption were not true.", "I said what evidence would confirm a claim in the notice.", "I said what evidence would rule it out."],
};
const NUEVA = { es: "Dije quién podría darme ese dato (ficticia).", en: "I said who could give me that evidence (fictional)." };
const HOY = ["c02", "c01", "c03", "c06", "c04"]; // en este orden, y con esta posición

function armar() {
  const base = join(dir, "base"), tramo = join(base, TRAMO), lista = (l) => join(tramo, `evaluacion/lista${l === "en" ? ".en" : ""}.md`);
  const caja = (texto, id) => `- [ ] ${texto}${id ? ` <!-- ${id} -->` : ""}`;
  /** Cambia las listas y rehace la huella de la traducción, como lo haría quien edita. */
  const editar = (fn) => {
    const es = fn(readFileSync(lista("es"), "utf8"), "es");
    writeFileSync(lista("es"), es);
    writeFileSync(lista("en"), fn(readFileSync(lista("en"), "utf8"), "en").replace(/^original: .*$/m, `original: ${huellaMd(es)}`));
  };
  const prueba = (fn) => {
    const f = join(tramo, "materia.json"), x = JSON.parse(readFileSync(f, "utf8"));
    fn(x.evaluacion.verdadero_falso);
    writeFileSync(f, `${JSON.stringify(x, null, 2)}\n`);
  };
  const construir = (cual) => {
    const env = { ...process.env, CAMINOS: join(raiz, "tools/ejemplo"), BASES: base, CAPSULAS: "", ATAJOS: "" };
    for (const v of ["CARRERAS", "CONTENT_DIR"]) delete env[v];
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", DIST[cual]], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  };
  cpSync(join(raiz, "tools/ejemplo-base"), base, { recursive: true });
  // Antes, el banco era solo de un criterio.
  const banco = ["", ".en"].map((l) => join(tramo, `evaluacion/verdadero-falso${l}.json`)), entero = banco.map((f) => readFileSync(f, "utf8"));
  const [es, en] = entero.map((x) => JSON.parse(x));
  es.preguntas = es.preguntas.filter((x) => x.id.startsWith("vf-dice-"));
  en.preguntas = Object.fromEntries(Object.entries(en.preguntas).filter(([id]) => id.startsWith("vf-dice-")));
  en.original = huellaJson("autoevaluacion", es);
  [es, en].forEach((x, i) => writeFileSync(banco[i], JSON.stringify(x)));
  prueba((vf) => { vf.por_criterio = 3; vf.aprueba = 2; vf.criterios = vf.criterios.slice(0, 1); });
  // La de antes nombra todas las clases del plan, que es lo mismo que no ponerlas.
  const nombrarlas = (si) => { const f = join(tramo, "materia.json"), x = JSON.parse(readFileSync(f, "utf8")); if (si) x.evaluacion.clases = x.clases.map((c) => c.numero); else delete x.evaluacion.clases; writeFileSync(f, `${JSON.stringify(x, null, 2)}\n`); };
  nombrarlas(true);
  construir("antes");
  // Los ids y la primera versión, sin cambiar qué se pide.
  editar((md, l) => ANTES[l].reduce((s, x, i) => s.replace(caja(x), caja(x, `c0${i + 1}`)), md));
  assert.equal(versionar(tramo).versiones.length, 1);
  assert.equal(versionar(tramo), null, "sin cambios no hay otra versión");
  editar((md, l) => {
    const [a, b, , d, e] = ANTES[l].map((x, i) => caja(x, `c0${i + 1}`));
    return md.replace(`${a}\n${b}`, `${b}\n${a}`).replace(d, `${caja(NUEVA[l], "c06")}\n${d}`).replace(`\n${e}`, "");
  });
  nombrarlas(false);
  banco.forEach((f, i) => writeFileSync(f, entero[i]));
  prueba((vf) => { vf.por_criterio = 2; vf.aprueba = 3; vf.criterios.push({ prefijo: "vf-ver", nombre: "Verificar", clases: [1] }); });
  const { sin_version, versiones } = versionar(tramo);
  assert.deepEqual([sin_version, versiones.map((v) => v.version), versiones[1].ids], ["1", ["1", "2"], HOY]);
  construir("hoy");
}

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
let srv;
try {
  if (!existsSync(DIST.hoy)) armar();
  if (soloMotor !== "armar") {
    srv = createServer((req, res) => {
      const sitio = DIST[req.headers["x-sitio"]] ?? DIST.hoy;
      let f = join(sitio, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (f.startsWith(sitio) && existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
      if (!f.startsWith(sitio) || !existsSync(f)) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TIPOS[extname(f)] ?? "application/octet-stream", "cache-control": "no-store" });
      createReadStream(f).pipe(res);
    });
    await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    const base = `http://127.0.0.1:${srv.address().port}`;
    for (const motor of [chromium, webkit].filter((m) => !soloMotor || m.name() === soloMotor)) {
      const navegador = await motor.launch();
      try {
        await Promise.all([["", 390], ["/en", 1280]].map(([pre, ancho]) => probar(navegador, base, pre, ancho, `${motor.name()} ${pre ? "en" : "es"} ${ancho}px`)));
      } finally {
        await navegador.close();
      }
    }
  }
} finally {
  srv?.close();
  if (!armado) rmSync(dir, { recursive: true, force: true });
}

async function probar(navegador, base, pre, width, caso) {
  const en = pre === "/en", errores = [], atender = apiFalsa(base), CLAVE = "gufa:comunes-ficticias:leer/evaluacion";
  const EVALUARTE = "ejemplo/tramos/leer/evaluarte/", PRUEBA = "ejemplo/tramos/leer/evaluacion/?completa", AVANCE = "mi-avance/";
  const DIA = 86_400_000, hace = (dias) => new Date(Date.now() - dias * DIA).toISOString();
  const DICE = {
    anterior: en ? "Test passed\u00a0· class 1. What was added later hasn’t been assessed." : "Prueba aprobada\u00a0· clase 1. Lo que se sumó después no está evaluado.",
    desconocida: en ? /Test passed\. There’s no record of which version you took, so what’s in it today may not have been assessed\./ : /Prueba aprobada\. No quedó registrado con qué versión, así que lo de hoy puede no estar evaluado\./,
    // Con el tramo sin aprobar: se conserva, y falta la de hoy.
    falta: en ? "Test passed\u00a0· class 1. It’s kept, but what was added later hasn’t been assessed: to pass the stage, you also need to pass the current test." : "Prueba aprobada\u00a0· clase 1. Se conserva, pero lo que se sumó después no está evaluado: para aprobar el tramo, también tenés que aprobar la prueba actual.",
    desconocidaFalta: en ? "It’s kept, but to pass the stage you also need to pass the current test." : "Se conserva, pero para aprobar el tramo también tenés que aprobar la prueba actual.",
    actual: en ? "You can take the current test if you like. If you don’t pass, you keep what you already have." : "Si querés, podés hacer la prueba actual. Si no la aprobás, no perdés lo que ya tenés.",
    cambio: en ? "A box was added after you did this criterion." : "Se sumó una casilla después de que hiciste este criterio.",
    cambios: en ? "2 boxes were added after you did this criterion." : "Se sumaron 2 casillas después de que hiciste este criterio.",
    noCambia: en ? " Your pass doesn’t change." : " Tu aprobado no cambia.",
    suelta: en ? "This sentence is for a box or a case that is no longer here:" : "Esta frase es de una casilla o de un caso que ya no está:",
    sueltas: en ? "These sentences are for boxes or cases that are no longer here:" : "Estas frases son de casillas o de casos que ya no están:",
    sueltaNota: en ? "It stays saved so you can look back at it, until you use “Clear the checklist”, which deletes it too. If you do a new case, write another one using that case’s facts." : "Queda guardada para que la consultes, hasta que uses «Vaciar la lista», que también la borra. Si hacés un caso nuevo, escribí otra con los datos de ese caso.",
    sueltasNota: en ? "They stay saved so you can look back at them, until you use “Clear the checklist”, which deletes them too. If you do a new case, write new ones using that case’s facts." : "Quedan guardadas para que las consultes, hasta que uses «Vaciar la lista», que también las borra. Si hacés un caso nuevo, escribí otras con los datos de ese caso.",
    sinRegistro: en ? "Test passed with an earlier version. It’s kept, but there’s no record of which classes it covered: to pass the stage, you also need to pass the current test." : "Prueba aprobada con una versión anterior. Se conserva, pero no quedó registrado qué clases cubría: para aprobar el tramo, también tenés que aprobar la prueba actual.",
    mas: en ? "Test passed with an earlier version. The current one adds nothing new, so you don’t need to take it." : "Prueba aprobada con una versión anterior. La actual no suma nada nuevo, así que no hace falta que la hagas.",
    nuevo: en ? "This criterion was added after you did the assessment." : "Este criterio se sumó después de que hiciste la evaluación.",
    ir: en ? "Take the stage quiz" : "Hacer la prueba del tramo", repasar: en ? "Take it again to review" : "Volver a hacerla para repasar",
  };
  const pagina = async (contexto, sitio = "hoy") => {
    const page = await contexto.newPage();
    if (sitio !== "hoy") await page.setExtraHTTPHeaders({ "x-sitio": sitio });
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(e.message));
    return page;
  };
  /** Un navegador nuevo con datos guardados. */
  const abrir = async (datos = {}, sitio = "hoy") => {
    const contexto = await navegador.newContext({ viewport: { width, height: 800 } });
    await contexto.route("**/*", atender);
    const page = await pagina(contexto, sitio);
    await page.goto(`${base}/robots.txt`);
    await page.evaluate((x) => { for (const [k, v] of Object.entries(x)) localStorage.setItem(k, JSON.stringify(v)); }, datos);
    return page;
  };
  const ir = (page, ruta) => page.goto(`${base}${pre}/${ruta}`);
  const leer = (page, parte) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), `${CLAVE}${parte ? `:${parte}` : ""}`);
  const frase = (n) => `mi frase ${n}`;
  const intento = (letra, dias, casillas = [0, 1, 3, 4], mas = {}) => ({ id: `viejo-${letra}`, caso: letra, fecha: hace(dias), casillas: Object.fromEntries(casillas.map((n) => [n, frase(n)])), confianza: [3, 3], cubre: "todo", ...mas });
  const vieja = { fecha: hace(20), puntaje: 3, total: 3, aprueba: 2, criterios: 1, minimo: 1, cubre: "todo", aprobado: true };
  const APROBO = { [CLAVE]: { intentos: [vieja] }, [`${CLAVE}:intentos`]: { intentos: [intento("A", 18), intento("A2", 15)] } };
  /** El aviso de la prueba va justo después de la línea del último intento, en la página y a la vista. Sin intento, va igual. */
  const despuesDelIntento = async (page, que, conIntento) => {
    assert.deepEqual([await page.locator("#vf-ultimo").isVisible(), await page.locator("#vf-ultimo + #vf-version").isVisible()], [conIntento, true], `${caso}: ${que}: el último intento y después el aviso`);
    // De arriba abajo y con aire: el botón, el intento y el aviso.
    const cajas = await Promise.all(["#vf-ir", ...(conIntento ? ["#vf-ultimo"] : []), "#vf-version"].map((x) => page.locator(x).boundingBox()));
    cajas.slice(1).forEach((c, i) => assert.ok(c.y - cajas[i].y - cajas[i].height >= 8, `${caso}: ${que}: el aire entre el botón, el intento y el aviso: ${JSON.stringify(cajas)}`));
  };
  /** Si Evaluarte y Mi avance dicen que aprobó, y qué dicen de su prueba. */
  const estado = async (page, que, aprobado, aviso) => {
    // La página del camino dice lo mismo y no guarda nada.
    const guardado = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes("/evaluacion")).sort()));
    const antes = await guardado();
    await ir(page, "ejemplo/");
    const hecho = page.locator('.gufa-camino-tramo[data-tramo="leer"] .gufa-camino-tramo-hecho');
    await hecho.waitFor({ state: "attached" });
    assert.equal(await hecho.isVisible(), aprobado, `${caso}: ${que}: la página del camino`);
    assert.equal(await guardado(), antes, `${caso}: ${que}: la página del camino no guarda`);
    await ir(page, EVALUARTE);
    const caja = page.locator("#evaluarte-estado");
    await caja.waitFor({ state: "visible" });
    assert.equal(await caja.evaluate((x) => x.classList.contains("ok")), aprobado, `${caso}: ${que}: Evaluarte: ${await caja.textContent()}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: ${que}: se desborda`);
    const version = page.locator("#vf-version"), dice = (await version.textContent()).trim();
    assert.equal(await version.isVisible(), !!aviso, `${caso}: ${que}: «${dice}»`);
    if (aviso) await despuesDelIntento(page, que, !!(await leer(page))?.intentos?.length);
    await ir(page, AVANCE);
    await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
    const cuadro = page.locator('.gufa-cuadro[data-id="leer"]').first(), etiqueta = await cuadro.getAttribute("aria-label");
    assert.equal(await cuadro.evaluate((x) => x.classList.contains("aprobada")), aprobado, `${caso}: ${que}: Mi avance: ${etiqueta}`);
    for (const texto of [dice, etiqueta]) {
      assert.equal(texto.includes(DICE.actual), !!aviso && aprobado, `${caso}: ${que}: ${texto}`);
      if (aviso) typeof aviso === "string" ? assert.ok(texto.includes(aviso), `${caso}: ${que}: ${texto}`) : assert.match(texto, aviso, `${caso}: ${que}`);
    }
  };
  const rendir = async (page, bien) => {
    await ir(page, PRUEBA);
    await page.locator("#vf.listo").waitFor();
    for (const li of await page.locator(".gufa-vf-afirmacion:visible").all()) await li.locator(`input[value="${bien ? await li.getAttribute("data-correcta") : 2}"]`).check();
    await page.locator("#vf-corregir").click();
    await page.locator("#vf-resultado").waitFor({ state: "visible" });
  };
  /** Marca casillas con su frase en la página abierta y guarda el intento. */
  const cotejar = async (page, letra, posiciones) => {
    await page.locator("#lista-caso").selectOption(letra);
    for (const n of posiciones) await page.locator(`[data-frase="${n}"]`).fill(`nueva ${n}`);
    await page.locator("#lista-guardar").click();
    await page.locator("#lista-resultado").waitFor({ state: "visible" });
  };

  // Quien ya había aprobado: abra primero la página que abra, sigue aprobado y la marca queda guardada, una sola vez. Lo que
  // había guardado no se toca.
  const [A, B, C] = await Promise.all([AVANCE, EVALUARTE, PRUEBA].map(async (primera) => {
    const p = await abrir(APROBO);
    await (primera === PRUEBA ? rendir(p, false) : ir(p, primera)); // la prueba guarda la marca al corregir
    await p.waitForFunction((k) => localStorage.getItem(k) !== null, `${CLAVE}:aprobada`);
    const marcas = await leer(p, "aprobada");
    assert.deepEqual([marcas.marcas.length, marcas.marcas[0].fecha, marcas.marcas[0].prueba.total], [1, APROBO[`${CLAVE}:intentos`].intentos[1].fecha, 3], `${caso}: ${primera}`);
    await estado(p, `primero ${primera}`, true, DICE.anterior);
    assert.deepEqual(await leer(p, "aprobada"), marcas, `${caso}: ${primera}: la marca no cambia`);
    assert.deepEqual(await leer(p, "intentos"), APROBO[`${CLAVE}:intentos`], `${caso}: ${primera}: los intentos no se tocan`);
    return p;
  }));

  // Si solo queda la aprobación guardada, sin el intento, el aviso se muestra igual.
  const G = await abrir({ [`${CLAVE}:aprobada`]: await leer(A, "aprobada") });
  await estado(G, "sin la línea del intento", true, DICE.anterior);
  await G.context().close();

  // El intento de antes, con la lista de hoy: lo que mide igual queda logrado y lo que sumó una casilla, sin juzgar.
  await ir(B, EVALUARTE);
  const niveles = (p) => p.locator("#lista-resultado tbody tr td:nth-of-type(1)").allTextContents();
  assert.deepEqual(await niveles(B), [en ? "achieved" : "logrado", DICE.cambio + DICE.noCambia], `${caso}: los niveles del intento de antes`);
  /** En un celu de cualquier ancho, la tabla de los niveles entra en su recuadro. */
  const entra = async (p, que) => {
    for (const ancho of [320, 375, 416, 430, 480, 481, 540]) {
      await p.setViewportSize({ width: ancho, height: 800 });
      const [borde, tabla] = await Promise.all(["#lista-resultado", "#lista-resultado table"].map((x) => p.locator(x).evaluate((e) => e.getBoundingClientRect().right)));
      assert.ok(tabla <= borde - 8, `${caso}: ${que}: a ${ancho} px, la tabla de los niveles se sale del recuadro: ${tabla} de ${borde}`);
    }
    await p.setViewportSize({ width, height: 800 });
  };
  await entra(B, "una casilla");
  await C.context().close();

  // Sin haber aprobado, no habla del aprobado. Al aprobar en otra pestaña o dispositivo, lo suma sin recargar.
  const N = await abrir({ [`${CLAVE}:intentos`]: APROBO[`${CLAVE}:intentos`] });
  await ir(N, EVALUARTE);
  assert.equal((await niveles(N))[1], DICE.cambio, `${caso}: sin aprobar`);
  await N.evaluate(([k, v]) => { localStorage.setItem(k, JSON.stringify(v)); dispatchEvent(new Event("gufa:avance")); }, [CLAVE, APROBO[CLAVE]]);
  assert.equal((await niveles(N))[1], DICE.cambio + DICE.noCambia, `${caso}: aprobó con la página abierta`);
  // Con otra historia, cambiada en la página: se sumaron dos casillas y a la prueba solo se le sacó algo.
  let sacar = [];
  await N.route(`**/${EVALUARTE}`, async (ruta) => {
    const r = await ruta.fetch(), html = await r.text();
    await ruta.fulfill({ response: r, body: html.replace(/(?<=<script[^>]* data-evaluacion-datos[^>]*>)[^<]*/, (x) => {
      const datos = JSON.parse(x), [antes, hoy] = datos.regla.posiciones.versiones;
      antes.criterios[1].logrado = ["c05"];
      antes.ids = antes.ids.map((id) => (sacar.includes(id) ? `x-${id}` : id));
      Object.assign(antes.prueba, { criterios: [...hoy.prueba.criterios, "vf-sacado"], clases: hoy.prueba.clases, sorteados: 1 });
      return jsonEnScript(datos);
    }) });
  });
  await N.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [`${CLAVE}:borrador`, { caso: "A", confianza: [], marcadas: [4], frases: { 4: frase(4) }, sueltas: ["otra frase"] }]);
  await ir(N, EVALUARTE);
  assert.equal((await niveles(N))[1], DICE.cambios + DICE.noCambia, `${caso}: dos casillas`);
  assert.equal(await N.locator("#vf-version").textContent(), DICE.mas, `${caso}: a la prueba solo se le sacó algo`);
  assert.equal(await N.locator("#lista-sueltas p:first-child").textContent(), DICE.sueltas, `${caso}: dos frases sin casilla`);
  assert.equal(await N.locator("#lista-sueltas ul + [data-nota]").textContent(), DICE.sueltasNota, `${caso}: qué hacer con las dos, debajo`);
  const acceso = (p) => p.locator("#vf-ir").evaluate((x) => [x.textContent, x.classList.contains("gufa-secundario")]);
  assert.deepEqual(await acceso(N), [DICE.repasar, true], `${caso}: hacerla de nuevo es para repasar`);
  // Y con el segundo criterio entero de después.
  sacar = ["c04", "c05"];
  await ir(N, EVALUARTE);
  assert.equal((await niveles(N))[1], DICE.nuevo + DICE.noCambia, `${caso}: un criterio nuevo`);
  await entra(N, "un criterio nuevo");
  await ir(B, EVALUARTE);
  assert.deepEqual(await acceso(B), [DICE.ir, false], `${caso}: si se sumó algo, el acceso de siempre`);
  await N.context().close();

  // Si no quedó registrado qué clases medía ninguna de las dos y la de hoy no sumó un criterio, lo dice, también sin el intento.
  for (const conIntento of [true, false]) {
    const S = await abrir(conIntento ? { [CLAVE]: APROBO[CLAVE] } : { [`${CLAVE}:aprobada`]: { marcas: [{ fecha: vieja.fecha, clases: [9], sinCubre: true, prueba: vieja }] } });
    await S.route(`**/${EVALUARTE}`, async (ruta) => {
      const r = await ruta.fetch(), html = await r.text();
      await ruta.fulfill({ response: r, body: html.replace(/(?<=<script[^>]* data-evaluacion-datos[^>]*>)[^<]*/, (x) => {
        const datos = JSON.parse(x), [antes, hoy] = datos.regla.posiciones.versiones;
        Object.assign(antes.prueba, { criterios: [...hoy.prueba.criterios, "vf-sacado"], sorteados: 1 });
        for (const v of [antes, hoy]) { delete v.clases; delete v.cubria; delete v.prueba.clases; }
        return jsonEnScript(datos);
      }) });
    });
    await ir(S, EVALUARTE);
    assert.equal(await S.locator("#vf-version").textContent(), DICE.sinRegistro, `${caso}: no quedó registrado qué clases cubría${conIntento ? "" : ", sin el intento"}`);
    await despuesDelIntento(S, "no quedó registrado qué clases cubría", conIntento);
    await S.context().close();
  }

  // La prueba de hoy: desaprobarla no saca nada y aprobarla saca el aviso, con lo aprobado de antes como estaba.
  await rendir(A, false);
  await estado(A, "desaprobó la de hoy", true, DICE.anterior);
  await rendir(A, true);
  assert.deepEqual((await leer(A)).intentos.map((i) => i.version), [undefined, "2", "2"], `${caso}: cada intento dice su versión`);
  await estado(A, "aprobó la de hoy", true, undefined);

  // 23 de 28 no es ninguna de las dos: no se sabe qué medía.
  const D = await abrir({ ...APROBO, [CLAVE]: { intentos: [{ fecha: hace(20), puntaje: 24, total: 28, aprueba: 23, aprobado: true }] } });
  await estado(D, "de una versión desconocida", false, DICE.desconocida);
  assert.ok((await D.locator('.gufa-cuadro[data-id="leer"]').first().getAttribute("aria-label")).includes(DICE.desconocidaFalta), `${caso}: falta la de hoy`);
  assert.equal(await leer(D, "aprobada"), null, `${caso}: no se sabe si cubría lo que pedía alguna`);
  await D.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [`${CLAVE}:aprobada`, { marcas: [{ fecha: hace(18), sinCubre: true }] }]);
  await estado(D, "de una versión desconocida, con el tramo ya aprobado", true, DICE.desconocida);
  await D.context().close();

  // El caso con la lista de antes y la variante con la de hoy: no cumplen juntos ninguna de las dos, en ninguna página.
  const M = await abrir({ ...APROBO, [`${CLAVE}:intentos`]: { intentos: [intento("A", 18), intento("A2", 1, [0, 1, 3, 4], { id: "nuevo-A2~v2" })] } });
  await estado(M, "un caso de cada versión", false, DICE.falta);
  assert.equal(await leer(M, "aprobada"), null, `${caso}: no se guarda una aprobación`);
  await M.context().close();

  // El borrador de antes sigue en la lista de hoy, cada frase en su casilla. La de la que ya no está se lee aparte.
  const E = await abrir({ [`${CLAVE}:borrador`]: { caso: "A", consignas: { A: "0a1b2c3d" }, confianza: [2, 4], marcadas: [0, 3, 4], frases: { 0: frase(0), 3: frase(3), 4: frase(4) } } });
  const viejo = await leer(E, "borrador"), frases = (p) => p.locator("[data-frase]").evaluateAll((xs) => xs.map((x) => x.value));
  await ir(E, EVALUARTE);
  assert.deepEqual(await frases(E), ["", frase(0), "", "", frase(3)], `${caso}: las frases del borrador`);
  assert.deepEqual(await E.locator("#lista-sueltas li").allTextContents(), [frase(4)], `${caso}: la que ya no tiene casilla`);
  assert.equal(await E.locator("#lista-sueltas p:first-child").textContent(), DICE.suelta, `${caso}: una sola frase sin casilla`);
  assert.equal(await E.locator("#lista-sueltas ul + [data-nota]").textContent(), DICE.sueltaNota, `${caso}: qué hacer con esa, debajo`);
  assert.deepEqual([await E.locator("#lista-caso").inputValue(), await E.locator("[data-casilla]:checked").count()], ["A", 2], `${caso}: el caso y las marcas`);
  assert.ok(await E.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: el borrador se desborda`);
  // Una pestaña que quedó abierta con la página de antes escribe en su borrador, y la de hoy en el suyo. Lo de la otra se ve aparte.
  const vieja2 = await pagina(E.context(), "antes");
  await ir(vieja2, EVALUARTE);
  await E.locator('[data-frase="3"]').fill("de hoy");
  await vieja2.locator('[data-frase="1"]').fill("desde la pestaña vieja");
  await E.reload();
  assert.ok((await E.locator("#lista-apartes li").allTextContents()).includes("desde la pestaña vieja"), `${caso}: lo de la pestaña vieja, aparte`);
  assert.deepEqual(await frases(E), ["", frase(0), "", "de hoy", frase(3)], `${caso}: el borrador de hoy`);
  assert.deepEqual((await leer(E, "borrador:2")).consignas, { A: "0a1b2c3d" }, `${caso}: qué texto del caso se estaba resolviendo`);
  assert.deepEqual((await leer(E, "borrador")).frases, { ...viejo.frases, 1: "desde la pestaña vieja" }, `${caso}: el de antes`);
  // Las dos guardan un intento: cada uno se lee con su lista.
  await cotejar(vieja2, "A", [0, 1, 3, 4]);
  await cotejar(E, "A2", [0, 1, 3, 4]);
  const guardados = (await leer(E, "intentos")).intentos;
  assert.deepEqual(guardados.map((i) => [i.caso, /~v\d+$/.exec(i.id)?.[0]]), [["A", undefined], ["A2", "~v2"]], `${caso}: la versión va en el id`);
  assert.deepEqual(await frases(E), ["", "", "", "", ""], `${caso}: al guardar queda vacío`);
  await E.reload();
  assert.deepEqual(await frases(E), ["", "", "", "", ""], `${caso}: y el de antes no vuelve`);
  // La frase sin casilla no entró en el intento: sigue a la vista hasta que se vacíe la lista.
  assert.deepEqual(await E.locator("#lista-sueltas li").allTextContents(), [frase(4)], `${caso}: la frase sin casilla sigue`);
  await E.locator("#lista-vaciar").click();
  await E.reload();
  assert.deepEqual([await frases(E), await E.locator("#lista-sueltas").isVisible()], [["", "", "", "", ""], false], `${caso}: vaciar la saca`);
  assert.deepEqual(await niveles(E), en ? ["achieved", "achieved"] : ["logrado", "logrado"], `${caso}: el de hoy`);
  const historial = await E.locator("#lista-intentos li").allTextContents();
  assert.ok(historial.length === 2 && /2/.test(historial[0]) && /1/.test(historial[1]), `${caso}: ${historial}`);

  // Dos dispositivos con la misma llave, uno sin actualizar: los intentos de los dos llegan, y el de hoy conserva su versión.
  const sincronizar = async (page) => {
    await page.evaluate(() => localStorage.setItem("gufa-llave", JSON.stringify({ ...JSON.parse(localStorage.getItem("gufa-llave")), cuando: 0 })));
    await ir(page, EVALUARTE);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("gufa-llave")).cuando > 0);
  };
  await ir(E, AVANCE);
  await E.locator("[data-crear]").click();
  await E.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const link = await E.locator("[data-link]").inputValue();
  const F = await abrir({}, "antes");
  await ir(F, AVANCE);
  await F.locator("#recuperar-link").fill(link);
  await Promise.all([F.waitForEvent("load"), F.locator("#recuperar-link").press("Enter")]);
  await ir(F, EVALUARTE);
  await cotejar(F, "A2", [0, 1, 3, 4]);
  await sincronizar(F);
  await sincronizar(E);
  await E.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).intentos.length === 3, `${CLAVE}:intentos`);
  const juntos = (await leer(E, "intentos")).intentos;
  for (const i of guardados) assert.deepEqual(juntos.find((x) => x.id === i.id), i, `${caso}: con la llave, ${i.id} sigue igual`);
  assert.equal(juntos.filter((i) => /~v2$/.test(i.id)).length, 1, `${caso}: el del dispositivo sin actualizar es de la lista de antes`);

  // Lo que la mezcla no puede dar: sin haber aprobado ninguna prueba, los casos solos no aprueban.
  await estado(E, "con los casos y sin la prueba", false, undefined);
  // Salir borra también el borrador de hoy.
  await ir(E, AVANCE);
  await E.locator("[data-pedir=salir]").click();
  await Promise.all([E.waitForEvent("load"), E.locator("[data-confirmar=salir] [data-si]").click()]);
  assert.deepEqual(await E.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("/evaluacion"))), [], `${caso}: salir borra todo`);

  assert.deepEqual(errores, [], caso);
  for (const c of navegador.contexts().filter((c) => [A, B, E, F].some((p) => p.context() === c))) await c.close();
  console.log(`ok ${caso} (versiones de la evaluación)`);
}
