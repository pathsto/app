// Prueba en Chromium y WebKit la página de un desafío que se valida con un asistente (docs/formato.md): lo que se copia es el
// archivo letra por letra y sin pedir nada a la red, los archivos de trabajo se bajan con sus bytes (como los sirve Cloudflare), los
// demás enlaces van al commit armado, sin JavaScript se lee todo, y «Lo logré»
// viaja con el archivo y con la llave sin cambiar la aprobación, «en curso», la actividad ni los contadores.
// Arma aparte la carrera de ejemplo con su desafío 1 pasado a uno de esos (tools/fixtures/desafio-asistente.mjs).
// No es un .test.mjs porque arma el sitio, y dos armados a la vez se pisan.
// Uso: node tools/probar-asistente.mjs [carpeta con «contenido» y «dist» ya armados] [motor]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { chromium, webkit } from "playwright";
import { raiz } from "./carrera.mjs";
import { frontmatter, huellaJson, huellaMd } from "./idiomas.mjs";
import { apiFalsa } from "./fixtures/api-falsa.mjs";
import { comoCloudflare } from "./fixtures/como-cloudflare.mjs";
import { DESAFIO, desafioConAsistente, pregunta } from "./fixtures/desafio-asistente.mjs";

const [armado, soloMotor] = process.argv.slice(2);
const dir = armado ? resolve(armado) : mkdtempSync(join(raiz, "site", "dist-prueba-"));
const CONTENIDO = join(dir, "contenido"), DIST = join(dir, "dist"), UNO = "tramos/contar/desafios/02-un-archivo", CLASE = "tramos/contar/clases/01-contar-renglones";
const git = (...args) => execFileSync("git", ["-C", CONTENIDO, "-c", "user.name=Prueba", "-c", "user.email=prueba@example.org", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" }).trim();

/** Palabras que están en un solo texto, para saber qué encuentra Explorar. */
const SOLO = { "consigna.md": "zarigüeya", "validador.md": "ornitorrinco", "comparar.md": "quetzalcóatl" };
function armar() {
  mkdirSync(CONTENIDO, { recursive: true });
  const x = desafioConAsistente(CONTENIDO);
  x.escribir("datos.csv", "a,b\n1,2\n");
  x.escribir("papeles.txt", "Hola\n");
  x.escribir("papeles.en.txt", "Hello\n");
  // Bytes que una conversión rompería: fin de línea de Windows, acentos, marca de orden de bytes y uno que no es UTF-8.
  x.escribir("comprobar.py", Buffer.concat([Buffer.from("\ufeffprint('año')\r\n"), Buffer.from([0xff, 0x00, 0x0a])]));
  x.escribir("comprobar.en.py", "print('year')\r\n");
  // Uno que un navegador abriría y ejecutaría, si se lo mandaran con su tipo.
  x.escribir("activo.xhtml", "<html xmlns='http://www.w3.org/1999/xhtml'><script>window.corrio = 1</script></html>");
  x.json("desafio.json", (d) => { d.archivos = ["datos.csv", "papeles.txt", "comprobar.py", "activo.xhtml"]; d.estado = "publicada"; d.minutos = 75; });
  const clase = join(CONTENIDO, "tramos/contar/clases/01-contar-renglones/clase.json");
  writeFileSync(clase, JSON.stringify({ ...JSON.parse(readFileSync(clase, "utf8")), minutos: 207 }));
  // Los pasos de esta, redondeados, suman 73: más que su total.
  const pasada = join(CONTENIDO, "tramos/contar/clases/03-figuras-y-formulas/clase.json");
  writeFileSync(pasada, JSON.stringify({ ...JSON.parse(readFileSync(pasada, "utf8")), minutos: 70 }));
  const consigna = (titulo, ver) => `# ${titulo}\n\n${SOLO["consigna.md"]}: [${ver}](papeles.txt), [${ver}](../01-contar-registros/papeles.txt?plain=1#L1), <a class="z" download="otro.txt" href='papeles.txt'>${ver}</a>, [datos](dat%6Fs.csv), [clase](../../clases/01-contar-renglones/clase.json) y [validar](validador.md).\n\n## Partes\n\n| Una columna bastante larga | Otra columna bastante larga | Y otra más |\n|---|---|---|\n| ${"dato ".repeat(12)} | ${"dato ".repeat(12)} | ${"dato ".repeat(12)} |\n`;
  x.texto("consigna.md", consigna("Contar", "los papeles"), consigna("Count", "the papers"));
  // Lo que puede romper la copia: renglones vacíos al principio, espacios al final, HTML, el cierre del cuadro y signos.
  const validador = (saludo) => `\n\n${saludo} ${SOLO["validador.md"]}  \n\n<b>no es negrita</b> </textarea> &amp; «ñ» “x” 🙂\n\n\`\`\`text\n  con   espacios\n\ty tabulación\n\`\`\`\n\nFin.\n\n`;
  x.texto("validador.md", validador("Validá"), validador("Check"));
  x.texto("comparar.md", `# Para comparar\n\n## Resultados\n\nSon tres: ${SOLO["comparar.md"]}. Volvé a la [consigna](consigna.md).\n`, `# To compare\n\n## Results\n\nThree: ${SOLO["comparar.md"]}. Back to the [assignment](consigna.md).\n`);
  x.preguntas([pregunta("una"), pregunta("dos", { enunciado: "¿Y cuántos quedan?", explicacion: "Quedan dos.", opciones: ["Quedan dos.", "Tres"], correcta: 0 })], { una: { enunciado: "How many records are there?", explicacion: "There are three.", opciones: ["Two", "Three"] }, dos: { enunciado: "And how many are left?", explicacion: "There are two.", opciones: ["Two are left.", "Three"] } });
  // La pregunta de antes de leer, con una opción que termina en punto: lo que se elige lo escribe el navegador.
  const chequeo = (f) => join(CONTENIDO, CLASE, `autoevaluacion${f}.json`), leer = (f) => JSON.parse(readFileSync(chequeo(f), "utf8")), preguntas = leer(""), ingles = leer(".en");
  preguntas.preguntas[0].opciones[0] = "Uno.";
  ingles.preguntas["opcion-uno"].opciones[0] = "One.";
  ingles.original = huellaJson("autoevaluacion", preguntas);
  writeFileSync(chequeo(""), JSON.stringify(preguntas));
  writeFileSync(chequeo(".en"), JSON.stringify(ingles));
  // Otro desafío del mismo tramo, con un solo archivo de trabajo.
  const uno = join(CONTENIDO, UNO), tramo = join(CONTENIDO, "tramos/contar/tramo.json"), plan = JSON.parse(readFileSync(tramo, "utf8"));
  cpSync(join(CONTENIDO, DESAFIO), uno, { recursive: true });
  for (const f of ["datos.csv", "papeles.txt", "papeles.en.txt", "activo.xhtml", "autoevaluacion.json", "autoevaluacion.en.json"]) rmSync(join(uno, f));
  for (const [f, es, en] of [["consigna.md", "Leé el programa.", "Read the program."], ["validador.md", "Revisá.", "Check."], ["comparar.md", "Listo.", "Done."]]) {
    writeFileSync(join(uno, f), `${es}\n`);
    writeFileSync(join(uno, f.replace(".md", ".en.md")), `---\noriginal: ${huellaMd(`${es}\n`)}\n---\n${en}\n`);
  }
  writeFileSync(join(uno, "desafio.json"), JSON.stringify({ ...JSON.parse(readFileSync(join(uno, "desafio.json"), "utf8")), id: "contar/desafio-02", clases: ["contar/03"], minutos: 90, archivos: ["comprobar.py"] }));
  Object.assign(plan.desafios[1], { clases: [3], carpeta: "02-un-archivo" });
  writeFileSync(tramo, JSON.stringify(plan));
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "ficticio");
  const env = { ...process.env, CAMINOS: CONTENIDO, BASES: join(raiz, "tools/ejemplo-base"), CAPSULAS: "", ATAJOS: "" };
  for (const v of ["CARRERAS", "CONTENT_DIR"]) delete env[v];
  execFileSync("npm", ["run", "build", "-w", "site", "--", "--outDir", DIST], { cwd: raiz, env, stdio: ["ignore", "pipe", "pipe"] });
}

let srv;
try {
  if (!existsSync(DIST)) armar();
  if (soloMotor !== "armar") {
    srv = await comoCloudflare(DIST);
    // Las descargas: solo las declaradas y su par en inglés, como adjunto, sin decir qué son y con los mismos bytes.
    const EN_SITIO = "/medios/desafios/ejemplo/contar/01/", publicadas = ["activo.xhtml", "comprobar.en.py", "comprobar.py", "datos.csv", "papeles.en.txt", "papeles.txt"], bajables = readdirSync(join(DIST, "medios/desafios"), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(join(DIST, "medios/desafios"), join(e.parentPath, e.name)));
    assert.deepEqual(bajables.sort(), [...publicadas.map((f) => `ejemplo/contar/01/${f}`), "ejemplo/contar/02/comprobar.en.py", "ejemplo/contar/02/comprobar.py"]);
    for (const f of publicadas) {
      const { status, headers, cuerpo } = await srv.pedir(EN_SITIO + f);
      assert.deepEqual([status, headers["content-type"], headers["content-disposition"], headers["x-content-type-options"]], [200, "application/octet-stream", "attachment", "nosniff"], f);
      assert.ok(cuerpo.equals(readFileSync(join(CONTENIDO, DESAFIO, f))), `${f}: los mismos bytes`);
    }
    for (const f of ["desafio.json", "validador.md", "comparar.md", "../../../ejemplo/contar/01/desafio.json", "..%2f..%2f..%2f..%2f..%2f_headers", "%2e%2e/%2e%2e/%2e%2e/%2e%2e/%2e%2e/package.json", "no-existe.py", ""]) assert.notEqual((await srv.pedir(EN_SITIO + f)).status, 200, f);
    // Explorar busca en la consigna, y no en lo que muestra la solución. Cada fragmento del índice es un JSON comprimido.
    const indice = join(DIST, "medios/pagefind/fragment"), fragmentos = readdirSync(indice).map((f) => gunzipSync(readFileSync(join(indice, f))).toString("utf8"));
    for (const [archivo, palabra] of Object.entries(SOLO)) assert.equal(fragmentos.filter((x) => x.includes(palabra)).length, archivo === "consigna.md" ? 2 : 0, `Explorar, ${archivo}: una vez por idioma, y solo la consigna`);
    const base = srv.base.replace(/\/$/, ""), commit = git("rev-parse", "HEAD");
    for (const motor of [chromium, webkit].filter((m) => !soloMotor || m.name() === soloMotor)) {
      const navegador = await motor.launch();
      try {
        await Promise.all(["", "/en"].flatMap((pre) => [390, 1280].map((ancho) => probar(navegador, base, commit, pre, ancho, `${motor.name()} ${pre ? "en" : "es"} ${ancho}px`))));
      } finally {
        await navegador.close();
      }
    }
  }
} finally {
  srv?.cerrar();
  if (!armado) rmSync(dir, { recursive: true, force: true });
}

async function probar(navegador, base, commit, pre, width, caso) {
  const en = pre === "/en", errores = [], atender = apiFalsa(base), PAGINA = `${base}${pre}/ejemplo/tramos/contar/desafios/01/`;
  const abrir = async (opciones = {}) => {
    const contexto = await navegador.newContext({ viewport: { width, height: 800 }, acceptDownloads: true, ...opciones });
    await contexto.route("**/*", atender);
    const page = await contexto.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (e) => errores.push(e.message));
    return page;
  };
  const guardado = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("gufa:")).sort()));
  const marcas = async (page) => Object.entries(await guardado(page)).filter(([k]) => k.includes("/logrado:")).map(([k, v]) => [k.replace(/\d{4}-.*Z$/, ""), v]);
  // El sitio se fija si hay algo nuevo cada cinco minutos: se le dice que ya pasaron, y al volver a entrar sincroniza.
  const sincronizar = async (page) => {
    await page.evaluate(() => localStorage.setItem("gufa-llave", JSON.stringify({ ...JSON.parse(localStorage.getItem("gufa-llave")), cuando: 0 })));
    await page.goto(PAGINA);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("gufa-llave")).cuando > 0);
  };
  // La nota de los archivos de trabajo, según sean varios o uno solo.
  const notas = await abrir({}), dice = (que) => notas.locator("main h3 + p:has(+ .gufa-desafio-clases)").allTextContents().then((x) => assert.deepEqual(x, [que], `${caso}: la nota de los archivos`));
  await notas.goto(PAGINA);
  await dice(en ? "Read the instructions before opening them: one may be for later on." : "Leé la consigna antes de abrirlos: puede haber alguno para más adelante.");
  await notas.goto(PAGINA.replace(/01\/$/, "02/"));
  await dice(en ? "Read the instructions before opening it: they explain what’s in it." : "Leé la consigna antes de abrirlo: explica qué trae.");
  // El tiempo: el desafío dice lo que declara, y la clase va a la media hora.
  const [de75, de90, de207] = en ? ["about 1 hour 15 minutes", "about 1 hour 30 minutes", "about 3 hours 30 minutes"] : ["alrededor de 1 hora y 15 minutos", "alrededor de 1 hora y media", "alrededor de 3 horas y media"];
  assert.equal(await notas.locator(".gufa-progreso-cifras strong").innerText(), de90, `${caso}: el tiempo del desafío`);
  await notas.goto(PAGINA.replace(/desafios\/01\/$/, ""));
  assert.deepEqual((await notas.locator(".gufa-unidad-desafio .fila-nota").allTextContents()).map((x) => x.trim()), [de75, de90], `${caso}: el tiempo en la lista del tramo`);
  await notas.goto(PAGINA.replace(/desafios\/01\/$/, "01/"));
  assert.match(await notas.locator("main").innerText(), new RegExp(` · ${de207}\\.`), `${caso}: el tiempo de la clase`);
  // Lo que queda, en el HTML y después de que el navegador lo vuelve a escribir.
  const quedan = en ? "about 3 h 25 min left" : "te quedan alrededor de 3 h 25 min";
  assert.ok((await (await notas.request.get(notas.url())).text()).includes(`<span id="progreso-resta">${quedan}</span>`), `${caso}: lo que queda de la clase, sin JavaScript`);
  await notas.locator("#clase[data-listo]").waitFor({ state: "attached" });
  assert.equal(await notas.locator("#progreso-resta").innerText(), quedan, `${caso}: lo que queda de la clase`);
  // Nunca más que el total que anuncia la clase, aunque los pasos sumen más.
  await notas.goto(PAGINA.replace(/desafios\/01\/$/, "03/"));
  const unaHora = en ? "about 1 h left" : "te queda alrededor de 1 h";
  assert.ok((await (await notas.request.get(notas.url())).text()).includes(`>${unaHora}</span>`), `${caso}: el total de la clase, sin JavaScript`);
  await notas.locator("#clase[data-listo]").waitFor({ state: "attached" });
  assert.equal(await notas.evaluate(() => [...document.querySelectorAll(".gufa-paso")].reduce((a, p) => a + Number(p.dataset.min), 0)), 73);
  assert.equal(await notas.locator("#progreso-resta").innerText(), unaHora, `${caso}: lo que queda de una clase nunca es más que su total`);
  await notas.goto(PAGINA.replace(/desafios\/01\/$/, "01/"));
  // Y en la lectura, a medida que se baja: a una de 5 minutos le quedan 4 y 1, y a una de 14, 13. Siempre al minuto: nunca más que el total.
  await notas.evaluate(() => localStorage.setItem("gufa:ejemplo:contar/01", JSON.stringify({ completos: ["previa"], fechas: {}, entregas: { previa: "ficticia" }, autoev: { "antes-opcion-uno": { respuesta: "nose", correcta: null } } })));
  await notas.reload();
  await notas.locator("#clase[data-listo]").waitFor({ state: "attached" });
  const lectura = notas.locator(".gufa-lectura:visible").first(), resta = lectura.locator(".gufa-lectura-resta");
  for (const [total, faltan] of [[5, 4], [5, 1], [14, 13]]) {
    const dice = en ? ` · about ${faltan} min left` : ` · te queda${faltan === 1 ? "" : "n"} alrededor de ${faltan} min`;
    await lectura.evaluate((l, [total, faltan]) => {
      const md = l.querySelector(".gufa-md");
      md.style.minHeight = `${innerHeight * 20}px`;
      l.dataset.min = String(total);
      const { top, height } = md.getBoundingClientRect();
      scrollTo({ top: scrollY + top + height * (1 - faltan / total) - innerHeight, behavior: "instant" });
    }, [total, faltan]);
    await notas.waitForFunction(([l, texto]) => l.textContent === texto, [await resta.elementHandle(), dice], { timeout: 5000 }).catch(async () => assert.equal(await resta.textContent(), dice, `${caso}: a una lectura de ${total} minutos le quedan ${faltan}`));
  }
  await notas.context().close();
  const CLAVE = "gufa:ejemplo:contar/logrado:1:";
  const clase = await abrir();
  await clase.goto(`${base}${pre}/ejemplo/tramos/contar/01/`);
  await clase.locator(".gufa-paso.actual textarea.gufa-texto").fill("Respuesta de prueba. ".repeat(20));
  await clase.locator(".gufa-paso.actual [data-accion=entregar]").click();
  await clase.locator("#decision input[name=decision]").first().check();
  assert.match(await clase.locator("#decision .gufa-decision-elegida").innerText(), en ? /^You chose “One\.” You can/ : /^Elegiste «Uno\.» Podés/, `${caso}: sin punto doble, en el navegador`);
  await clase.context().close();
  // En la traducción, el primer renglón vacío separa el frontmatter: no es parte del texto.
  const { cuerpo } = frontmatter(readFileSync(join(CONTENIDO, DESAFIO, `validador${en ? ".en" : ""}.md`), "utf8")), original = en ? cuerpo.replace(/^\n/, "") : cuerpo;

  // La página, con y sin JavaScript.
  for (const javaScriptEnabled of [true, false]) {
    const p = await abrir({ javaScriptEnabled });
    await p.goto(PAGINA);
    const titulos = (await p.locator("main h2").allTextContents()).map((x) => x.trim());
    const esperados = en ? ["Assignment", "Compare your solution", "Ask your assistant for a review (optional)", "More questions (optional)", "Did you do it?"] : ["Consigna", "Compará tu solución", "Pedile una revisión a tu asistente (opcional)", "Preguntas para seguir (optativas)", "¿Lo lograste?"];
    assert.deepEqual(titulos.filter((x) => esperados.includes(x)), esperados, `${caso}: el orden`);
    assert.equal(await p.getByRole("heading", { level: 1 }).count(), 1, `${caso}: un solo título`);
    const texto = await p.locator("main").innerText();
    assert.doesNotMatch(texto, /desafiar\.sh|Docker|\bagente\b|\bagent\b/i, `${caso}: nada de los desafíos con pruebas, y dice «asistente»`);
    assert.ok(texto.includes(en ? "Don’t paste personal data or secrets." : "No pegues datos personales ni secretos."), caso);
    const aviso = texto.indexOf(en ? "Your assistant can review your finished work and give you a hint if something is missing. It doesn’t decide whether you did it" : "Tu asistente puede revisar tu trabajo terminado y darte una pista si falta algo. No decide si lo lograste"), copiar = texto.indexOf(en ? "When you finish, copy" : "Cuando termines, copiá");
    assert.ok(aviso > 0 && aviso < copiar, `${caso}: antes del texto para copiar dice que el asistente da pistas y no decide`);
    for (const x of en ? ["This is enough to know whether you did it. You don’t need an assistant.", "do that before you open the solution: it’s further down."] : ["Con esto alcanza para saber si lo lograste. No hace falta un asistente.", "hacelo antes de abrir la solución: está más abajo."]) assert.ok(texto.indexOf(x) > 0 && texto.indexOf(x) < texto.indexOf(en ? "I’ve tried it" : "Ya lo intenté"), `${caso}: antes del plegado, «${x}»`);
    assert.equal(await p.locator("[data-copiar] textarea").inputValue(), original, `${caso}: el texto del cuadro`);
    const enlaces = await p.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    const repo = `https://github.com/ejemplo/carrera-ficticia/blob/${commit}/tramos/contar`;
    const bajar = "/medios/desafios/ejemplo/contar/01/", papeles = `${bajar}papeles${en ? ".en" : ""}.txt`;
    for (const href of [`${repo}/clases/01-contar-renglones/clase.json`, "#validar", "#consigna"]) assert.ok(enlaces.includes(href), `${caso}: falta ${href}`);
    assert.deepEqual(enlaces.filter((x) => x?.includes("papeles")), [papeles, papeles, papeles, papeles], `${caso}: los papeles en su idioma, en la lista y en la consigna, escritos de tres formas`);
    assert.deepEqual(await p.locator("main h3 + p + .gufa-desafio-clases a").allTextContents(), ["datos.csv", `papeles${en ? ".en" : ""}.txt`, `comprobar${en ? ".en" : ""}.py`, "activo.xhtml"].map((f) => `${en ? "Download" : "Bajar"} ${f}`), `${caso}: la lista dice el archivo que baja`);
    for (const x of en ? ["Read the instructions before opening them: one may be for later on.", "If you did the shorter version, only that version’s objectives count.", "check one case for each objective yourself"] : ["Leé la consigna antes de abrirlos: puede haber alguno para más adelante.", "Si hiciste la versión más corta, cuentan solo los objetivos de esa versión.", "comprobá vos un caso de cada objetivo"]) assert.ok((await p.locator("main").textContent()).includes(x), `${caso}: dice «${x}»`);
    // Tocar un enlace baja el archivo con su nombre y sus bytes, y la página queda donde estaba: no se abre ni se ejecuta.
    for (const [nombre, enlace] of [["datos.csv", "lista"], ["datos.csv", "consigna"], ...[`papeles${en ? ".en" : ""}.txt`, `comprobar${en ? ".en" : ""}.py`, "activo.xhtml"].map((f) => [f, "lista"]), [`papeles${en ? ".en" : ""}.txt`, "consigna"]]) {
      const a = p.locator(`main a[href="${bajar}${nombre}"]`)[enlace === "lista" ? "first" : "last"]();
      const [bajada] = await Promise.all([p.waitForEvent("download"), a.click()]);
      assert.equal(bajada.suggestedFilename(), nombre, `${caso}: el nombre`);
      assert.ok(readFileSync(await bajada.path()).equals(readFileSync(join(CONTENIDO, DESAFIO, nombre))), `${caso}: ${nombre}, los mismos bytes`);
      assert.equal(p.url(), PAGINA, `${caso}: sigue en la página`);
    }
    // Tampoco se abre si se entra por la dirección, sin tocar el enlace.
    const directo = p.waitForEvent("download");
    await p.evaluate((x) => { location.href = x; }, `${bajar}activo.xhtml`);
    assert.equal((await directo).suggestedFilename(), "activo.xhtml", `${caso}: por la dirección`);
    assert.equal(p.url(), PAGINA, caso);
    const comparar = p.locator("section:has(#comparar) details");
    assert.equal(await comparar.evaluate((d) => d.open), false, `${caso}: la comparación empieza cerrada`);
    await comparar.locator("summary").click();
    assert.ok(await comparar.getByText(SOLO["comparar.md"]).isVisible(), `${caso}: y se abre`);
    const primera = p.locator("section:has(#preguntas) details").first();
    await primera.locator("summary").click();
    assert.match(await primera.innerText(), en ? /The answer is “Three”\./ : /La respuesta es «Tres»\./, caso);
    // Una opción que ya termina en punto no lleva otro.
    const segunda = p.locator("section:has(#preguntas) details").nth(1);
    await segunda.locator("summary").click();
    assert.match(await segunda.innerText(), en ? /The answer is “Two are left\.”\s/ : /La respuesta es «Quedan dos\.»\s/, `${caso}: sin punto doble`);
    assert.equal(await p.locator("[data-copiar] button").isVisible(), javaScriptEnabled, `${caso}: el botón de copiar`);
    assert.equal(await p.locator("#lograste").isVisible(), javaScriptEnabled, `${caso}: la marca`);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${caso}: se desborda`);
    await p.context().close();
  }

  // Copiar: igual al archivo, y ni copiar ni marcar piden nada a la red.
  const A = await abrir();
  await A.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async (x) => { if (window.sinPermiso) throw new Error("no"); window.copiado = x; } } }));
  await A.goto(`${base}${pre}/mi-avance/`);
  const antes = await avance(A);
  // Lo que cuenta «Desafíos para practicar»: el tramo no tiene ninguno con pruebas, y el de la base sí.
  const planes = await A.evaluate(async () => (await Promise.all(JSON.parse(document.querySelector("[data-avance-datos]").textContent).trozos.map(async (x) => (await fetch(x)).json()))).flatMap((x) => x.planes));
  assert.deepEqual(planes.flatMap(([, x]) => (x.desafios ? [[x.id, x.desafios]] : [])), [["leer", [1]]], `${caso}: no cuenta entre los desafíos con pruebas`);
  await A.goto(PAGINA, { waitUntil: "networkidle" });
  const pedidos = [];
  A.on("request", (r) => pedidos.push(r.url()));
  await A.locator("[data-copiar] button").click();
  await A.getByText(en ? "Copied. Paste it" : "Copiado. Pegalo").waitFor();
  assert.equal(await A.evaluate(() => window.copiado), original, `${caso}: lo copiado`);
  await A.evaluate(() => { window.sinPermiso = true; document.execCommand = () => false; });
  await A.locator("[data-copiar] button").click();
  await A.getByText(en ? "Couldn’t copy" : "No se pudo copiar").waitFor();
  assert.ok(await A.locator("[data-copiar] textarea").evaluate((x) => x === document.activeElement && x.selectionEnd - x.selectionStart === x.value.length), `${caso}: queda seleccionado para copiarlo a mano`);

  // «Lo logré»: marcar, recargar, desmarcar y volver a marcar.
  const cuando = A.locator("#lograste [data-cuando]"), marcar = A.locator("#lograste [data-marcar]"), desmarcar = A.locator("#lograste [data-desmarcar]");
  await marcar.click();
  assert.ok(await cuando.evaluate((x) => x === document.activeElement), `${caso}: el foco va a la fecha`);
  assert.deepEqual(pedidos, [], `${caso}: ningún pedido al copiar ni al marcar`);
  await A.reload();
  assert.match(await cuando.innerText(), en ? /^You marked it as done on / : /^Marcaste que lo lograste el /, caso);
  assert.deepEqual(await marcas(A), [[CLAVE, "si"]]);
  await A.goto(`${base}${pre}/mi-avance/`);
  assert.deepEqual(await avance(A), antes, `${caso}: Mi avance queda igual`);
  await A.goto(PAGINA);
  await desmarcar.click();
  assert.ok(await marcar.evaluate((x) => x === document.activeElement), `${caso}: el foco vuelve al botón`);
  await A.reload();
  assert.ok(await marcar.isVisible(), `${caso}: sigue sin marcar`);
  assert.deepEqual(await marcas(A), [[CLAVE, "si"], [CLAVE, "no"]]);
  // Sin poder guardar, desmarcar no dice que quedó: al recargar, vuelve la marca.
  await marcar.click();
  await A.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("lleno"); }; });
  await desmarcar.click();
  assert.match(await A.locator("#lograste [data-aviso]").innerText(), en ? /doesn’t allow saving/ : /no deja guardar/, `${caso}: avisa que no se guardó`);
  await A.reload();
  assert.ok(await cuando.isVisible(), `${caso}: la marca sigue`);

  // Viaja con el archivo y con la llave, también el desmarcado, y salir la borra.
  await A.goto(`${base}${pre}/mi-avance/`);
  const bajada = A.waitForEvent("download");
  await A.locator("[data-bajar]").click();
  const archivo = readFileSync(await (await bajada).path());
  const B = await abrir();
  await B.goto(`${base}${pre}/mi-avance/`);
  await Promise.all([B.waitForEvent("load"), B.locator("[data-subir]").setInputFiles({ name: "avance.json", mimeType: "application/json", buffer: archivo })]);
  await B.goto(PAGINA);
  assert.ok(await B.locator("#lograste [data-cuando]").isVisible(), `${caso}: con el archivo`);
  await A.locator("[data-crear]").click();
  await A.locator("[data-a-la-vista]").waitFor({ state: "visible" });
  const link = await A.locator("[data-link]").inputValue();
  const C = await abrir();
  await C.goto(`${base}${pre}/mi-avance/`);
  await C.locator("#recuperar-link").fill(link);
  await Promise.all([C.waitForEvent("load"), C.locator("#recuperar-link").press("Enter")]);
  await C.goto(PAGINA);
  await C.locator("#lograste [data-desmarcar]").click();
  await sincronizar(C);
  await sincronizar(A);
  await marcar.waitFor();
  assert.equal((await marcas(A)).length, 4, `${caso}: el desmarcado llega con la llave y no pisa nada`);
  await C.goto(`${base}${pre}/mi-avance/`);
  await C.locator("[data-pedir=salir]").click();
  await Promise.all([C.waitForEvent("load"), C.locator("[data-confirmar=salir] [data-si]").click()]);
  assert.deepEqual(await marcas(C), [], `${caso}: salir las borra`);

  assert.deepEqual(errores, [], caso);
  for (const p of [A, B, C]) await p.context().close();
  console.log(`ok ${caso} (desafío con asistente)`);
}

/** Lo que Mi avance dice de cada tramo, y la actividad. */
async function avance(page) {
  await page.waitForFunction(() => !document.querySelector(".gufa-cuadro.cargando"));
  return page.evaluate(() => [...document.querySelectorAll(".gufa-cuadro[data-id], .gufa-avance-lista li[data-id], .gufa-actividad")].map((x) => `${x.className} ${x.getAttribute("aria-label") ?? ""} ${x.textContent}`));
}
