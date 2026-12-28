// Prueba en Chromium y WebKit las instrucciones que cambian con los niveles (tools/marcas.mjs, docs/formato.md), con contenido ficticio que
// las tiene en todos sus lugares (tools/fixtures/instrucciones.mjs). El sitio se arma tres veces: con los niveles prendidos, apagados, y
// con el mismo contenido sin nada de los niveles. Apagado, los archivos son los mismos que sin nada. Prendidos, se ve y se copia lo que
// corresponde, sin marcas. Al prender, apagar y volver a prender, lo empezado queda igual, también con la llave y con el respaldo.
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan.
// Uso: node tools/probar-instrucciones.mjs [carpeta con las versiones ya armadas] [motor]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { DEL_DESAFIO, ESCRITOS, instrucciones, PARRAFOS_DE_PRUEBA } from "./fixtures/instrucciones.mjs";
import { frontmatter, huellaDeCaso } from "./idiomas.mjs";
import { partesDeCasos } from "./casos.mjs";

const [armados, soloMotor] = process.argv.slice(2);
const dir = armados ? resolve(armados) : mkdtempSync(join(raiz, "site", "dist-prueba-"));
const VERSIONES = { prendido: ["marcado", true], apagado: ["marcado", false], limpio: ["apagado", false] };
const EVALUACION = join(raiz, "tools/ejemplo-base/materias/leer/evaluacion");
const deEjemplo = (f) => frontmatter(readFileSync(join(EVALUACION, f), "utf8")).cuerpo;

let srv;
try {
  if (!armados) for (const [cual, [modo, prendido]] of Object.entries(VERSIONES)) {
    const { camino, base } = instrucciones(join(dir, "contenido", cual), modo);
    const env = { ...process.env, CAMINOS: camino, BASES: base, CAPSULAS: "", ATAJOS: "", NIVELES_DE_PRUEBA: prendido ? camino : "" };
    for (const v of ["CARRERAS", "CONTENT_DIR"]) delete env[v];
    execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", join(dir, cual)], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
  }
  if (soloMotor !== "armar") {
    const archivos = (v) => readdirSync(join(dir, v), { recursive: true }).map(String).filter((f) => statSync(join(dir, v, f)).isFile()).sort();
    const leer = (v, f) => { const x = readFileSync(join(dir, v, f)); return x[0] === 0x1f && x[1] === 0x8b ? gunzipSync(x) : x; }; // el índice de Explorar va comprimido
    const huellas = (v) => Object.fromEntries(archivos(v).map((f) => [f, createHash("sha256").update(leer(v, f)).digest("hex")]));
    assert.deepEqual(huellas("apagado"), huellas("limpio"), "apagado, los mismos archivos que sin nada de los niveles");
    for (const v of ["prendido", "apagado"]) for (const f of archivos(v)) assert.doesNotMatch(leer(v, f).toString("utf8"), /(?:<|&lt;|\\u003c)!--\s*\/?(?:con|sin)-niveles/i, `${v}/${f}: una marca sin resolver`);
    // La huella de cada caso es la del contenido de ejemplo, sin marcas, en los tres.
    const original = partesDeCasos(readFileSync(join(EVALUACION, "casos.md"), "utf8"), ["A", "A2"]).filter((b) => b.tipo === "caso").map((b) => [b.id, huellaDeCaso(b)]);
    for (const v of Object.keys(VERSIONES)) for (const pre of ["", "en/"]) {
      const { casos } = JSON.parse(/data-evaluacion-datos[^>]*>([\s\S]*?)<\/script>/.exec(leer(v, `${pre}ejemplo/tramos/leer/evaluarte/index.html`).toString("utf8"))[1]);
      assert.deepEqual(casos.map((c) => [c.id, c.consigna]), original, `${v} ${pre}: las huellas de los casos`);
    }
    // Explorar encuentra lo que se ve: la consigna de cada modo.
    const buscable = (v) => archivos(v).filter((f) => f.includes("pagefind/fragment")).map((f) => leer(v, f).toString("utf8")).join("\n");
    for (const x of ["alcanza con un archivo", "one file is enough"]) assert.deepEqual(["prendido", "apagado"].map((v) => buscable(v).includes(x)), [true, false], `Explorar: ${x}`);
    console.log("ok apagado es igual a no tener nada de los niveles; ninguna marca a la vista y las huellas de los casos son las de siempre");

    // Cada navegador elige qué versión del sitio ve con la cookie «version».
    const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };
    srv = createServer((req, res) => {
      const DIST = join(dir, /version=([a-z]+)/.exec(req.headers.cookie ?? "")?.[1] ?? "prendido");
      let f = join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (f.startsWith(DIST) && existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
      if (!f.startsWith(DIST) || !existsSync(f)) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TIPOS[extname(f)] ?? "application/octet-stream", "cache-control": "no-store" });
      createReadStream(f).pipe(res);
    });
    await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    for (const motor of [chromium, webkit].filter((m) => !soloMotor || m.name() === soloMotor)) {
      const navegador = await motor.launch();
      try {
        await Promise.all([["", 390], ["/en", 390], ["", 1280], ["/en", 1280]].map(([pre, ancho]) => probar(navegador, `http://127.0.0.1:${srv.address().port}`, pre, ancho, `${motor.name()} ${pre ? "en" : "es"} ${ancho}px`)));
      } finally {
        await navegador.close();
      }
    }
  }
} finally {
  srv?.close();
  if (!armados) rmSync(dir, { recursive: true, force: true });
}

async function probar(navegador, base, pre, width, caso) {
  const en = pre === "/en", i = en ? 1 : 0, f = (x) => (en ? x.replace(".md", ".en.md") : x), errores = [], atender = apiFalsa(base);
  const ETIQUETA = en ? "For going deeper" : "Para profundizar";
  /** Lo que tiene que decir cada texto en cada modo, escrito a mano en el contenido de prueba. */
  const texto = (archivo, prendido) => ESCRITOS[f(archivo)][prendido ? "prendido" : "apagado"](deEjemplo(f(archivo)));
  const delDesafio = (archivo, prendido) => DEL_DESAFIO[archivo][prendido ? 1 : 2][i];
  const abrir = async (version) => {
    const contexto = await navegador.newContext({ viewport: { width, height: 800 }, acceptDownloads: true });
    await contexto.route("**/*", atender);
    await contexto.addCookies([{ name: "version", value: version, url: base }]);
    // Lo que se copia, sin depender del permiso de cada navegador.
    await contexto.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: async (x) => { window.copiado = x; } } }); });
    const page = await contexto.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(e.message));
    return page;
  };
  const ir = async (page, ruta) => {
    await page.goto(`${base}${pre}/${ruta}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: ${ruta} se desborda`);
    assert.doesNotMatch(await page.locator("body").evaluate((x) => x.textContent), /niveles\b.*-->|<!--/, `${caso}: ${ruta}, una marca a la vista`);
  };
  const guardado = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:")).sort()));
  const plano = async (donde) => (await donde.evaluate((x) => x.textContent)).replace(/\s+/g, " ").trim();
  /** Lo que se copia de un cuadro es lo mismo que muestra. */
  const copia = async (page, boton, cuadro, esperado, que) => {
    await page.locator(cuadro).evaluate((x) => { for (let d = x.closest("details"); d; d = d.parentElement.closest("details")) d.open = true; });
    assert.equal(await page.locator(cuadro).inputValue(), esperado, `${caso}: ${que}, lo que se ve`);
    await page.locator(boton).click();
    assert.equal(await page.waitForFunction(() => window.copiado).then((x) => x.jsonValue()), esperado, `${caso}: ${que}, lo que se copia`);
  };
  const etiquetas = (page) => page.locator("[data-profundo]").evaluateAll((xs) => xs.map((x) => [x.textContent, x.closest("li")?.textContent.trim() ?? "desafío"]));

  const mirar = async (page, prendido) => {
    const si = (donde, frase, que) => assert.equal(donde.includes(frase), prendido, `${caso}: ${que} con los niveles ${prendido ? "prendidos" : "apagados"}: «${frase}»`);
    // Evaluarte: los casos, la lista y el examinador.
    await ir(page, "ejemplo/tramos/leer/evaluarte/");
    const casos = await plano(page.locator("#casos")), lista = await plano(page.locator("#lista-cotejo"));
    si(casos, en ? "They are essential." : "Son esenciales.", "los casos");
    si(casos, en ? "If you only do the essential classes, use case A and its variant, A2." : "Si hacés solo lo esencial, usá el caso A y su variante, A2.", "los casos");
    assert.equal(casos.includes(en ? "Cases without levels." : "Casos sin niveles."), !prendido, `${caso}: los casos`);
    si(lista, en ? "Which checklist you do" : "Qué lista hacés", "la lista");
    for (const x of en ? [["class 1. For going deeper: 3.", "class 1. Also: 3."], ["For going deeper: class 4 mixes both.", "Class 4 mixes both."]] : [["clase 1. Para profundizar: 3.", "clase 1. También: 3."], ["Para profundizar: la clase 4 mezcla los dos.", "La clase 4 mezcla los dos."]]) assert.deepEqual(x.map((y) => lista.includes(y)), [prendido, !prendido], `${caso}: «Qué repasar», ${x[0]}`);
    assert.deepEqual([await page.locator("[data-casilla]").count(), await page.locator("#lista-cotejo h4[data-esencial]").count()], [5, 2], `${caso}: las casillas y los criterios esenciales son los de siempre`);
    await copia(page, "#examinador-copiar", "#examinador-texto", texto("examinador.md", prendido).trim(), "el examinador");
    // El tramo: los dos párrafos y validar-proyecto.md.
    await ir(page, "ejemplo/tramos/leer/");
    const tramo = await plano(page.locator("main"));
    for (const [campo, textos] of Object.entries(PARRAFOS_DE_PRUEBA)) {
      si(tramo, textos[i].replace(/[`*]/g, ""), campo);
      // Lo que va entre comillas invertidas o asteriscos se ve con formato, como en el resto de la página.
      for (const [, marca, x] of textos[i].matchAll(/(`|\*\*?)(.+?)\1/g)) assert.equal(await page.locator(`main p > ${{ "`": "code", "*": "em", "**": "strong" }[marca]}`, { hasText: new RegExp(`^${x}$`) }).count(), prendido ? 1 : 0, `${caso}: ${campo}, el formato de «${x}»`);
    }
    si(tramo, en ? "If you only did the essential classes, the first one is enough." : "Si hiciste solo lo esencial, alcanza con la primera.", "la lista del proyecto");
    // En la lista del tramo, el desafío que es todo para profundizar también lo dice.
    assert.deepEqual(await page.locator(".gufa-unidad-desafio [data-profundo]").allTextContents(), prendido ? [ETIQUETA] : [], `${caso}: la etiqueta del desafío en el tramo`);
    await copia(page, "[data-copiar]", "[data-consigna]", /```text\n([\s\S]*?)\n```/.exec(texto("validar-proyecto.md", prendido))[1], "el prompt del proyecto");
    // El desafío con asistente: un objetivo de dos es para profundizar.
    await ir(page, "ejemplo/tramos/contar/desafios/01/");
    si(await plano(page.locator("main")), en ? "If you only do the essential classes, one file is enough." : "Si hacés solo lo esencial, alcanza con un archivo.", "la consigna");
    si(await plano(page.locator("#comparar + p ~ details")), en ? "and one in the essential version" : "y uno en la esencial", "comparar.md");
    const suyas = await etiquetas(page);
    assert.deepEqual(suyas.map(([x]) => x), prendido ? [ETIQUETA] : [], `${caso}: las etiquetas de los objetivos`);
    if (prendido) assert.equal(await page.locator(".gufa-objetivos li").nth(1).evaluate((x) => x.textContent.trim()), suyas[0][1], `${caso}: en el segundo objetivo`);
    assert.deepEqual(await page.locator(".gufa-objetivos li code").allTextContents(), ["wc"], `${caso}: el código del segundo objetivo`);
    await copia(page, "[data-copiar] button", "[data-copiar] textarea", delDesafio("validador.md", prendido), "el texto para el asistente");
    // El que es todo para profundizar: una sola etiqueta, en el desafío.
    await ir(page, "ejemplo/tramos/leer/desafios/01/");
    assert.deepEqual(await etiquetas(page), prendido ? [[ETIQUETA, "desafío"]] : [], `${caso}: todo para profundizar`);
    // Está en preparación: son dos etiquetas, y en el texto no quedan pegadas.
    const bajada = page.locator(".bajada"), PREPARACION = en ? "in preparation" : "en preparación";
    assert.equal(await plano(bajada), prendido ? `${PREPARACION} ${ETIQUETA}` : PREPARACION, `${caso}: las etiquetas del desafío`);
    if (!en) si(await plano(page.locator("main")), "Este desafío es optativo.", "la consigna de un desafío con pruebas");
  };

  // Con los niveles apagados, alguien empieza: una casilla con su frase, un intento guardado y una clase por la mitad.
  const page = await abrir("apagado");
  await mirar(page, false);
  await ir(page, "ejemplo/tramos/leer/evaluarte/");
  await page.locator("#lista-caso").selectOption("A");
  await page.locator("textarea[data-frase]").first().fill("El cartel dice que abre a las 7.");
  await page.locator("#lista-guardar").click();
  await page.locator("#lista-resultado").waitFor({ state: "visible" });
  await page.locator("#lista-caso").selectOption("A2");
  await page.locator("textarea[data-frase]").nth(4).fill("Una frase a medio escribir.");
  await page.evaluate(() => localStorage.setItem("gufa:comunes-ficticias:leer/01", JSON.stringify({ completos: ["previa"], fechas: { previa: "2026-12-20T15:00:00.000Z" } })));
  await ir(page, "mi-avance/");
  const antes = await guardado(page);
  assert.ok(Object.keys(antes).length >= 3, `${caso}: quedó guardado ${Object.keys(antes)}`);
  // Se prenden, se apagan y se vuelven a prender: cambian los textos y nada de lo hecho.
  const sigue = async (p, prendido, que) => {
    await ir(p, "ejemplo/tramos/leer/evaluarte/");
    await p.locator("#lista-intentos li").first().waitFor({ state: "attached" });
    assert.deepEqual([await p.locator("#lista-caso").inputValue(), await p.locator("textarea[data-frase]").nth(4).inputValue(), await p.locator("#lista-intentos li").count()], ["A2", "Una frase a medio escribir.", 1], `${caso}: ${que}, lo empezado`);
    await ir(p, "mi-avance/");
    const ahora = await guardado(p);
    for (const [k, v] of Object.entries(antes)) assert.equal(ahora[k], v, `${caso}: ${que}, ${k}`);
    await mirar(p, prendido);
  };
  for (const version of ["prendido", "apagado", "prendido"]) {
    await page.context().addCookies([{ name: "version", value: version, url: base }]);
    await sigue(page, version === "prendido", version);
  }
  // Con la llave, a otro navegador que ve el otro modo; y con el archivo de respaldo. La bajada va al final: en WebKit, con la máquina cargada, el clic que la seguía se colgó.
  await ir(page, "mi-avance/");
  await page.locator("[data-crear]").click();
  await page.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const link = await page.locator("[data-link]").inputValue();
  const bajada = page.waitForEvent("download");
  await page.locator("[data-bajar]").click();
  const buffer = readFileSync(await (await bajada).path());
  const intentos = (x) => JSON.parse(x["gufa:comunes-ficticias:leer/evaluacion:intentos"]).intentos;
  for (const [que, traer] of [
    ["con la llave", async (p) => { await p.locator("#recuperar-link").fill(link); await Promise.all([p.waitForEvent("load"), p.locator("#recuperar-link").press("Enter")]); }],
    ["con el respaldo", (p) => Promise.all([p.waitForEvent("load"), p.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer })])],
  ]) {
    const otra = await abrir("apagado");
    await ir(otra, "mi-avance/");
    await traer(otra);
    await otra.waitForFunction(() => localStorage.getItem("gufa:comunes-ficticias:leer/evaluacion:intentos"));
    const llego = await guardado(otra);
    assert.deepEqual(intentos(llego), intentos(antes), `${caso}: ${que}, el intento`);
    assert.deepEqual(JSON.parse(llego["gufa:comunes-ficticias:leer/01"]).completos, ["previa"], `${caso}: ${que}, la clase empezada`);
    await otra.context().close();
  }
  assert.deepEqual(errores, [], caso);
  await page.context().close();
  console.log(`ok ${caso}`);
}
