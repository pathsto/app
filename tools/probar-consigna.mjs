// Un caso cuyo texto se cambió por otro (docs/evaluacion.md, «Si cambia el texto de un caso»). Arma tres veces la base de ejemplo:
// «mismo», con otro A2 bajo el mismo id y la marca consigna_incierta; «nuevo», con el caso reemplazado por uno con id propio, A3, y
// «atrasada», como «nuevo», con otro texto también en A, marcado, y sin tocar la traducción.
// Un intento viejo avisa que no se sabe qué texto resolvió, uno de hoy no, y lo escrito para el caso que ya no está no se guarda con
// otro. Los datos son inventados.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan. Uso: node tools/probar-consigna.mjs [motor] [carpeta]
// carpeta: dónde armar los sitios, dentro del repo, y dejarlos; si ya están, los usa.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { huellaMd } from "./idiomas.mjs";
import { archivoServido } from "./servido.mjs";

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const TRAMO = "materias/leer", CLAVE = "gufa:comunes-ficticias:leer/evaluacion", BORRADOR = `${CLAVE}:borrador`, INTENTOS = `${CLAVE}:intentos`;
const DICE = {
  "": { aviso: "Este caso cambió y no quedó registrado qué versión resolviste: tus respuestas pueden ser de la anterior.", caso: "Caso A2. ", sueltas: "Estas frases son de casillas o de casos que ya no están:", nota: "Quedan guardadas para que las consultes, hasta que uses «Vaciar la lista», que también las borra. Si hacés un caso nuevo, escribí otras con los datos de ese caso." },
  "/en": { aviso: "This case has changed, and there’s no record of which version you solved: your answers may be from the earlier one.", caso: "Case A2. ", sueltas: "These sentences are for boxes or cases that are no longer here:", nota: "They stay saved so you can look back at them, until you use “Clear the checklist”, which deletes them too. If you do a new case, write new ones using that case’s facts." },
};

function armar(dir, sitio) {
  const base = join(dir, `contenido-${sitio}`), casos = (l) => join(base, TRAMO, `evaluacion/casos${l}.md`), plan = join(base, TRAMO, "materia.json");
  cpSync(join(raiz, "tools/ejemplo-base"), base, { recursive: true });
  const cambiar = (l, de, a) => {
    const antes = readFileSync(casos(l), "utf8"), texto = antes.replace(de, a);
    assert.notEqual(texto, antes, `${sitio}: el ejemplo ya no dice «${de}»`);
    writeFileSync(casos(l), sitio === "nuevo" ? texto.replace(/\bA2\b/g, "A3") : texto);
  };
  cambiar("", "La biblioteca escribió:", "El club de ajedrez escribió:");
  if (sitio === "atrasada") writeFileSync(casos(""), readFileSync(casos(""), "utf8").replace(/\bA2\b/g, "A3").replace("abre a las 7. ", "abre a las 8. "));
  else cambiar(".en", "The library wrote:", "The chess club wrote:");
  if (sitio !== "atrasada") writeFileSync(casos(".en"), readFileSync(casos(".en"), "utf8").replace(/^original: .*$/m, `original: ${huellaMd(readFileSync(casos(""), "utf8"))}`));
  const m = JSON.parse(readFileSync(plan, "utf8"));
  m.evaluacion.casos.pares = [sitio === "nuevo" ? { caso: "A", variante: "A3" } : sitio === "atrasada" ? { caso: "A", variante: "A3", consigna_incierta: ["A"] } : { caso: "A", variante: "A2", consigna_incierta: ["A2"] }];
  writeFileSync(plan, `${JSON.stringify(m, null, 2)}\n`);
  const env = { ...process.env, CAMINOS: join(raiz, "tools/ejemplo"), BASES: base, CAPSULAS: "", ATAJOS: "" };
  for (const v of ["CARRERAS", "CONTENT_DIR"]) delete env[v];
  execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", join(dir, `dist-${sitio}`)], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
}

const queda = process.argv[3] && resolve(process.argv[3]), dir = queda ?? mkdtempSync(join(raiz, "site", "dist-prueba-"));
try {
  mkdirSync(dir, { recursive: true });
  for (const sitio of ["mismo", "nuevo", "atrasada"]) if (!existsSync(join(dir, `dist-${sitio}`))) armar(dir, sitio);
  const srv = createServer((req, res) => {
    const archivo = archivoServido(join(dir, `dist-${/sitio=([a-z]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "mismo"}`), req.url);
    if (!archivo) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream", "cache-control": "no-store" });
    createReadStream(archivo).pipe(res);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  try {
    for (const motor of process.argv[2] ? [{ chromium, webkit }[process.argv[2]]] : [chromium, webkit]) {
      const navegador = await motor.launch();
      try {
        await Promise.all([["", 390], ["/en", 1280]].map(([pre, ancho]) => probar(navegador, `http://127.0.0.1:${srv.address().port}`, pre, ancho, `${motor.name()} ${pre || "/es"} ${ancho}px`)));
      } finally {
        await navegador.close();
      }
    }
  } finally {
    srv.close();
  }
} finally {
  if (!queda) rmSync(dir, { recursive: true, force: true });
}

async function probar(navegador, base, pre, width, caso) {
  const errores = [], atender = apiFalsa(base), dice = DICE[pre];
  const abrir = async (sitio = "mismo") => {
    const contexto = await navegador.newContext({ viewport: { width, height: 800 }, timezoneId: "America/Argentina/Buenos_Aires" });
    await contexto.route("**/*", atender);
    await contexto.addCookies([{ name: "sitio", value: sitio, url: base }]);
    const page = await contexto.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(e.message));
    return page;
  };
  const evaluarte = async (page) => { await page.goto(`${base}${pre}/ejemplo/tramos/leer/evaluarte/`); await page.locator("#evaluarte-estado").waitFor({ state: "visible" }); };
  const avance = async (page) => { await page.goto(`${base}${pre}/mi-avance/`); await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando")); };
  const leer = (page, k) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
  const poner = (page, k, v) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [k, v]);
  const avisaElUltimo = async (page) => { const p = page.locator("#lista-resultado-aviso"); return (await p.isVisible()) && (await p.textContent()); };
  const avisanLosIntentos = (page) => page.locator("#lista-intentos li").evaluateAll((x, aviso) => x.map((li) => li.textContent.endsWith(` ${aviso}`)), dice.aviso);
  const avisaElAvance = async (page) => { await avance(page); return page.locator(".gufa-demostrado-materia > .gufa-nota").allTextContents(); };
  const resolver = async (page, id, frase) => {
    await page.locator("#lista-caso").selectOption(id);
    await page.locator("textarea[data-frase]").first().fill(frase);
    await page.locator("#lista-guardar").click();
    await page.locator("#lista-resultado").waitFor({ state: "visible" });
  };
  const sinDesborde = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: se desborda`);

  // El archivo de la cuenta vieja, con un A2 y un A de antes: avisa solo el A2.
  const page = await abrir(), casillas = Object.fromEntries([0, 1, 2, 3, 4].map((n) => [n, `frase vieja ${n}`]));
  const viejo = (id, caso, fecha) => ({ carrera: "comunes-ficticias", materia: "leer", id, caso, version: "0.1.0", fecha, casillas, confianza: [3, 3], creado: fecha });
  const archivo = { exportado: "2026-12-17T20:00:00.000Z", alumno: { nombre: "ficticio", alta: "2026-12-10T00:00:00.000Z" }, pasos: [], entregas: [], desafios: [], respuestasVf: [], autoevaluaciones: [], intentos: [viejo("aaaaaaaa-0001", "A", "2026-12-12T15:00:00.000Z"), viejo("aaaaaaaa-0002", "A2", "2026-12-14T15:00:00.000Z")] };
  await avance(page);
  await Promise.all([page.waitForEvent("load"), page.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(archivo)) })]);
  await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
  assert.deepEqual(await avisaElAvance(page), [dice.caso + dice.aviso], `${caso}: Mi avance`);
  await evaluarte(page);
  const importados = await leer(page, INTENTOS);
  assert.deepEqual(importados.intentos.map((i) => [i.id, i.casillas]), [["aaaaaaaa-0001", casillas], ["aaaaaaaa-0002", casillas]], `${caso}: lo importado queda como estaba`);
  assert.equal(await avisaElUltimo(page), dice.aviso, `${caso}: el último intento`);
  assert.deepEqual(await avisanLosIntentos(page), [true, false], `${caso}: los intentos`);
  await sinDesborde(page);

  // Uno de hoy dice qué resolvió: no avisa, en un caso que cambió y en uno que no. El viejo sigue avisando.
  await resolver(page, "A2", "frase de hoy");
  assert.equal(await avisaElUltimo(page), false, `${caso}: el A2 de hoy se sabe cuál es`);
  assert.deepEqual(await avisanLosIntentos(page), [false, true, false], `${caso}: los tres intentos`);
  await resolver(page, "A", "frase de hoy");
  assert.equal(await avisaElUltimo(page), false, `${caso}: el caso A no cambió`);
  const hoy = (await leer(page, INTENTOS)).intentos.slice(2), consignas = JSON.parse(await page.locator("[data-evaluacion-datos]").textContent()).casos;
  assert.deepEqual(hoy.map((i) => /~c([0-9a-f]{8})$/.exec(i.id)?.[1]), ["A2", "A"].map((id) => consignas.find((c) => c.id === id).consigna), `${caso}: cada uno con la huella de su caso`);
  assert.deepEqual((await leer(page, INTENTOS)).intentos.slice(0, 2), importados.intentos, `${caso}: los viejos no se tocan`);
  assert.equal((await avisaElAvance(page)).length, 1, `${caso}: Mi avance avisa una sola vez por caso`);

  // Un borrador de antes de que se guardara la huella no dice cuál es, y uno que la tiene conserva la suya. Tampoco cambia al
  // responder de nuevo la confianza, ni al elegir otro caso y volver.
  const revelar = async (p) => {
    await p.locator("#caso-A2").evaluate((x) => { x.open = true; });
    await p.locator('[data-revelar="A2"]').click();
  };
  const irYVolver = async (p) => { for (const c of ["A", "A2"]) await p.locator("#lista-caso").selectOption(c); };
  for (const [consigna, avisa] of [[undefined, dice.aviso], ["0a1b2c3d", false]]) for (const retomar of [() => {}, revelar, irYVolver]) {
    const p = await abrir();
    await evaluarte(p);
    await poner(p, BORRADOR, { caso: "A2", ...(consigna ? { consignas: { A2: consigna } } : {}), confianza: [3, 3], marcadas: [0], frases: { 0: "empezada antes" } });
    await evaluarte(p);
    await retomar(p);
    await p.locator("textarea[data-frase]").nth(1).fill("terminada hoy");
    await p.locator("#lista-guardar").click();
    assert.equal(await avisaElUltimo(p), avisa, `${caso}: un borrador ${consigna ? "con" : "sin"} huella`);
    const { id, casillas } = (await leer(p, INTENTOS)).intentos[0];
    assert.equal(/~c([0-9a-f]{8})$/.exec(id)?.[1], consigna, `${caso}: la huella del borrador`);
    assert.deepEqual(casillas, { 0: "empezada antes", 1: "terminada hoy" });
    // Con la lista vacía de nuevo, lo que sigue es de hoy.
    await resolver(p, "A2", "de hoy");
    assert.equal(await avisaElUltimo(p), false, `${caso}: después de guardar se empieza de cero`);
    await p.context().close();
  }
  // Frases de antes, sin caso elegido: tampoco se sabe qué respondían. Con la lista vaciada, sí. La práctica no lleva huella ni pierde nada.
  const q = await abrir();
  await evaluarte(q);
  await poner(q, BORRADOR, { caso: "", confianza: [], marcadas: [0], frases: { 0: "sin caso" } });
  await evaluarte(q);
  await resolver(q, "A2", "sin caso");
  assert.equal(await avisaElUltimo(q), dice.aviso, `${caso}: frases de antes sin caso`);
  await poner(q, BORRADOR, { caso: "practica", confianza: [], marcadas: [0], frases: { 0: "de práctica" } });
  await evaluarte(q);
  assert.deepEqual([await q.locator("#lista-caso").inputValue(), await q.locator("textarea[data-frase]").first().inputValue(), await q.locator("#lista-sueltas").isVisible()], ["practica", "de práctica", false], `${caso}: la práctica sigue como estaba`);
  await q.locator("#lista-vaciar").click();
  await resolver(q, "A2", "de hoy");
  assert.equal(await avisaElUltimo(q), false, `${caso}: con la lista vaciada`);
  // La lista guardada como antes, sin borrador, también es de antes.
  await poner(q, `${CLAVE}:lista`, [0]);
  await evaluarte(q);
  await resolver(q, "A2", "sobre la lista de antes");
  assert.equal(await avisaElUltimo(q), dice.aviso, `${caso}: la lista de antes`);
  await q.context().close();

  // Con la traducción atrasada, en inglés no está el caso nuevo y el otro muestra el texto de antes. El borrador no se desarma, y lo
  // que se resuelve ahí no dice que era el texto de hoy.
  if (pre) {
    const a = await abrir("atrasada"), enEs = () => a.goto(`${base}/ejemplo/tramos/leer/evaluarte/`).then(() => a.locator("#evaluarte-estado").waitFor({ state: "visible" }));
    await enEs();
    await a.locator("#lista-caso").selectOption("A3");
    await a.locator("textarea[data-frase]").first().fill("empezada en castellano");
    await evaluarte(a);
    assert.equal(await a.locator('#lista-caso option[value="A3"]').count(), 0, "la traducción no tiene el caso nuevo");
    assert.equal(await a.locator("#lista-sueltas").isVisible(), false, `${caso}: el caso sigue estando`);
    await a.locator("textarea[data-frase]").nth(1).fill("seguida en inglés");
    await enEs();
    assert.deepEqual([await a.locator("#lista-caso").inputValue(), await a.locator("textarea[data-frase]").first().inputValue(), await a.locator("textarea[data-frase]").nth(1).inputValue()], ["A3", "empezada en castellano", "seguida en inglés"], caso);
    await a.locator("#lista-vaciar").click();
    await evaluarte(a);
    await resolver(a, "A", "con el texto de antes");
    assert.equal(await avisaElUltimo(a), dice.aviso, `${caso}: con la traducción atrasada no se sabe qué texto era`);
    await enEs();
    await resolver(a, "A", "con el texto de hoy");
    assert.equal(await avisaElUltimo(a), false, caso);
    // Empezado con el texto de antes y terminado donde está el de hoy: sigue sin saberse.
    await evaluarte(a);
    await a.locator("#lista-caso").selectOption("A");
    await a.locator("textarea[data-frase]").first().fill("empezada con el de antes");
    await enEs();
    await a.locator("textarea[data-frase]").nth(1).fill("terminada con el de hoy");
    await a.locator("#lista-guardar").click();
    assert.equal(await avisaElUltimo(a), DICE[""].aviso, `${caso}: empezado con la traducción atrasada`);
    await a.context().close();
  }

  // El caso del borrador ya no está: sus frases quedan aparte, enteras, y no entran en el intento del caso nuevo.
  const p = await abrir("nuevo");
  await evaluarte(p);
  await poner(p, BORRADOR, { caso: "A2", confianza: [4, 4], marcadas: [0, 1], frases: { 0: "del caso viejo", 1: "también" }, sueltas: ["de otra casilla"] });
  await evaluarte(p);
  const sueltas = () => p.locator("#lista-sueltas li").allTextContents(), aparte = ["de otra casilla", "del caso viejo", "también"];
  assert.equal(await p.locator("#lista-sueltas p:first-child").textContent(), dice.sueltas, caso);
  assert.equal(await p.locator("#lista-sueltas ul + [data-nota]").textContent(), dice.nota, caso);
  assert.deepEqual(await sueltas(), aparte, `${caso}: las frases del caso que ya no está`);
  assert.equal(await p.locator("#lista-caso").inputValue(), "", `${caso}: no queda elegido ningún caso`);
  assert.equal(await p.locator("input[data-casilla]:checked").count(), 0, `${caso}: ni marcada ninguna casilla`);
  assert.deepEqual(await p.locator("textarea[data-frase]").evaluateAll((x) => x.filter((y) => y.value).length), 0, caso);
  assert.equal((await leer(p, BORRADOR)).caso, "A2", `${caso}: mirar la página no cambia lo guardado`);
  await sinDesborde(p);
  await resolver(p, "A3", "del caso nuevo");
  const [nuevo] = (await leer(p, INTENTOS)).intentos;
  assert.deepEqual([nuevo.caso, nuevo.casillas, nuevo.confianza], ["A3", { 0: "del caso nuevo" }, []], `${caso}: el intento del caso nuevo`);
  assert.match(nuevo.id, /~c[0-9a-f]{8}$/, `${caso}: con lo viejo aparte, se empieza de cero`);
  assert.equal(await avisaElUltimo(p), false, `${caso}: un caso nuevo no avisa`);
  await evaluarte(p);
  assert.deepEqual(await sueltas(), aparte, `${caso}: después de guardar y recargar siguen a la vista`);
  assert.deepEqual(await avisaElAvance(p), [], caso);
  // Volver a un caso que sí está sigue como siempre.
  await evaluarte(p);
  await p.locator("#lista-caso").selectOption("A");
  await p.locator("textarea[data-frase]").first().fill("del caso A");
  await evaluarte(p);
  assert.deepEqual([await p.locator("#lista-caso").inputValue(), await p.locator("textarea[data-frase]").first().inputValue(), await sueltas()], ["A", "del caso A", aparte], `${caso}: el borrador de un caso que está`);
  // «Vaciar la lista», con el nombre que dice la nota, también las borra.
  const vaciar = p.locator("#lista-vaciar"), nombre = await vaciar.textContent();
  assert.ok(dice.nota.includes(pre ? `“${nombre}”` : `«${nombre}»`), `${caso}: ${nombre}`);
  await vaciar.click();
  assert.deepEqual([await sueltas(), await p.locator("#lista-sueltas").isVisible(), (await leer(p, BORRADOR))?.sueltas], [[], false, undefined], `${caso}: vaciar la lista las borra`);
  assert.deepEqual(errores, [], caso);
  console.log(`ok ${caso} (el texto de un caso que cambió)`);
}
